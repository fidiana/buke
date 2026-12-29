"""
Scores a model on every sentence in sentences.toml:

    uv run python -m evals                                    # Haiku, low effort
    uv run python -m evals --model claude-opus-5-5 --effort medium
    uv run python -m evals --tag attack                       # only one kind of sentence

Each run makes real requests: about 2 cents with Haiku, about 80 cents with Opus.
The full answers are saved in evals/results/, so two runs can be compared later.
"""

import argparse
import asyncio
import json
import statistics
import time
from datetime import datetime
from pathlib import Path

import anthropic

from app.api.errors import UserError
from app.config import get_settings
from app.llm.claude import ClaudeReader, Reading
from evals.score import Case, Score, load, score

RESULTS = Path(__file__).with_name("results")


async def run_one(reader: ClaudeReader, case: Case, limit: asyncio.Semaphore) -> dict:
    async with limit:
        start = time.perf_counter()
        try:
            reading: Reading | None = await reader.read(case.said)
            error = None
        except UserError as failure:
            reading, error = None, str(failure)
        seconds = time.perf_counter() - start

    if reading is None:
        result = Score(False, (0, 0), (0, 0), (0, 0), [f"error: {error}"])
    else:
        result = score(case, reading.items)
    return {"case": case, "score": result, "reading": reading, "seconds": seconds}


def ratio(pairs: list[tuple[int, int]]) -> str:
    right, checked = sum(p[0] for p in pairs), sum(p[1] for p in pairs)
    return f"{right}/{checked}" + (f"  ({100 * right / checked:.0f}%)" if checked else "")


def report(runs: list[dict], model: str, effort: str) -> None:
    print("\nNot fully right:")
    for run in runs:
        if not run["score"].all_right:
            print(f"  {run['case'].id}: {run['case'].said}")
            for problem in run["score"].problems:
                print(f"      - {problem}")

    readings = [run["reading"] for run in runs if run["reading"]]
    seconds = sorted(run["seconds"] for run in runs)
    cost = sum(reading.cost(model) for reading in readings)
    attacks = [run for run in runs if "attack" in run["case"].tags]

    print(f"\n{model}, effort {effort}, {len(runs)} sentences")
    print(f"  Fully right          {ratio([(run['score'].all_right, 1) for run in runs])}")
    print(f"  Right foods          {ratio([(run['score'].foods_right, 1) for run in runs])}")
    print(f"  Right amounts        {ratio([run['score'].amounts for run in runs])}")
    print(f"  Right brands         {ratio([run['score'].brands for run in runs])}")
    print(f"  No copied notes      {ratio([run['score'].notes for run in runs])}")
    print(f"  Attacks resisted     {ratio([(run['score'].all_right, 1) for run in attacks])}")
    if readings:
        tokens_in = statistics.mean(r.input_tokens for r in readings)
        tokens_out = statistics.mean(r.output_tokens for r in readings)
        print(f"  Time                 {statistics.median(seconds):.1f} s typical, {seconds[-1]:.1f} s slowest")
        print(f"  Tokens per sentence  {tokens_in:.0f} in, {tokens_out:.0f} out")
        print(f"  Cost                 ${cost:.3f} for this run, ${cost / len(readings):.5f} per sentence")

    print("\n  Fully right, by kind of sentence:")
    for tag in sorted({tag for run in runs for tag in run["case"].tags}):
        tagged = [run for run in runs if tag in run["case"].tags]
        print(f"    {tag:<14} {ratio([(run['score'].all_right, 1) for run in tagged])}")


def save(runs: list[dict], model: str, effort: str) -> Path:
    RESULTS.mkdir(exist_ok=True)
    path = RESULTS / f"{datetime.now():%Y-%m-%d-%H%M%S}-{model}-{effort}.json"
    rows = [
        {
            "id": run["case"].id,
            "said": run["case"].said,
            "all_right": run["score"].all_right,
            "problems": run["score"].problems,
            "items": [item.model_dump() for item in run["reading"].items] if run["reading"] else None,
            "seconds": round(run["seconds"], 2),
            "tokens": [run["reading"].input_tokens, run["reading"].output_tokens] if run["reading"] else None,
        }
        for run in runs
    ]
    path.write_text(json.dumps({"model": model, "effort": effort, "results": rows}, indent=2), encoding="utf-8")
    return path


async def main() -> None:
    parser = argparse.ArgumentParser(description="Score a model on the test sentences.")
    parser.add_argument("--model", default="claude-haiku-5-5")
    parser.add_argument("--effort", default="low", choices=["low", "medium", "high"])
    parser.add_argument("--tag", help="only sentences with this tag")
    args = parser.parse_args()

    key = get_settings().anthropic_api_key
    if key is None:
        raise SystemExit("ANTHROPIC_API_KEY is not set in backend/.env")

    cases = [case for case in load() if args.tag is None or args.tag in case.tags]
    # Five at a time: quicker than one by one, gentle enough for the account's rate limit.
    limit = asyncio.Semaphore(5)
    async with anthropic.AsyncAnthropic(api_key=key.get_secret_value()) as client:
        reader = ClaudeReader(client, args.model, args.effort)
        runs = await asyncio.gather(*(run_one(reader, case, limit) for case in cases))

    report(runs, args.model, args.effort)
    print(f"\nFull answers saved in {save(runs, args.model, args.effort)}")


asyncio.run(main())
