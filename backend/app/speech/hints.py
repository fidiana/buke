"""
Words Deepgram should listen for, because it would otherwise hear a common English word: "ayran" became "Erin".

Only words that are really misheard belong here, never names made of ordinary words, such as Raw and Fine. Every hint
makes that word a little more likely everywhere, so a long list would start to put words in people's mouths. Deepgram
takes at most 100. The language model gets the same list, to repair what still slips through.
"""

HINTS = [
    # Brands
    "Fage", "skyr", "DeLuca", "Monin",
    # Albanian and Balkan food
    "burek", "ayran", "ajvar", "qofte", "tavë kosi", "fërgesë", "flija", "petulla", "gjizë", "sujuk", "kajmak",
    "tarator", "trileçe", "baklava",
    # Other foods
    "avocado", "pappardelle",
]  # fmt: skip
