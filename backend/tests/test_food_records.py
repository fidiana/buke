"""Reading the food databases' answers. Moved from "food records" and "micronutrients" in app/tests/server.test.ts."""

import pytest

from app.foods.nutrients import micros_from_off, micros_from_usda
from app.foods.records import Nutrients, from_off, from_usda, plausible, portions_from_usda

BANANA_RECORD = {
    "fdcId": 1,
    "description": "Banana, raw",
    "dataType": "Survey (FNDDS)",
    "foodNutrients": [
        {"nutrientId": 1008, "value": 97},
        {"nutrientId": 1003, "value": 0.74},
        {"nutrientId": 1005, "value": 22.7},
        {"nutrientId": 1004, "value": 0.28},
        {"nutrientId": 1079, "value": 2.6},
    ],
    "foodMeasures": [
        {"disseminationText": "1 cup", "gramWeight": 150, "rank": 2},
        {"disseminationText": "1 banana", "gramWeight": 126, "rank": 1},
    ],
}


def test_reads_a_usda_record_with_its_portions_best_first():
    food = from_usda(BANANA_RECORD)
    assert food.id == "usda:1"
    assert food.per100g == Nutrients(kcal=97, protein=0.74, carbs=22.7, fat=0.28)
    assert [(s.label, s.grams) for s in food.servings] == [("1 banana", 126), ("1 cup", 150)]
    assert food.micros == {"fiber": 2.6}


def test_reads_energy_from_the_atwater_ids_and_a_gram_serving():
    record = {
        "fdcId": 2, "description": "Oats", "brandOwner": "Quaker",
        "foodNutrients": [
            {"nutrientId": 2047, "value": 380}, {"nutrientId": 1005, "value": 68}, {"nutrientId": 1004, "value": 7},
        ],
        "servingSize": 40, "servingSizeUnit": "GRM", "householdServingFullText": "1/2 cup",
    }  # fmt: skip
    food = from_usda(record)
    assert food.per100g.kcal == 380
    assert food.brand == "Quaker"
    assert [(s.label, s.grams) for s in food.servings] == [("1/2 cup", 40)]


def test_a_usda_record_without_calories_is_dropped():
    record = {"fdcId": 3, "description": "Mystery", "foodNutrients": [{"nutrientId": 1003, "value": 5}]}
    assert from_usda(record) is None


def test_rejects_products_with_missing_or_impossible_numbers():
    assert from_off({"code": "1", "product_name": "x", "nutriments": {"energy-kcal_100g": 100}}) is None
    assert not plausible(Nutrients(kcal=20, protein=10, carbs=60, fat=20))
    # Wine: the calories come from alcohol, which is not one of the three macros.
    assert plausible(Nutrients(kcal=231, protein=0, carbs=0, fat=0), alcoholic=True)


@pytest.mark.parametrize(
    "numbers",
    [
        dict(kcal=1200, protein=0, carbs=0, fat=100),  # more than pure fat
        dict(kcal=400, protein=50, carbs=50, fat=10),  # more than 100 g in 100 g
        dict(kcal=-5, protein=0, carbs=1, fat=0),
    ],
)
def test_impossible_numbers(numbers):
    assert not plausible(Nutrients(**numbers))


def test_reads_an_open_food_facts_product():
    hit = {
        "code": "01718577",
        "product_name": "Tomato Ketchup",
        "brands": "xx:Heinz,Kraft Heinz",
        "serving_quantity": "17",
        "serving_size": "1 tbsp (17 g)",
        "nutriments": {"energy-kcal_100g": 102, "proteins_100g": "1.2", "carbohydrates_100g": 23, "fat_100g": 0.1,
                       "sodium_100g": 0.9},
    }  # fmt: skip
    food = from_off(hit)
    assert (food.id, food.name, food.brand) == ("off:01718577", "Tomato Ketchup", "Heinz")
    assert [(s.label, s.grams) for s in food.servings] == [("1 serving (1 tbsp (17 g))", 17)]
    assert food.micros["sodium"] == pytest.approx(900)


def test_a_brand_list_and_a_serving_without_its_text():
    nutriments = {"energy-kcal_100g": 63, "proteins_100g": 11, "carbohydrates_100g": 4, "fat_100g": 0.2}
    hit = {"code": "2", "product_name": "Skyr", "brands": ["Isey", "Other"], "serving_quantity": 150}
    hit["nutriments"] = nutriments
    food = from_off(hit)
    assert food.brand == "Isey"
    assert food.servings[0].label == "1 serving (150 g)"


def test_reads_portion_labels_from_a_detail_record():
    servings = portions_from_usda(
        [
            {"amount": 1, "modifier": "date, pitted", "measureUnit": {"name": "undetermined"}, "gramWeight": 24},
            {"portionDescription": "1 date", "gramWeight": 8},
            {"amount": 1, "modifier": "90000", "gramWeight": 5},
        ]
    )
    assert [(s.label, s.grams) for s in servings] == [("1 date, pitted", 24), ("1 date", 8)]


def test_reads_usda_ids_and_falls_back_to_the_second_one():
    assert micros_from_usda({1079: 2.6, 1063: 12, 1177: 20}) == {"fiber": 2.6, "sugars": 12, "folate": 20}


def test_converts_open_food_facts_grams_and_leaves_unknown_amounts_out():
    micros = micros_from_off(
        {"fiber_100g": 3, "sodium_100g": 0.4, "vitamin-d_100g": "0.000005", "calcium_100g": "", "iron_100g": 500}
    )
    assert list(micros) == ["fiber", "sodium", "vitaminD"]
    assert micros["sodium"] == pytest.approx(400)
    assert micros["vitaminD"] == pytest.approx(5)


def test_the_food_reaches_the_app_in_its_spelling():
    data = from_usda(BANANA_RECORD).model_dump()
    assert set(data) == {"id", "source", "name", "brand", "per100g", "micros", "servings"}
