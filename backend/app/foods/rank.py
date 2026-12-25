"""
Puts the food that was meant first. Moved from score and rank in app/server/foods.ts.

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
    "added", "fat",
)  # fmt: skip

# Words that turn a food into a different dish or preparation. They count against it unless said.
DIFFERENT = word_set(
    "baked", "fried", "candied", "dried", "pickled", "creamed", "deviled", "benedict", "toasted", "rotisserie",
    "glutinous", "ingredient", "malted", "evaporated", "human", "chocolate", "coconut", "fruit", "zucchini", "pumpkin",
    "oats", "chips", "juice", "nectar", "pudding", "sandwich", "with", "oil", "butter", "flour", "honey",
    # Added in Python: "chicken thigh, roasted" picked "Chicken, skin (drumsticks and thighs), cooked, roasted",
    # 462 kcal per 100 g against about 180 for the meat. "skin eaten" names still win when the skin is said.
    "skin", "breaded",
)  # fmt: skip


def score(food: Food, query: str, brand: str | None) -> float:
    """Higher is better: matches the words asked for, with few extra ones."""
    asked = words(query)
    # "Walnuts, excluding honey roasted" is the plain one, so the excluded words do not count.
    name = words(re.sub(r",? excluding .*$", "", food.name, flags=re.IGNORECASE))
    brand_words = words(food.brand or "")
    known = set(name) | (word_set(brand) if brand else set())

    covered = sum(w in known for w in asked) / max(1, len(asked))
    unasked = [w for w in name if w not in asked and w not in brand_words]
    extra = sum(w not in EVERYDAY for w in unasked)
    points = covered * 10 - min(extra, 8) * 0.5 - min(len(unasked), 8) * 0.1
    # The first word of a database name is what the food is: "Bread, banana" is bread.
    if name and name[0] in asked:
        points += 2
    points -= 5 * sum(w in UNLIKELY for w in unasked) + 2 * sum(w in DIFFERENT for w in unasked)

    if brand:
        matches = all(w in brand_words or w in name for w in words(brand))
        points += 6 if matches else -6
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
    # sorted() keeps the databases' order for equal points, as the TypeScript version did.
    return sorted(unique, key=lambda food: score(food, query, brand), reverse=True)
