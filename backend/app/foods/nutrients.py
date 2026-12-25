"""
The nutrients beyond calories, protein, carbs and fat, and how each food database names them. Moved from
app/shared/nutrients.ts. The app keeps its own copy with names and daily values for the screens; the keys must match.
"""

import math
from dataclasses import dataclass


@dataclass(frozen=True)
class Info:
    unit: str  # "g", "mg" or "µg"
    usda: tuple[int, ...]  # FoodData Central nutrient ids, best first
    off: tuple[str, ...] = ()  # Open Food Facts names, best first


# The keys are the app's spelling, because they travel to it as they are.
NUTRIENTS = {
    "fiber": Info("g", (1079,), ("fiber",)),
    "sugars": Info("g", (2000, 1063), ("sugars",)),
    "addedSugars": Info("g", (1235,), ("added-sugars",)),
    "saturatedFat": Info("g", (1258,), ("saturated-fat",)),
    "monoFat": Info("g", (1292,), ("monounsaturated-fat",)),
    "polyFat": Info("g", (1293,), ("polyunsaturated-fat",)),
    "transFat": Info("g", (1257,), ("trans-fat",)),
    "cholesterol": Info("mg", (1253,), ("cholesterol",)),
    "sodium": Info("mg", (1093,), ("sodium",)),
    "potassium": Info("mg", (1092,), ("potassium",)),
    "calcium": Info("mg", (1087,), ("calcium",)),
    "iron": Info("mg", (1089,), ("iron",)),
    "magnesium": Info("mg", (1090,), ("magnesium",)),
    "phosphorus": Info("mg", (1091,), ("phosphorus",)),
    "zinc": Info("mg", (1095,), ("zinc",)),
    "copper": Info("mg", (1098,), ("copper",)),
    "manganese": Info("mg", (1101,), ("manganese",)),
    "selenium": Info("µg", (1103,), ("selenium",)),
    "vitaminA": Info("µg", (1106,), ("vitamin-a",)),
    "vitaminC": Info("mg", (1162,), ("vitamin-c",)),
    "vitaminD": Info("µg", (1114,), ("vitamin-d",)),
    "vitaminE": Info("mg", (1109,), ("vitamin-e",)),
    "vitaminK": Info("µg", (1185,), ("vitamin-k",)),
    "thiamin": Info("mg", (1165,), ("vitamin-b1",)),
    "riboflavin": Info("mg", (1166,), ("vitamin-b2",)),
    "niacin": Info("mg", (1167,), ("vitamin-pp",)),
    "pantothenicAcid": Info("mg", (1170,), ("pantothenic-acid",)),
    "vitaminB6": Info("mg", (1175,), ("vitamin-b6",)),
    "folate": Info("µg", (1190, 1177), ("vitamin-b9", "folates")),
    "vitaminB12": Info("µg", (1178,), ("vitamin-b12",)),
    "choline": Info("mg", (1180,), ("choline",)),
    "water": Info("g", (1051,)),
    "caffeine": Info("mg", (1057,), ("caffeine",)),
}

# Amounts per 100 g. A missing key means the database does not say, which is not the same as zero.
Micros = dict[str, float]

# Open Food Facts gives every amount in grams.
PER_GRAM = {"g": 1, "mg": 1000, "µg": 1_000_000}


def number(raw) -> float | None:
    """A usable amount, or None. Databases send blanks, text and the odd negative number."""
    if raw is None or raw == "" or isinstance(raw, bool):
        return None
    try:
        value = float(raw)
    except (TypeError, ValueError):
        return None
    return value if math.isfinite(value) and value >= 0 else None


def micros_from_usda(amounts: dict[int, float]) -> Micros:
    """amounts maps USDA nutrient ids to amounts per 100 g."""
    micros = {}
    for key, info in NUTRIENTS.items():
        for nutrient_id in info.usda:
            value = number(amounts.get(nutrient_id))
            if value is not None:
                micros[key] = value
                break
    return micros


def micros_from_off(nutriments: dict) -> Micros:
    micros = {}
    for key, info in NUTRIENTS.items():
        for name in info.off:
            grams = number(nutriments.get(f"{name}_100g"))
            # Nothing can weigh more than the 100 g it is part of.
            if grams is not None and grams <= 100:
                micros[key] = grams * PER_GRAM[info.unit]
                break
    return micros
