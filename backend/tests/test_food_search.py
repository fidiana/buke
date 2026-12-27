"""
The food search and its routes, against made-up database answers: no test calls USDA or Open Food Facts.
"""

import json

import httpx2
import pytest
from fastapi.testclient import TestClient

from app.api.errors import UserError
from app.api.foods import get_food_search
from app.foods.search import LIMIT_USED_UP, FoodSearch, SourceFailed
from app.main import create_app

pytestmark = pytest.mark.anyio


def nutrient(nutrient_id, value):
    return {"nutrientId": nutrient_id, "value": value}


DATES = {
    "fdcId": 7, "description": "Dates, medjool", "dataType": "SR Legacy",
    "foodNutrients": [nutrient(1008, 277), nutrient(1005, 75)],
}  # fmt: skip
BANANA = {
    "fdcId": 1, "description": "Banana, raw", "dataType": "Survey (FNDDS)",
    "foodNutrients": [nutrient(1008, 97), nutrient(1005, 22.7), nutrient(1003, 0.7), nutrient(1004, 0.3)],
    "foodMeasures": [{"disseminationText": "1 banana", "gramWeight": 126}],
}  # fmt: skip
KETCHUP = {
    "code": "123", "product_name": "Tomato Ketchup", "brands": "Heinz",
    "nutriments": {"energy-kcal_100g": 102, "proteins_100g": 1.2, "carbohydrates_100g": 23, "fat_100g": 0.1},
}  # fmt: skip


class Databases:
    """Answers like the two databases, and remembers every request."""

    def __init__(self, survey=(), legacy=(), branded=(), off=(), detail=None, status=200):
        self.survey, self.legacy, self.branded, self.off = list(survey), list(legacy), list(branded), list(off)
        self.detail = detail if detail is not None else []
        self.status = status
        self.requests: list[httpx2.Request] = []

    def answer(self, request: httpx2.Request) -> httpx2.Response:
        self.requests.append(request)
        if self.status != 200:
            return httpx2.Response(self.status, json={})
        if request.url.path.endswith("/foods/search"):
            types = json.loads(request.content)["dataType"]
            foods = self.branded if types == ["Branded"] else self.survey if "Survey (FNDDS)" in types else self.legacy
            return httpx2.Response(200, json={"foods": foods})
        if request.url.path.endswith("/fdc/v1/foods"):
            return self.detail(request) if callable(self.detail) else httpx2.Response(200, json=self.detail)
        if request.url.host == "search.openfoodfacts.org":
            return httpx2.Response(200, json={"hits": self.off})
        raise AssertionError(f"unexpected request {request.url}")

    def search(self, key="a-key", clock=lambda: 0.0) -> FoodSearch:
        return FoodSearch(httpx2.AsyncClient(transport=httpx2.MockTransport(self.answer)), key, clock)


async def test_asks_both_plain_food_sets_and_ranks_the_answers():
    databases = Databases(survey=[BANANA], legacy=[DATES])
    foods = await databases.search().search("banana", None)
    assert [food.name for food in foods] == ["Banana, raw", "Dates, medjool"]
    assert foods[0].servings[0].label == "1 banana"


async def test_the_key_goes_in_a_header_never_in_the_address():
    databases = Databases(survey=[BANANA])
    await databases.search(key="secret-key").search("banana", None)
    for request in databases.requests:
        assert request.headers["X-Api-Key"] == "secret-key"
        assert "secret-key" not in str(request.url)


async def test_fetches_missing_portion_weights_and_still_answers_if_that_fails():
    portions = [{"fdcId": 7, "foodPortions": [{"amount": 1, "modifier": "date, pitted", "gramWeight": 24}]}]
    foods = await Databases(legacy=[DATES], detail=portions).search().search("date, medjool", None)
    assert [(s.label, s.grams) for s in foods[0].servings] == [("1 date, pitted", 24)]

    failing = Databases(legacy=[DATES], detail=lambda request: httpx2.Response(500))
    assert (await failing.search().search("date, medjool", None))[0].servings == []


async def test_a_brand_is_searched_among_products():
    databases = Databases(off=[KETCHUP])
    foods = await databases.search().search("tomato ketchup", "Heinz")
    assert foods[0].id == "off:123"
    searched = [json.loads(r.content)["query"] for r in databases.requests if r.url.path.endswith("/foods/search")]
    assert searched == ["Heinz tomato ketchup"]


async def test_tries_products_when_there_is_no_plain_food():
    foods = await Databases(off=[KETCHUP]).search().search("ketchup", None)
    assert foods[0].name == "Tomato Ketchup"


async def test_reports_a_used_up_limit_and_does_not_substitute_unrelated_products():
    databases = Databases(status=429)
    with pytest.raises(UserError, match="USDA_API_KEY"):
        await databases.search(key="DEMO_KEY").search("banana, raw", None)
    assert all(request.url.host == "api.nal.usda.gov" for request in databases.requests)


async def test_says_which_database_failed():
    with pytest.raises(SourceFailed, match="api.nal.usda.gov answered 500"):
        await Databases(status=500).search().search("banana", None)


async def test_a_repeated_search_is_answered_from_memory_for_a_day():
    databases, now = Databases(survey=[BANANA]), [0.0]
    search = databases.search(clock=lambda: now[0])
    await search.search("Banana", None)
    asked = len(databases.requests)
    await search.search("banana", None)
    assert len(databases.requests) == asked
    now[0] = 25 * 60 * 60
    await search.search("banana", None)
    assert len(databases.requests) > asked


async def test_partial_answers_are_not_remembered():
    # The dates are found, but their portion weights cannot be fetched.
    databases = Databases(legacy=[DATES], detail=lambda request: httpx2.Response(500))
    search = databases.search()
    await search.search("dates", None)
    asked = len(databases.requests)
    await search.search("dates", None)
    assert len(databases.requests) > asked


async def test_looks_up_logged_foods_and_skips_a_source_that_fails():
    def answer(request: httpx2.Request) -> httpx2.Response:
        if request.url.host == "world.openfoodfacts.org":
            return httpx2.Response(500)
        return httpx2.Response(200, json=[{"fdcId": 7, "foodNutrients": [{"nutrient": {"id": 1093}, "amount": 120}]}])

    search = FoodSearch(httpx2.AsyncClient(transport=httpx2.MockTransport(answer)), "a-key")
    assert await search.micros(["usda:7", "off:123"]) == {"usda:7": {"sodium": 120}}


async def test_asks_usda_for_at_most_20_foods_at_a_time():
    batches = []

    def answer(request: httpx2.Request) -> httpx2.Response:
        batches.append(len(json.loads(request.content)["fdcIds"]))
        return httpx2.Response(200, json=[])

    search = FoodSearch(httpx2.AsyncClient(transport=httpx2.MockTransport(answer)), "a-key")
    await search.micros([f"usda:{n}" for n in range(45)])
    assert sorted(batches) == [5, 20, 20]


async def test_a_food_the_plain_database_lacks_is_looked_up_among_products():
    """ "skyr, plain" was logged as plain cheesecake."""
    cheesecake = BANANA | {"fdcId": 9, "description": "Cheesecake, plain"}
    skyr = KETCHUP | {"code": "5", "product_name": "Plain Skyr", "brands": "Arla"}
    databases = Databases(survey=[cheesecake], off=[KETCHUP, skyr])
    foods = await databases.search().search("skyr, plain", None)
    assert [food.name for food in foods] == ["Plain Skyr"]


async def test_a_plain_food_is_preferred_over_products():
    """ "berries, mixed, raw" was logged as a nut trail mix."""
    greens = BANANA | {"fdcId": 8, "description": "Mixed salad greens, raw"}
    berries = BANANA | {"fdcId": 9, "description": "Berries, NFS"}
    trail_mix = KETCHUP | {"product_name": "Raw Nuts 'N Berries Trail Mix"}
    databases = Databases(survey=[greens, berries], off=[trail_mix])
    foods = await databases.search().search("berries, mixed, raw", None)
    assert [food.name for food in foods] == ["Berries, NFS"]


async def test_a_named_brand_is_looked_up_with_fewer_words():
    asked = []

    def answer(request: httpx2.Request) -> httpx2.Response:
        if request.url.host != "search.openfoodfacts.org":
            return httpx2.Response(200, json={"foods": []})
        asked.append(request.url.params["q"])
        fage = KETCHUP | {"product_name": "Total yogurt", "brands": "Fage"}
        return httpx2.Response(200, json={"hits": [fage] if asked[-1] == "Fage yogurt" else []})

    search = FoodSearch(httpx2.AsyncClient(transport=httpx2.MockTransport(answer)), "a-key")
    foods = await search.search("yogurt, greek, plain", "Fage")
    assert asked == ["Fage yogurt, greek, plain", "Fage yogurt"]
    assert foods[0].brand == "Fage"


async def test_asks_once_more_after_a_hiccup():
    answers = [httpx2.Response(503), httpx2.Response(200, json={"foods": [BANANA]})]
    search = FoodSearch(httpx2.AsyncClient(transport=httpx2.MockTransport(lambda _: answers.pop(0))), "a-key")
    assert [food.name for food in await search.usda("banana", ["Survey (FNDDS)"])] == ["Banana, raw"]


# ---- The routes ----


class FakeSearch:
    def __init__(self, error=None):
        self.error = error

    async def search(self, query, brand):
        if self.error:
            raise self.error
        return []

    async def micros(self, ids):
        return {}


def client(search=None) -> TestClient:
    app = create_app()
    app.dependency_overrides[get_food_search] = lambda: search or FakeSearch()
    return TestClient(app)


def test_search_checks_its_input():
    assert client().get("/api/foods/search", params={"q": "banana"}).json() == {"foods": []}
    for params in ({}, {"q": "  "}, {"q": "x" * 121}, {"q": "ketchup", "brand": "x" * 81}):
        response = client().get("/api/foods/search", params=params)
        assert response.status_code == 400
        assert response.json() == {"error": "Enter a food to search for."}


def test_search_explains_failures():
    failed = client(FakeSearch(SourceFailed("api.nal.usda.gov answered 500"))).get("/api/foods/search?q=banana")
    assert failed.status_code == 502
    assert failed.json() == {"error": "The food databases did not answer. Try again shortly."}
    limit = client(FakeSearch(UserError(LIMIT_USED_UP))).get("/api/foods/search?q=banana")
    assert limit.status_code == 422
    assert "USDA_API_KEY" in limit.json()["error"]


def test_nutrients_only_accepts_food_ids():
    def send(ids):
        return client().post("/api/foods/nutrients", json={"ids": ids}).status_code

    assert send(["usda:1", "off:3017620422003"]) == 200
    assert send(["off:../x"]) == 400
    assert send([]) == 400
    assert send([f"usda:{n}" for n in range(51)]) == 400


def test_a_spoken_food_is_not_answered_with_another_food():
    dip = BANANA | {"fdcId": 9, "description": "Cheese dip with chili pepper"}
    app = create_app()
    app.dependency_overrides[get_food_search] = lambda: Databases(survey=[dip]).search()
    client = TestClient(app)
    asked = {"q": "fërgesë, peppers and cheese"}
    assert len(client.get("/api/foods/search", params=asked).json()["foods"]) == 1
    assert client.get("/api/foods/search", params=asked | {"named": True}).json() == {"foods": []}
    named = client.get("/api/foods/search", params={"q": "cheese dip", "named": True}).json()["foods"]
    assert [food["name"] for food in named] == ["Cheese dip with chili pepper"]
