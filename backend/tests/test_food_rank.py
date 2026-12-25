"""Putting the meant food first. Moved from "food records" in app/tests/server.test.ts."""

import pytest

from app.foods.rank import rank, words
from tests.foods import BANANA, KETCHUP, named


def test_puts_the_plain_food_ahead_of_products_that_merely_contain_the_word():
    bread = named("Bread, banana", servings=[])
    assert rank([bread, BANANA], "banana, raw", None)[0].id == BANANA.id
    cereal = named("Baby Toddler cereal, oatmeal, dry")
    oats = named("Cereals, oats, regular and quick, not fortified, dry")
    assert rank([cereal, oats], "oats, dry", None)[0] == oats


# Names as returned by USDA, which lists the unusual dish first. The last one is right.
@pytest.mark.parametrize(
    "query, names",
    [
        ("egg, whole, boiled", ["Egg, whole, pickled", "Egg, Benedict", "Egg, whole, boiled or poached"]),
        ("egg", ["Egg, Benedict", "Egg, creamed", "Egg, whole, raw"]),
        ("bread", ["Bread, fruit", "Bread, zucchini", "Bread, white"]),
        ("banana", ["Banana, baked", "Banana chips", "Banana, raw"]),
        ("apple", ["Apple, candied", "Apple, dried", "Apple, raw"]),
        ("milk, whole", ["Milk, malted", "Milk, evaporated, whole", "Milk, whole"]),
        (
            "rice, white, cooked",
            [
                "Rice, white, cooked, glutinous",
                "Rice, white, cooked, as ingredient",
                "Rice, white, cooked, no added fat",
            ],
        ),
        ("yogurt, greek", ["Yogurt, Greek, with oats", "Yogurt, Greek, whole milk, plain"]),
        ("walnut", ["Walnut oil", "Walnuts, honey roasted", "Walnuts, excluding honey roasted"]),
    ],
)
def test_picks_the_everyday_food(query, names):
    assert rank([named(name) for name in names], query, None)[0].name == names[-1]


# Real USDA names for "chicken thigh" on 24 December. The skin is about 460 kcal per 100 g, the meat about 180.
CHICKEN = [
    "Chicken, skin (drumsticks and thighs), cooked, braised",
    "Chicken, skin (drumsticks and thighs), cooked, roasted",
    "Chicken, broilers or fryers, thigh, meat only, cooked, roasted",
    "Chicken, broilers or fryers, thigh, meat and skin, cooked, roasted",
]


@pytest.mark.parametrize("query", ["chicken thigh, cooked", "chicken thigh, roasted"])
def test_chicken_thigh_is_the_meat_not_the_skin(query):
    assert rank([named(name) for name in CHICKEN], query, None)[0].name == CHICKEN[2]


def test_the_skin_counts_when_it_is_said():
    names = ["Chicken thigh, grilled without sauce, skin not eaten", "Chicken thigh, grilled without sauce, skin eaten"]
    assert rank([named(name) for name in names], "chicken thigh, grilled, skin eaten", None)[0].name == names[1]


def test_treats_singular_and_plural_as_the_same_word():
    assert rank([named("Dates, medjool"), named("Date")], "date", None)[0].name == "Date"
    assert rank([named("Date"), named("Dates, medjool")], "date, medjool", None)[0].name == "Dates, medjool"
    assert rank([named("Peach, raw"), named("Apples, raw")], "apple, raw", None)[0].name == "Apples, raw"


def test_prefers_the_brand_that_was_said():
    other = KETCHUP.model_copy(update={"id": "x", "brand": "Other"})
    assert rank([other, KETCHUP], "tomato ketchup", "Heinz")[0] == KETCHUP


def test_the_same_food_found_twice_is_kept_once():
    assert rank([BANANA, BANANA], "banana", None) == [BANANA]


def test_words_ignore_accents_case_and_plurals():
    assert words("Crème Fraîche, 30% FAT") == ["creme", "fraiche", "30%", "fat"]
    assert words("Berries, Peaches, Glass, Oatmeal") == ["berry", "peach", "glass", "oat"]
