"""Shared test settings. pytest reads this file by itself."""

import pytest


@pytest.fixture
def anyio_backend():
    """Run async tests with Python's own asyncio, as the server does."""
    return "asyncio"
