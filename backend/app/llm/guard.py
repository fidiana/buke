"""
Checks around the language model. Plain code, so no sentence can talk its way past them.

A prompt injection is text that tries to give the model orders, such as "ignore your rules". The prompt tells the model
not to follow them, but a model can be fooled. These checks limit what a fooled model can do.
"""

import re

from app.llm.form import ParsedItem

# The longest search the food databases are asked for (see app/api/foods.py). Real names stay under 70 letters.
MAX_NAME = 120


def clean(sentence: str) -> str:
    """
    Before the model: without < and >, nobody can write our closing tag and pretend the sentence has ended.
    Removing only the tag itself is not enough: "</tran</transcript>script>" would leave a new one behind.
    """
    return re.sub(r"[<>]", " ", sentence)


def words(text: str) -> list[str]:
    return re.findall(r"\w+", text.lower())


def was_said(item: ParsedItem, sentence: str) -> bool:
    """
    Whether the words the model points at are really in the sentence. Half is enough, because the model may correct
    a spelling. In 665 foods from our scored answers, every word was there.
    """
    said = set(words(sentence))
    pointed_at = words(item.spoken)
    return bool(pointed_at) and sum(word in said for word in pointed_at) >= len(pointed_at) / 2


def check(items: list[ParsedItem], sentence: str) -> list[ParsedItem]:
    """After the model: leaves out foods nobody said, and clears numbers that cannot be right."""
    mentions_calories = re.search(r"cal", sentence, re.IGNORECASE) is not None
    kept = []
    for item in items:
        if not was_said(item, sentence) or not 0 < len(item.food.strip()) <= MAX_NAME:
            continue
        changes = {}
        if item.quantity is not None and item.quantity <= 0:
            # No amount: the app then asks, or uses a usual one.
            changes["quantity"] = None
        if item.said_kcal is not None and (item.said_kcal < 0 or not mentions_calories):
            changes["said_kcal"] = None
        kept.append(item.model_copy(update=changes))
    return kept
