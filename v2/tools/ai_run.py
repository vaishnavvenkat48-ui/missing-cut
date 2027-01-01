"""Run the reel prompt three times on the team's own key and save the first valid reply as run.json.

Run it once, on purpose:
  .venv/Scripts/python.exe v2/tools/ai_run.py --clips <folder> --i-have-permission
Without the flag it only shows what would be sent.
"""
import argparse
import hashlib
import json
import os
import subprocess
import sys
import tempfile
import unicodedata
from datetime import datetime, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
PROMPT = HERE / "prompt.txt"
RULE = HERE.parent / "rule.mjs"
RUNS_DIR = HERE / "runs"
RUN_JSON = HERE.parent / "run.json"

# Pinned so an environment base URL cannot redirect the key and stills elsewhere.
BASE_URL = "https://generativelanguage.googleapis.com/"
TIMEOUT_MS = 120_000  # per attempt; 36 stills in one request
IDS = [f"C{n:02d}" for n in range(1, 13)]
CREW = "C01"
VOCABULARY = ("repair", "entry", "welcome", "dance", "reaction", "award", "curtain", "packdown")
SAMPLE_MS = (500, 2000, 3500)
FIELDS = ("id", "activity", "observation", "reason", "meaning_known")
LIMITS = {"observation": 180, "reason": 300}
TITLES = dict(zip(IDS, (
    "Projector", "Entry queue", "Doors open", "Welcome", "Dance wide", "Dance close",
    "Dance side", "Applause", "Cheering", "Trophy", "Curtain call", "Packing up",
)))
SCHEMA = {
    "type": "object",
    "properties": {
        "cut": {"type": "array", "items": {"type": "string", "enum": IDS}, "minItems": 5, "maxItems": 5},
        "clips": {"type": "array", "minItems": 12, "maxItems": 12, "items": {
            "type": "object",
            "properties": {
                "id": {"type": "string", "enum": IDS},
                "activity": {"type": "string", "enum": list(VOCABULARY)},
                "observation": {"type": "string"},
                "reason": {"type": "string"},
                "meaning_known": {"type": "boolean"},
            },
            "required": list(FIELDS),
            "additionalProperties": False,
        }},
    },
    "required": ["cut", "clips"],
    "additionalProperties": False,
}


def _unique_keys(pairs):
    if len({key for key, _ in pairs}) != len(pairs):
        raise ValueError("duplicate key")
    return dict(pairs)


def _reject_constant(name):
    raise ValueError(name)


def validate(raw: str) -> dict:
    """Return {"cut", "clips"} in event order, or raise ValueError saying what was wrong."""
    try:
        data = json.loads(raw, object_pairs_hook=_unique_keys, parse_constant=_reject_constant)
    except (TypeError, ValueError, RecursionError):
        raise ValueError("not plain JSON, or a duplicate key or trailing text") from None
    if not isinstance(data, dict) or set(data) != {"cut", "clips"}:
        raise ValueError("top level must be exactly cut and clips")
    cut, clips = data["cut"], data["clips"]
    if (not isinstance(cut, list) or len(cut) != 5 or not all(isinstance(i, str) and i in IDS for i in cut)
            or len(set(cut)) != 5):
        raise ValueError("cut must be five different known clip IDs")
    if not isinstance(clips, list) or not all(isinstance(c, dict) and set(c) == set(FIELDS) for c in clips):
        raise ValueError("every clip needs exactly: " + ", ".join(FIELDS))
    if not all(isinstance(c["id"], str) for c in clips) or sorted(c["id"] for c in clips) != IDS:
        raise ValueError("clips must list all 12 IDs once each")
    for clip in clips:
        if clip["activity"] not in VOCABULARY:
            raise ValueError(f"{clip['id']}: activity is not in the list")
        if type(clip["meaning_known"]) is not bool:
            raise ValueError(f"{clip['id']}: meaning_known must be true or false")
        for field, limit in LIMITS.items():
            text = clip[field]
            # C* is controls, format overrides and lone surrogates; Zl and Zp are line breaks.
            if (not isinstance(text, str) or not text.strip() or len(text) > limit or any(
                    unicodedata.category(ch)[0] == "C" or unicodedata.category(ch) in ("Zl", "Zp") for ch in text)):
                raise ValueError(f"{clip['id']}: {field} must be 1 to {limit} plain characters")
    return {"cut": sorted(cut), "clips": sorted(clips, key=lambda c: c["id"])}


def take_stills(folder: Path, out: Path) -> dict[str, list[bytes]]:
    stills = {}
    for clip_id in IDS:
        stills[clip_id] = []
        for ms in SAMPLE_MS:
            jpg = out / f"{clip_id}-{ms}.jpg"
            subprocess.run(
                ["ffmpeg", "-v", "error", "-nostdin", "-ss", str(ms / 1000), "-i", str(folder / f"{clip_id}.mp4"),
                 "-frames:v", "1", "-vf", "scale='min(1280,iw)':-2", "-q:v", "3", str(jpg)],
                check=True, timeout=60,
            )
            if not jpg.is_file():
                raise SystemExit(f"Stopped: {clip_id}.mp4 has no frame at {ms} ms. Each clip needs about 4 seconds.")
            stills[clip_id].append(jpg.read_bytes())
    return stills


def question_for(result: dict, titles: dict) -> str | None:
    """Ask the page's own rule.mjs, so this report cannot disagree with the page."""
    script = (
        "const {pickQuestion} = await import(process.argv[1]); let s = '';"
        "for await (const c of process.stdin) s += c;"
        "const {clips, cut} = JSON.parse(s); console.log(pickQuestion(clips, cut)?.id ?? '')"
    )
    clips = [{**c, "title": titles[c["id"]]} for c in result["clips"]]
    done = subprocess.run(
        ["node", "--input-type=module", "-e", script, RULE.as_uri()],
        input=json.dumps({"clips": clips, "cut": result["cut"]}), capture_output=True, text=True, check=True, timeout=30,
    )
    return done.stdout.strip() or None


def _ask(client, model, contents, settings) -> str:
    import httpx
    import httpx2

    transport = (httpx.TransportError, httpx2.TransportError, ConnectionError, TimeoutError)
    for attempt in (1, 2):
        try:
            return client.models.generate_content(model=model, contents=contents, config=settings).text
        except transport:
            if attempt == 2:
                raise


def main(argv=None, client=None) -> int:
    cli = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    cli.add_argument("--clips", required=True, type=Path, help="folder with C01.mp4 to C12.mp4")
    cli.add_argument("--titles", default="default", help='JSON file {"C01": "title", ...}, or "default"')
    cli.add_argument("--footage", choices=("illustration", "recording"), default="illustration",
                     help="recording only if every clip is real footage; the page labels illustrations")
    cli.add_argument("--i-have-permission", action="store_true",
                     help="everyone in the clips agreed to stills being sent to the AI provider")
    args = cli.parse_args(argv)

    # One set only: rerunning until the answer suits the story would be a scripted omission.
    if any(RUNS_DIR.glob("run-*.json")):
        raise SystemExit(f"Stopped: {RUNS_DIR} already holds a set of runs. It is never overwritten.")
    missing = [f"{i}.mp4" for i in IDS if not (args.clips / f"{i}.mp4").is_file()]
    if missing:
        raise SystemExit(f"Stopped: {args.clips} is missing {', '.join(missing)}.")
    titles = TITLES
    if args.titles != "default":
        titles = json.loads(Path(args.titles).read_text(encoding="utf-8-sig"))
        if not (isinstance(titles, dict) and sorted(titles) == IDS
                and all(isinstance(t, str) and t.strip() for t in titles.values())):
            raise SystemExit("Stopped: the titles file must map each of C01 to C12 to a title.")

    prompt = PROMPT.read_text(encoding="utf-8")
    vocabulary = "Activity list: " + ", ".join(VOCABULARY)
    stills_dir = Path(tempfile.mkdtemp(prefix="missing-cut-stills-"))
    stills = take_stills(args.clips, stills_dir)
    model = os.environ.get("GEMINI_MODEL", "").strip()
    key = os.environ.get("GEMINI_API_KEY", "").strip()

    print(f"To: Google Gemini API, {BASE_URL}")
    print(f"Model: {model or '(GEMINI_MODEL is not set)'}")
    print("Requests: 3 (each may be retried once if the network fails). Each request holds:")
    print(f"\n{prompt}\n{vocabulary}\n")
    for clip_id in IDS:
        sizes = ", ".join(f"{ms} ms ({len(s)} bytes)" for ms, s in zip(SAMPLE_MS, stills[clip_id]))
        print(f"  {clip_id}: stills at {sizes}")
    print(f"Look at the 36 stills before sending: {stills_dir}")
    print("Titles, file names, audio and video are not sent.\n")

    if not args.i_have_permission:
        raise SystemExit("Nothing was sent. Add --i-have-permission once everyone in these clips has agreed.")
    if not key:
        raise SystemExit("Nothing was sent. Set GEMINI_API_KEY.")
    if not model:
        raise SystemExit("Nothing was sent. Set GEMINI_MODEL.")

    from google import genai
    from google.genai import types

    # Clip IDs only, never titles: a title such as "Projector" would give the answer away.
    parts = [types.Part(text=vocabulary)]
    for clip_id in IDS:
        for ms, still in zip(SAMPLE_MS, stills[clip_id]):
            parts.append(types.Part(text=f"{clip_id}, still at {ms} ms"))
            parts.append(types.Part.from_bytes(data=still, mime_type="image/jpeg"))
    contents = [types.Content(role="user", parts=parts)]
    settings = types.GenerateContentConfig(
        system_instruction=prompt,
        response_mime_type="application/json",
        response_json_schema=SCHEMA,
        automatic_function_calling=types.AutomaticFunctionCallingConfig(disable=True),
    )
    own = client is None
    if own:
        client = genai.Client(
            enterprise=False,
            api_key=key,
            http_options=types.HttpOptions(
                base_url=BASE_URL, timeout=TIMEOUT_MS, retry_options=types.HttpRetryOptions(attempts=1),
            ),
        )

    RUNS_DIR.mkdir(parents=True, exist_ok=True)
    prompt_hash = hashlib.sha256(prompt.encode()).hexdigest()
    valid = []  # (run number, run_at, result)
    try:
        for n in (1, 2, 3):
            try:
                reply = _ask(client, model, contents, settings)
            except Exception as error:
                # The provider's message can contain the key, so only the error's type and code are shown.
                code = getattr(error, "code", "")
                print(f"Run {n}: no reply ({type(error).__name__} {code if type(code) is int else ''}).")
                continue
            run_at = datetime.now(timezone.utc).isoformat(timespec="seconds")
            if reply and key in reply:
                print(f"Run {n}: invalid, the reply held the API key. Not saved.")
                continue
            with (RUNS_DIR / f"run-{n}.json").open("x", encoding="utf-8") as f:
                json.dump({"model": model, "run_at": run_at, "prompt_sha256": prompt_hash, "reply": reply}, f, indent=2)
            try:
                valid.append((n, run_at, validate(reply)))
                print(f"Run {n}: valid.")
            except ValueError as error:
                print(f"Run {n}: invalid, {error}.")
    finally:
        if own:
            client.close()

    if not valid:
        print(f"\nNo valid run. {RUN_JSON} is unchanged.")
        print(f"Any replies are in {RUNS_DIR}; move that folder aside (keep it) before running again.")
        return 1

    dropped = {i: sum(i not in result["cut"] for _, _, result in valid) for i in IDS}
    first, run_at, result = valid[0]
    document = {
        "source": "model",
        "footage": args.footage,
        "model": model,
        "run_at": run_at,
        "runs": {"total": 3, "valid": len(valid), "dropped": dropped},
        "cut": result["cut"],
        "clips": [{"id": c["id"], "title": titles[c["id"]], "file": f"{c['id']}.mp4",
                   **{f: c[f] for f in FIELDS[1:]}} for c in result["clips"]],
    }
    partial = RUN_JSON.with_suffix(".tmp")
    partial.write_text(json.dumps(document, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    partial.replace(RUN_JSON)
    print(f"\nWrote {RUN_JSON} from run {first}, the first valid one.")

    print(f"\nHow often each clip was dropped, out of {len(valid)} valid run(s):")
    for clip_id in IDS:
        print(f"  {clip_id} {titles[clip_id]}: {dropped[clip_id]} of {len(valid)}")
    asked = None
    for n, _, run in valid:
        try:
            about = question_for(run, titles)
        except (OSError, subprocess.SubprocessError):
            print(f"Could not run {RULE}, so whether the page asks a question is unchecked.")
            return 0
        print(f"Run {n}: rule.mjs would " + (f"ask about {about} ({titles[about]})." if about else "ask nothing."))
        if n == first:
            asked = about

    if CREW in result["cut"]:
        print(f"\nTHE CREW WAS NOT DROPPED: the saved run keeps {CREW}. The story must change, not the result.")
    elif asked != CREW:
        print(f"\nThe saved run drops {CREW} but does not ask about it. The story must change, not the result.")
    elif dropped[CREW] < len(valid):
        print(f"\nThe crew was NOT dropped in {len(valid) - dropped[CREW]} of {len(valid)} valid runs. Say so.")
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(errors="replace")
    sys.exit(main())
