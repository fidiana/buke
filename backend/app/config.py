"""Every setting the server needs, in one place."""

from functools import lru_cache
from pathlib import Path

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND = Path(__file__).resolve().parents[1]


class Settings(BaseSettings):
    """
    Pydantic fills these in from environment variables, then from the .env files: OLLAMA_MODEL becomes
    ollama_model. A blank line in a .env file counts as not set.
    """

    model_config = SettingsConfigDict(
        env_file=(BACKEND / ".env"), env_ignore_empty=True, extra="ignore"
    )

    # Reads sentences. None means not set up.
    ollama_model: str | None = None
    # A SecretStr prints as **********, so a key cannot end up in a log by accident.
    anthropic_api_key: SecretStr | None = None
    # Writes down speech.
    stt_url: str | None = None
    # Finds foods. Without it, a very limited demo key is used.
    usda_api_key: SecretStr | None = None


@lru_cache
def get_settings() -> Settings:
    """Reads the files once and hands out the same copy after that."""
    return Settings()
