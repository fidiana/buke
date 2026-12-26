"""Every setting the server needs, in one place."""

from functools import lru_cache
from pathlib import Path

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND = Path(__file__).resolve().parents[1]


class Settings(BaseSettings):
    """
    Pydantic fills these in from environment variables, then from the .env files: CLAUDE_MODEL becomes
    claude_model. A blank line in a .env file counts as not set.
    """

    model_config = SettingsConfigDict(
        env_file=(BACKEND / ".env"), env_ignore_empty=True, extra="ignore"
    )

    # Reads sentences. None means not set up.
    # A SecretStr prints as **********, so a key cannot end up in a log by accident.
    anthropic_api_key: SecretStr | None = None
    # Which Claude reads them. Haiku won the first scores; Opus is the upgrade if real sentences need it.
    claude_model: str = "claude-haiku-5-5"
    # Writes down speech. None means sentences are typed.
    deepgram_api_key: SecretStr | None = None
    # Finds foods. Without it, a very limited demo key is used.
    usda_api_key: SecretStr | None = None
    # The built React app (index.html and its files). The container sets it; while developing, Vite serves the app.
    app_dir: Path | None = None


@lru_cache
def get_settings() -> Settings:
    """Reads the files once and hands out the same copy after that."""
    return Settings()
