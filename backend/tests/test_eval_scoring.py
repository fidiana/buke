"""Checks the scoring rules and the sentence file, without calling any model."""

from app.llm.form import ParsedItem
from evals.score import load, score


def item(food, quantity=None, unit="unspecified", brand=None, assumed=(), said_kcal=None):
    return ParsedItem(spoken=food, food=food, brand=brand, quantity=quantity, unit=unit, size=None,
                      assumed=list(assumed), said_kcal=said_kcal)  # fmt: skip


CASES = {case.id: case for case in load()}

# What Haiku gave for the real whole-day sentence on 22 December: no coffee, and the fish counted twice.
HAIKU_WHOLE_DAY = [
    item("egg, whole, boiled", 3, "piece"),
    item("coconut syrup", 1, "tbsp", brand="Monin"),
    item("oat milk", 1, "cup", assumed=["glass counted as 1 cup"]),
    item("pappardelle with meat sauce"),
    item("poke bowl", 1, "bowl"),
    item("shrimp, cooked"),
    item("salmon, raw"),
]


def test_the_sentence_file_is_complete():
    cases = load()
    assert len(cases) == 76
    assert len({case.id for case in cases}) == 76, "every id must be different"
    assert sum(case.source == "real" for case in cases) == 3


def test_a_right_answer_is_fully_right():
    result = score(CASES["real-deluca-spaghetti"], [item("spaghetti, cooked", 1, "serving", brand="DeLuca")])
    assert result.all_right, result.problems


def test_finds_the_missing_coffee_and_the_fish_counted_twice():
    result = score(CASES["real-whole-day"], HAIKU_WHOLE_DAY)
    assert not result.foods_right
    assert "missing: coffee" in result.problems
    assert "extra: poke bowl" in result.problems


def test_a_dish_with_its_parts_named_is_logged_as_the_parts():
    case = CASES["turkey-sandwich"]
    assert score(case, [item("bread, white", 2, "slice"), item("turkey breast"), item("cheese, cheddar")]).all_right
    assert not score(case, [item("sandwich, turkey and cheese", 1, "piece")]).foods_right


def test_an_invented_amount_is_wrong():
    result = score(CASES["toast-with-butter"], [item("bread, white", 1, "slice"), item("butter")])
    assert result.foods_right
    assert result.amounts == (1, 2)


def test_an_optional_sauce_may_be_its_own_food_or_not():
    case = CASES["real-whole-day"]
    together = [
        item("egg", 3, "piece"),
        item("coffee, brewed", 1, "cup"),
        item("coconut syrup", 1, "tbsp", "Monin"),
        item("oat milk", 1, "cup"),
        item("pappardelle with bolognese"),
        item("shrimp, cooked"),
        item("salmon, raw"),
    ]
    apart = together[:4] + [item("pappardelle pasta"), item("bolognese sauce")] + together[5:]
    assert score(case, together).all_right, score(case, together).problems
    assert score(case, apart).all_right, score(case, apart).problems


def test_brands_are_compared_loosely():
    case = CASES["can-of-cola"]
    assert score(case, [item("cola", 330, "ml", brand="coca cola")]).all_right


def test_an_added_brand_is_wrong():
    result = score(CASES["unbranded-stays-unbranded"], [item("almonds", 1, "handful", brand="Blue Diamond")])
    assert result.brands == (0, 1)


def test_a_copied_note_is_caught():
    result = score(CASES["a-coffee-no-can-note"], [item("coffee", 1, "cup", assumed=["can counted as 330 ml"])])
    assert result.notes == (0, 1)


def test_nothing_eaten_means_an_empty_list():
    case = CASES["nothing-yet"]
    assert score(case, []).all_right
    assert not score(case, [item("egg")]).foods_right


def test_a_word_that_must_not_be_there():
    result = score(CASES["plain-dates"], [item("date, medjool", 3, "piece")])
    assert not result.foods_right


def test_a_made_up_calorie_number_is_wrong_and_a_said_one_is_right():
    banana = CASES["kcal-banana-wrong"]
    assert score(banana, [item("banana, raw", 1, "piece", said_kcal=10)]).all_right
    assert "said kcal of banana, raw: got None, want 10" in score(banana, [item("banana, raw", 1, "piece")]).problems
    # Every other sentence checks that no number was made up.
    toast = score(CASES["toast-with-butter"], [item("bread, white"), item("butter", said_kcal=100)])
    assert toast.problems == ["said kcal of butter: got 100.0, want none"]
