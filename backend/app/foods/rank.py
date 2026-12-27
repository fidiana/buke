"""
Puts the food that was meant first.

The databases answer "banana" with banana bread, banana chips and baked banana before plain banana. This gives each
result points for the words that were asked for, and takes points away for words that make it a different food.
"""

import re
import unicodedata

from app.foods.records import Food


def singular(word: str) -> str:
    """ "dates" and "date" are the same word, as are "berries" and "berry"."""
    if len(word) <= 3 or word.endswith("ss"):
        return word
    if re.search(r"[^k]ies$", word):
        return word[:-3] + "y"
    if re.search(r"(oes|ches|shes|sses|xes)$", word):
        return word[:-2]
    return word.removesuffix("s")


def words(text: str) -> list[str]:
    """ "Crème Fraîche, 30%" becomes ["creme", "fraiche", "30%"]."""
    plain = "".join(c for c in unicodedata.normalize("NFD", text) if not unicodedata.combining(c))
    found = [singular(w) for w in re.split(r"[^a-z0-9%]+", plain.lower()) if w]
    return ["oat" if w == "oatmeal" else w for w in found]


def word_set(*names: str) -> set[str]:
    return set(words(" ".join(names)))


# Kinds of product that are rarely meant unless the words are said.
UNLIKELY = word_set("baby", "babyfood", "toddler", "infant", "cookie", "mix", "powder", "dehydrated")

# Words that describe the everyday form of a food, so they do not count against a match.
EVERYDAY = word_set(
    "raw", "whole", "plain", "nfs", "ns", "as", "to", "fresh", "regular", "cooked", "boiled", "poached", "white", "no",
    "added", "fat", "type", "form",
)  # fmt: skip

# Words that turn a food into a different dish or preparation. They count against it unless said.
DIFFERENT = word_set(
    "baked", "fried", "candied", "dried", "pickled", "creamed", "deviled", "benedict", "toasted", "rotisserie",
    "glutinous", "ingredient", "malted", "evaporated", "human", "chocolate", "coconut", "fruit", "zucchini", "pumpkin",
    "oats", "chips", "juice", "nectar", "pudding", "sandwich", "with", "oil", "butter", "flour", "honey",
    # Added in Python: "chicken thigh, roasted" picked "Chicken, skin (drumsticks and thighs), cooked, roasted",
    # 462 kcal per 100 g against about 180 for the meat. "skin eaten" names still win when the skin is said.
    "skin", "breaded", "glazed", "meatless",
)  # fmt: skip


# Ways of cooking. When one is said, an uncooked food is the wrong answer.
COOKED = word_set(
    "cooked", "sauteed", "fried", "roasted", "grilled", "steamed", "boiled", "baked", "braised", "broiled", "stewed",
)  # fmt: skip
UNCOOKED = word_set("raw", "unprepared", "uncooked")


# Foods the databases know under another name. Only a whole name: "zucchini bread" stays as it is.
OTHER_NAMES = {
    r"zucchinis?|courgettes?": "summer squash",
    r"byreks?|böreks?|boreks?": "burek",
    r"qofte|kofte|köfte|ćufte|cufte": "meatballs",
}


def database_name(query: str) -> str:
    """ "qofte, grilled" becomes "meatballs, grilled"."""
    for said, listed in OTHER_NAMES.items():
        query = re.sub(rf"^({said})(?=,|$)", listed, query.strip(), flags=re.IGNORECASE)
    return query


def usda_wording(query: str) -> str:
    """The everyday foods in the database rarely say "sauteed" or "steamed", but "cooked" with or without added fat."""
    query = re.sub(r"\bsaut[eé]+d\b", "cooked, fat added", query, flags=re.IGNORECASE)
    return re.sub(r"\bsteamed\b", "cooked, no added fat", query, flags=re.IGNORECASE)


def has_main_word(food: Food, query: str) -> bool:
    """The first word is the food itself: "zucchini, sauteed" is not answered by sauteed onions."""
    asked = words(query)
    return bool(asked) and asked[0] in words(f"{food.name} {food.brand or ''}")


def has_brand(food: Food, brand: str) -> bool:
    known = words(f"{food.brand or ''} {food.name}")
    return all(word in known for word in words(brand))


def main_word(query: str) -> str:
    """The first word as it was written: "skyr, plain" is skyr."""
    return re.split(r"[\s,]+", query.strip())[0]


def without_cooking(query: str) -> str:
    """ "zucchini, sauteed" becomes "zucchini, cooked"."""
    kept = [w for w in re.split(r"[\s,]+", query) if w and not COOKED & set(words(w))]
    return f"{' '.join(kept)}, cooked"


def score(food: Food, query: str, brand: str | None) -> float:
    """Higher is better: matches the words asked for, with few extra ones."""
    asked = words(query)
    # "Walnuts, excluding honey roasted" is the plain one, so the excluded words do not count.
    name = words(re.sub(r",? excluding .*$", "", food.name, flags=re.IGNORECASE))
    brand_words = words(food.brand or "")
    known = set(name) | (word_set(brand) if brand else set())

    # A food that is just "cooked" nearly answers any way of cooking, but the exact word is better.
    nearly = sum(w in COOKED and w not in known and "cooked" in known for w in asked)
    covered = (sum(w in known for w in asked) + 0.8 * nearly) / max(1, len(asked))
    unasked = [w for w in name if w not in asked and w not in brand_words]
    extra = sum(w not in EVERYDAY for w in unasked)
    points = covered * 10 - min(extra, 8) * 0.5 - min(len(unasked), 8) * 0.1
    # The first word of a database name is what the food is: "Bread, banana" is bread.
    if name and name[0] in asked:
        points += 2
    if COOKED & set(asked) and UNCOOKED & set(unasked):
        points -= 6
    no_fat = re.search(r"no added fat|without fat", food.name, re.IGNORECASE)
    if "sauteed" in asked:
        if re.search(r"sauteed|fat added|with oil|with butter", food.name, re.IGNORECASE):
            points += 1
        elif no_fat or "boiled" in unasked:
            points -= 1
    if "steamed" in asked and (no_fat or "boiled" in unasked):
        points += 1
    if "canned" in unasked:
        points -= 0.2  # only decides between two that are otherwise as good
    points -= 5 * sum(w in UNLIKELY for w in unasked) + 2 * sum(w in DIFFERENT for w in unasked)

    if brand:
        points += 6 if has_brand(food, brand) else -6
    else:
        # For unbranded foods prefer generic database entries with household portions.
        if food.source == "usda" and not food.brand:
            points += 3
        if food.servings:
            points += 0.5
    return points


def rank(foods: list[Food], query: str, brand: str | None) -> list[Food]:
    """Best first. The same food found twice is kept once."""
    unique = list({food.id: food for food in foods}.values())
    # sorted() keeps the databases' order for equal points.
    return sorted(unique, key=lambda food: score(food, query, brand), reverse=True)
