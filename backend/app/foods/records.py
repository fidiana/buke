"""
Turns what the two food databases send back into one shape, Food, and drops records that cannot be right.
Moved from fromUsda, fromOff, portionsFromUsda and plausible in app/server/foods.ts.

USDA FoodData Central: the US government's database. Plain foods ("Banana, raw") and many packaged ones.
Open Food Facts: a free, volunteer-run database of packaged products, found by brand.
"""

import math
import re
from typing import Literal

from pydantic import BaseModel

from app.foods.nutrients import Micros, micros_from_off, micros_from_usda, number


class Nutrients(BaseModel):
    """Per 100 g."""

    kcal: float
    protein: float
    carbs: float
    fat: float


class Serving(BaseModel):
    """A household portion from the database, such as "1 banana", 126 g."""

    label: str
    grams: float


class Food(BaseModel):
    """The same shape as Food in app/shared/types.ts, so the app reads it unchanged."""

    id: str  # "usda:2709224" or "off:01718577"
    source: Literal["usda", "off"]
    name: str
    brand: str | None
    per100g: Nutrients
    micros: Micros | None = None
    servings: list[Serving]


def plausible(n: Nutrients, alcoholic: bool = False) -> bool:
    """False for numbers that are impossible or do not add up, which user-entered products sometimes have."""
    values = (n.kcal, n.protein, n.carbs, n.fat)
    if any(not math.isfinite(v) or v < 0 for v in values):
        return False
    # Pure fat is about 900 kcal per 100 g, and 100 g cannot hold more than 100 g of anything.
    if n.kcal > 905 or n.protein + n.carbs + n.fat > 105:
        return False
    # Protein and carbs give about 4 kcal a gram, fat about 9.
    from_macros = 4 * n.protein + 4 * n.carbs + 9 * n.fat
    # Fibre and rounding explain small gaps; alcohol explains calories above the macros.
    allowed = max(50, 0.35 * max(n.kcal, from_macros))
    if alcoholic:
        return from_macros - n.kcal <= allowed
    return abs(n.kcal - from_macros) <= allowed


def amount_text(value: float) -> str:
    """1.0 as "1" and 0.5 as "0.5", as the TypeScript version wrote them."""
    return f"{value:g}"


def from_usda(record: dict) -> Food | None:
    amounts = {n["nutrientId"]: n.get("value") for n in record.get("foodNutrients") or [] if "nutrientId" in n}

    def value(*ids: int) -> float | None:
        for nutrient_id in ids:
            if amounts.get(nutrient_id) is not None:
                return amounts[nutrient_id]
        return None

    # Foundation foods may report energy under the Atwater ids instead of 1008.
    kcal = value(1008, 2048, 2047)
    if kcal is None:
        return None
    per100g = Nutrients(kcal=kcal, protein=value(1003) or 0, carbs=value(1005) or 0, fat=value(1004) or 0)
    if not plausible(per100g, alcoholic=(value(1018) or 0) > 0):
        return None

    measures = [m for m in record.get("foodMeasures") or [] if m.get("disseminationText") and m.get("gramWeight")]
    measures.sort(key=lambda m: m.get("rank") if m.get("rank") is not None else 99)
    servings = [Serving(label=m["disseminationText"], grams=m["gramWeight"]) for m in measures]
    size, unit = record.get("servingSize"), record.get("servingSizeUnit") or ""
    if size and re.fullmatch(r"g|grm|ml|mlt", unit, re.IGNORECASE):
        servings.append(Serving(label=record.get("householdServingFullText") or "1 serving", grams=size))

    return Food(
        id=f"usda:{record['fdcId']}",
        source="usda",
        name=record["description"],
        brand=record.get("brandName") or record.get("brandOwner") or None,
        per100g=per100g,
        micros=micros_from_usda(amounts),
        servings=servings,
    )


def from_off(hit: dict) -> Food | None:
    name = hit.get("product_name_en") or hit.get("product_name")
    n = hit.get("nutriments")
    if not name or not n:
        return None
    kcal, protein, carbs, fat = (
        number(n.get(key)) for key in ("energy-kcal_100g", "proteins_100g", "carbohydrates_100g", "fat_100g")
    )
    # A missing macro is unknown, not zero.
    if kcal is None or protein is None or carbs is None or fat is None:
        return None
    per100g = Nutrients(kcal=kcal, protein=protein, carbs=carbs, fat=fat)
    if not plausible(per100g, alcoholic=(number(n.get("alcohol_100g")) or 0) > 0):
        return None

    grams = number(hit.get("serving_quantity"))
    servings = []
    if grams:
        size = hit.get("serving_size") or f"{amount_text(grams)} g"
        servings.append(Serving(label=f"1 serving ({size})", grams=grams))
    brands = hit.get("brands")
    brand = brands[0] if isinstance(brands, list) and brands else (brands or "").split(",")[0]
    return Food(
        id=f"off:{hit['code']}",
        source="off",
        name=name,
        brand=brand.removeprefix("xx:") or None,
        per100g=per100g,
        micros=micros_from_off(n),
        servings=servings,
    )


def portions_from_usda(portions: list[dict] | None) -> list[Serving]:
    """Household portions from a food's detail record, which search results often leave out."""
    servings = []
    for p in portions or []:
        unit = (p.get("measureUnit") or {}).get("name")
        if unit == "undetermined":
            unit = ""
        amount = p.get("amount")
        parts = [amount_text(amount) if amount is not None else "1", unit, p.get("modifier")]
        label = p.get("portionDescription") or " ".join(str(part) for part in parts if part)
        # A label that is only a number (or a code) says nothing about the portion.
        if p.get("gramWeight") and re.search(r"[a-z]", label, re.IGNORECASE):
            servings.append(Serving(label=label, grams=p["gramWeight"]))
    return servings
