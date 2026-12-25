"""Foods shared by the tests. Moved from app/tests/fixtures.ts."""

from app.foods.records import Food

# Portions as returned by USDA for "Banana, raw", plus one small size.
BANANA = Food.model_validate(
    {
        "id": "usda:2709224",
        "source": "usda",
        "name": "Banana, raw",
        "brand": None,
        "per100g": {"kcal": 97, "protein": 0.74, "carbs": 22.71, "fat": 0.28},
        "servings": [
            {"label": "1 banana", "grams": 126},
            {"label": "1 slice", "grams": 6},
            {"label": "1 cup", "grams": 150},
            {"label": "1 cup, mashed", "grams": 225},
            {"label": "1 small banana", "grams": 101},
        ],
    }
)

KETCHUP = Food.model_validate(
    {
        "id": "off:01718577",
        "source": "off",
        "name": "Tomato Ketchup",
        "brand": "heinz",
        "per100g": {"kcal": 102, "protein": 1.2, "carbs": 23, "fat": 0.1},
        "servings": [{"label": "1 serving (17 g)", "grams": 17}],
    }
)


def named(name: str, like: Food = BANANA, **changes) -> Food:
    """A copy of a food with another name, as the databases return many foods that differ only by name."""
    return like.model_copy(update={"id": name, "name": name, **changes})
