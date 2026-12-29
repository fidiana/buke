"""
Looks foods up in USDA FoodData Central and Open Food Facts while you wait.

Asking both databases at the same time ("concurrently") means waiting for the slowest one, not for both one after
the other. asyncio.gather does that: it starts every request, then waits until all have answered or failed.
"""

import asyncio
import logging
import time
from urllib.parse import urlsplit

import httpx2

from app.api.errors import UserError
from app.foods.nutrients import Micros, micros_from_off, micros_from_usda
from app.foods.rank import (
    COOKED,
    database_name,
    has_brand,
    has_main_word,
    main_word,
    rank,
    usda_wording,
    without_cooking,
    words,
)
from app.foods.records import Food, from_off, from_usda, portions_from_usda

log = logging.getLogger("buke")

USDA = "https://api.nal.usda.gov/fdc/v1"
OFF_SEARCH = "https://search.openfoodfacts.org/search"
OFF_PRODUCT = "https://world.openfoodfacts.org/api/v2/product"

LIMIT_USED_UP = "The USDA food database limit is used up. Add your free USDA_API_KEY to backend/.env."
DAY = 24 * 60 * 60
SHOWN = 6  # foods shown to choose from
REMEMBERED = 1000  # searches kept in memory


class SourceFailed(Exception):
    """A database did not answer, or answered with an error. The message names the database, never the key."""


class FoodSearch:
    def __init__(self, client: httpx2.AsyncClient, usda_key: str, clock=time.monotonic):
        self.client = client
        # Sent as a header rather than in the address, so it cannot end up in a log line that prints an address.
        self.usda_headers = {"X-Api-Key": usda_key}
        self.clock = clock
        # The same search within a day is answered from here: faster, and it saves the USDA limit.
        self.cache: dict[str, tuple[float, list[Food]]] = {}

    async def request(self, method: str, url: str, **options):
        if url.startswith(USDA):
            options["headers"] = self.usda_headers
        # Once more after a hiccup: with one database missing, the best match can be the wrong food.
        for last_try in (False, True):
            try:
                response = await self.client.request(method, url, **options)
            except httpx2.HTTPError as error:
                # After a timeout the person has already waited long enough.
                if last_try or isinstance(error, httpx2.TimeoutException):
                    raise SourceFailed(f"{urlsplit(url).hostname}: {type(error).__name__}") from None
                continue
            if response.status_code < 500:
                break
        if response.status_code == 429 and url.startswith(USDA):
            raise UserError(LIMIT_USED_UP)
        if not response.is_success:
            raise SourceFailed(f"{urlsplit(url).hostname} answered {response.status_code}")
        try:
            return response.json()
        except ValueError:
            raise SourceFailed(f"{urlsplit(url).hostname} sent something that is not JSON") from None

    async def usda(self, query: str, data_types: list[str]) -> list[Food]:
        data = await self.request(
            "POST", f"{USDA}/foods/search", json={"query": query, "dataType": data_types, "pageSize": 25}
        )
        return [food for food in map(from_usda, data.get("foods") or []) if food]

    async def off(self, query: str) -> list[Food]:
        data = await self.request("GET", OFF_SEARCH, params={"q": query, "page_size": 30})
        return [food for food in map(from_off, data.get("hits") or []) if food]

    async def with_portions(self, foods: list[Food]) -> list[Food]:
        """Looks up portion weights, in one request, for the USDA foods that came without any."""
        missing = [food for food in foods if food.source == "usda" and not food.servings]
        if not missing:
            return foods
        ids = [int(food.id.removeprefix("usda:")) for food in missing]
        details = await self.request("POST", f"{USDA}/foods", json={"fdcIds": ids, "format": "full"})
        found = {f"usda:{d['fdcId']}": portions_from_usda(d.get("foodPortions")) for d in details}
        return [food.model_copy(update={"servings": found[food.id]}) if found.get(food.id) else food for food in foods]

    async def search(self, query: str, brand: str | None) -> list[Food]:
        full = " ".join(part for part in (brand, query) if part)
        key = full.lower()
        cached = self.cache.get(key)
        if cached and self.clock() - cached[0] < DAY:
            return cached[1]

        if not brand:
            query = database_name(query)
        if brand:
            lookups = [self.off(full), self.usda(full, ["Branded"])]
        else:
            lookups = [
                self.usda(usda_wording(query), ["Survey (FNDDS)"]),
                self.usda(query, ["Foundation", "SR Legacy"]),
            ]
        # return_exceptions: a failed database gives back its error instead of cancelling the others.
        results = await asyncio.gather(*lookups, return_exceptions=True)
        found = [food for result in results if isinstance(result, list) for food in result]
        failures = [result for result in results if isinstance(result, Exception)]
        for failure in failures:
            if not isinstance(failure, (SourceFailed, UserError)):
                raise failure  # a bug in our code, not a database problem

        if not found and failures:
            raise next((f for f in failures if isinstance(f, UserError)), failures[0])
        # The best match is another food, such as steamed oysters for "dumplings, steamed": the way of cooking led the
        # search astray, so ask without it.
        cooked = not brand and COOKED & set(words(query))
        if cooked and found and not has_main_word(rank(found, query, None)[0], query):
            try:
                more = await self.usda(without_cooking(query), ["Survey (FNDDS)", "Foundation", "SR Legacy"])
                found = [food for food in more if has_main_word(food, query)] or found
            except (SourceFailed, UserError):
                pass

        # Still another food, such as cheese for "burek, cheese", or another brand: look through packaged products,
        # which are found best with few words.
        def is_right(food: Food) -> bool:
            return has_brand(food, brand) if brand else has_main_word(food, query)

        def is_wrong() -> bool:
            return not found or not is_right(rank(found, query, brand)[0])

        if not brand and is_wrong():
            # "Berries, NFS" is berries, even when salad greens match more of "berries, mixed, raw".
            found = [food for food in found if words(food.name)[:1] == words(query)[:1]] or found
        if is_wrong():
            for short in [f"{brand} {main_word(query)}"] if brand else [query, main_word(query)]:
                try:
                    right = [food for food in await self.off(short) if is_right(food)]
                except SourceFailed as failure:
                    failures.append(failure)
                    break
                if right:
                    found = right
                    break

        ranked = rank(found, query, brand)[:SHOWN]
        complete = not failures
        try:
            foods = await self.with_portions(ranked)
        except (SourceFailed, UserError):
            # The matches are still useful without portion weights; the person can enter grams.
            foods, complete = ranked, False
        # Partial results are not kept, so a failed database is asked again next time.
        if complete:
            if len(self.cache) >= REMEMBERED:
                del self.cache[next(iter(self.cache))]  # the oldest
            self.cache[key] = (self.clock(), foods)
        return foods

    async def micros(self, ids: list[str]) -> dict[str, Micros]:
        """
        Vitamins and minerals for foods already logged. A food that cannot be looked up is left out, so the app can
        try it again later.
        """
        found: dict[str, Micros] = {}
        usda_ids = [int(i.removeprefix("usda:")) for i in ids if i.startswith("usda:")]

        async def usda_batch(batch: list[int]) -> None:
            details = await self.request("POST", f"{USDA}/foods", json={"fdcIds": batch, "format": "full"})
            for detail in details:
                amounts = {
                    n["nutrient"]["id"]: n.get("amount")
                    for n in detail.get("foodNutrients") or []
                    if (n.get("nutrient") or {}).get("id") is not None
                }
                found[f"usda:{detail['fdcId']}"] = micros_from_usda(amounts)

        async def off_product(food_id: str) -> None:
            code = food_id.removeprefix("off:")
            data = await self.request("GET", f"{OFF_PRODUCT}/{code}", params={"fields": "nutriments"})
            nutriments = (data.get("product") or {}).get("nutriments")
            if nutriments:
                found[food_id] = micros_from_off(nutriments)

        # USDA accepts up to 20 foods in one request.
        jobs = [usda_batch(usda_ids[i : i + 20]) for i in range(0, len(usda_ids), 20)]
        jobs += [off_product(i) for i in ids if i.startswith("off:")]
        for result in await asyncio.gather(*jobs, return_exceptions=True):
            if isinstance(result, (SourceFailed, UserError)):
                log.error("Nutrient lookup failed: %s", result)
            elif isinstance(result, Exception):
                raise result
        return found
