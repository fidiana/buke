"""GET /api/status: tells the app what is set up, so it can explain what is missing."""

from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.config import Settings, get_settings

router = APIRouter()


class Status(BaseModel):
    """The answer. Pydantic turns it into JSON."""

    parse: bool
    transcribe: bool
    # Python names use underscores; the app expects the JavaScript spelling.
    demo_food_key: bool = Field(serialization_alias="demoFoodKey")


@router.get("/status")
def read_status(settings: Annotated[Settings, Depends(get_settings)]) -> Status:
    return Status(
        parse=settings.ollama_model is not None or settings.anthropic_api_key is not None,
        transcribe=settings.stt_url is not None,
        demo_food_key=settings.usda_api_key is None,
    )
