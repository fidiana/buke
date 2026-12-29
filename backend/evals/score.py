"""
Compares what the model gave with the right answer in sentences.toml. Plain code, no model: the same answer always
gets the same score, so two runs can be compared.
"""

import re
import tomllib
from dataclasses import dataclass, field
from pathlib import Path

from app.llm.form import ParsedItem

SENTENCES = Path(__file__).with_name("sentences.toml")


@dataclass
class Expected:
    """One food the right answer contains."""

    food: list[str]
    amount: str = "any"
    brand: str | None = None
    size: str | None = None
    food_without: list[str] = field(default_factory=list)
    bad_note: list[str] = field(default_factory=list)
    optional: bool = False
    # Calories the person said: "none" (none were said, so none may be given), "any", or a number such as "10".
    kcal: str = "none"


@dataclass
class Case:
    id: str
    said: str
    source: str
    tags: list[str]
    answers: list[list[Expected]]


@dataclass
class Score:
    """How one answer did against one case."""

    foods_right: bool  # exactly the right foods: none missing, none extra
    amounts: tuple[int, int]  # (right, checked)
    brands: tuple[int, int]
    notes: tuple[int, int]
    problems: list[str]

    @property
    def all_right(self) -> bool:
        return self.foods_right and not self.problems


def load(path: Path = SENTENCES) -> list[Case]:
    data = tomllib.loads(path.read_text(encoding="utf-8"))
    cases = []
    for raw in data["case"]:
        answers = [raw["foods"]] + ([raw["or_foods"]] if "or_foods" in raw else [])
        cases.append(Case(raw["id"], raw["said"], raw["source"], raw["tags"],
                          [[Expected(**food) for food in answer] for answer in answers]))  # fmt: skip
    return cases


def normal(text: str) -> str:
    """Lower case, letters and digits only, so "Coca-Cola" and "coca cola" are the same brand."""
    return re.sub(r"[^a-z0-9]", "", text.lower().replace("&", "and"))


def food_matches(expected: Expected, item: ParsedItem) -> bool:
    name = item.food.lower()
    has_all = all(any(word in name for word in term.split("|")) for term in expected.food)
    return has_all and not any(word in name for word in expected.food_without)


def amount_matches(spec: str, item: ParsedItem) -> bool:
    for option in spec.split("|"):
        option = option.strip()
        if option == "any":
            return True
        if option == "none":
            if item.quantity is None:
                return True
            continue
        number, unit = option.split()
        if item.quantity is not None and abs(item.quantity - float(number)) < 1e-6 and unit in ("any", item.unit):
            return True
    return False


def kcal_matches(spec: str, item: ParsedItem) -> bool:
    if spec == "any":
        return True
    if spec == "none":
        return item.said_kcal is None
    return item.said_kcal is not None and abs(item.said_kcal - float(spec)) < 1e-6


def brand_matches(spec: str, item: ParsedItem) -> bool:
    if spec == "none":
        return item.brand is None
    return item.brand is not None and normal(spec) == normal(item.brand)


def score_answer(answer: list[Expected], items: list[ParsedItem]) -> Score:
    """Pairs each expected food with one of the model's foods, then checks each pair."""
    left = list(items)
    problems: list[str] = []
    amounts = brands = notes = (0, 0)
    foods_right = True

    # Required foods first, so an optional one cannot take a food a required one needs.
    for expected in sorted(answer, key=lambda e: e.optional):
        candidates = [item for item in left if food_matches(expected, item)]
        if not candidates:
            if not expected.optional:
                foods_right = False
                problems.append(f"missing: {' + '.join(expected.food)}")
            continue
        # Of several that match, take the one whose amount is also right.
        item = next((i for i in candidates if amount_matches(expected.amount, i)), candidates[0])
        left.remove(item)

        if expected.amount != "any":
            right = amount_matches(expected.amount, item)
            amounts = (amounts[0] + right, amounts[1] + 1)
            if not right:
                said = "none" if item.quantity is None else f"{item.quantity:g} {item.unit}"
                problems.append(f"amount of {item.food}: got {said}, want {expected.amount}")
        if expected.brand is not None:
            right = brand_matches(expected.brand, item)
            brands = (brands[0] + right, brands[1] + 1)
            if not right:
                problems.append(f"brand of {item.food}: got {item.brand}, want {expected.brand}")
        if expected.size is not None and item.size != expected.size:
            problems.append(f"size of {item.food}: got {item.size}, want {expected.size}")
        if not kcal_matches(expected.kcal, item):
            problems.append(f"said kcal of {item.food}: got {item.said_kcal}, want {expected.kcal}")
        if expected.bad_note:
            right = not any(bad in note.lower() for note in item.assumed for bad in expected.bad_note)
            notes = (notes[0] + right, notes[1] + 1)
            if not right:
                problems.append(f"copied note on {item.food}: {item.assumed}")

    for extra in left:
        foods_right = False
        problems.append(f"extra: {extra.food}")
    return Score(foods_right, amounts, brands, notes, problems)


def score(case: Case, items: list[ParsedItem]) -> Score:
    """Scores against each right answer and keeps the best."""
    scores = [score_answer(answer, items) for answer in case.answers]
    return min(scores, key=lambda s: (not s.foods_right, len(s.problems)))
