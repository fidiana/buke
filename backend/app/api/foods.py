"""
GET /api/foods/search: the foods to choose from for one item, best first.
POST /api/foods/nutrients: vitamins and minerals for foods already logged.
"""

import logging
from functools import lru_cache
from typing import Annotated

import httpx2
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, StringConstraints

from app.config import get_settings
from app.foods.nutrients import Micros
from app.foods.rank import database_name, has_main_word
from app.foods.records import Food
from app.foods.search import FoodSearch, SourceFailed

log = logging.getLogger("buke")
router = APIRouter()


@lru_cache
def get_food_search() -> FoodSearch:
    """Made once, so every request shares its connections and its memory of recent searches."""
    key = get_settings().usda_api_key
    # A generic name: nothing about you or your family is sent to the food databases.
    client = httpx2.AsyncClient(headers={"User-Agent": "Buke/0.1"}, timeout=12)
    # Without a key, USDA's shared demo key works for a few dozen searches an hour.
    return FoodSearch(client, key.get_secret_value() if key else "DEMO_KEY")


Search = Annotated[FoodSearch, Depends(get_food_search)]


class Found(BaseModel):
    foods: list[Food]


@router.get("/foods/search")
async def search_foods(search: Search, q: str = "", brand: str = "", named: bool = False) -> Found:
    """
    With named, only foods that carry the name asked for. A spoken food is logged without choosing from a list, so
    "not found" is better than cheese dip for fërgesë.
    """
    query, brand_name = q.strip(), brand.strip() or None
    if not query or len(query) > 120 or len(brand_name or "") > 80:
        raise HTTPException(400, "Enter a food to search for.")
    try:
        foods = await search.search(query, brand_name)
        if named and not brand_name:
            foods = [food for food in foods if has_main_word(food, database_name(query))]
        return Found(foods=foods)
    except SourceFailed as error:
        log.error("Food search failed: %s", error)
        raise HTTPException(502, "The food databases did not answer. Try again shortly.") from None


FoodId = Annotated[str, StringConstraints(pattern=r"^(usda|off):\d{1,24}$")]


class FoodIds(BaseModel):
    ids: Annotated[list[FoodId], Field(min_length=1, max_length=50)]


class Nutrients(BaseModel):
    micros: dict[str, Micros]


@router.post("/foods/nutrients")
async def lookup_nutrients(body: FoodIds, search: Search) -> Nutrients:
    return Nutrients(micros=await search.micros(body.ids))
