"""
Tries one sentence by hand and shows what Claude made of it:

    uv run python -m app.llm "a salad with some lettuce and some olive oil"
    uv run python -m app.llm --model claude-opus-5-5 --effort medium "two, no, three slices of toast"

Each run is one real request and costs a fraction of a cent.
"""

import argparse
import asyncio
import time

import anthropic

from app.config import get_settings
from app.llm.claude import ClaudeReader


async def main() -> None:
    parser = argparse.ArgumentParser(description="Read the foods in one sentence with Claude.")
    parser.add_argument("sentence")
    parser.add_argument("--model", default="claude-haiku-5-5")
    parser.add_argument("--effort", default="low", choices=["low", "medium", "high"])
    args = parser.parse_args()

    key = get_settings().anthropic_api_key
    if key is None:
        raise SystemExit("ANTHROPIC_API_KEY is not set in backend/.env")

    async with anthropic.AsyncAnthropic(api_key=key.get_secret_value()) as client:
        start = time.perf_counter()
        reading = await ClaudeReader(client, args.model, args.effort).read(args.sentence)
        seconds = time.perf_counter() - start

    for item in reading.items:
        amount = "no amount said" if item.quantity is None else f"{item.quantity:g} {item.unit}"
        brand = f" [brand: {item.brand}]" if item.brand else ""
        size = f" ({item.size})" if item.size else ""
        notes = f"   (assumed: {'; '.join(item.assumed)})" if item.assumed else ""
        print(f"- {item.food}{brand}: {amount}{size}   <- \"{item.spoken}\"{notes}")
    if not reading.items:
        print("(no foods found)")

    cost = reading.cost(args.model)
    print(f"\n{seconds:.1f} s, {reading.input_tokens} tokens in, {reading.output_tokens} out, about ${cost:.5f}")


asyncio.run(main())
