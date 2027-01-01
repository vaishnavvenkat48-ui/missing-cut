# The Missing Cut, version 2

An AI editor that shows who it left out, and asks why they mattered. One static page: no server, build, account or outside request.

## Open it

Browsers block JavaScript modules on pages opened straight from a folder, so use any static server:

```
cd v2
py -m http.server
```

Then open http://localhost:8000. To publish, upload this folder to any static host.

## What is real

- `run.json` is an **example written by the team**, not an AI result. The page says so at the top of every step.
- The clips and the painted scenes are illustrations. Nobody in them is a real person.
- When `tools/ai_run.py` saves a real run, `source` becomes `"model"` and the line changes to "Saved run of <model>, <date>". It keeps saying "Illustrative footage" unless the run was made with `--footage recording`, which is only for real clips.

## How it decides

- **The question** (`rule.mjs`): the first dropped shot whose activity is nowhere in the reel and whose importance the AI could not explain. If there is none, it asks nothing.
- **The two swaps** (`offers` in `story.mjs`): one that leaves the lost shot's activity in the reel, and one that removes the last shot of an activity. Ties go to the later shot. The reel's opening and ending are offered only when nothing else fits. If every shot costs the same kind of loss, both offers are of that kind.
- Playing a swap changes nothing. Undo returns to the previous reel.
- If the person who answers says no, their words and name are never stored.
- Everything is kept in this browser tab only. "Start again" clears it.

## run.json

```
{ "source": "example" | "model", "footage": "illustration" | "recording", "model": null | "<exact name>", "run_at": null | "<ISO date>",
  "runs": { "total": 3, "valid": 3, "dropped": { "C01": 3 } },       optional, real runs only
  "cut": [five clip ids],
  "clips": [{ "id", "title", "file", "activity", "observation", "reason", "meaning_known" }] }
```

`observation` reads best as lower-case words that finish "I can see …". A full sentence is quoted instead. A broken file shows a plain message, never a half-built page.

## Files

| File | Holds |
| --- | --- |
| `index.html`, `style.css`, `app.js` | The page: one scroll through six scenes. A scene that needs an answer is added after it |
| `world.mjs`, `art/` | The painted scenes and how their layers move. Positions: `art/world.json`, credits: `art/CREDITS.json` |
| `cards.mjs`, `cards.css` | The deck of dropped shots |
| `air.mjs`, `sparks.mjs` | What drifts in each scene, and what bursts: a turned card, a shot that came back, the mouse |
| `story.mjs` | Every sentence that depends on the run |
| `rule.mjs` | The question rule and the cost of a swap |
| `clips/`, `tools/` | Footage, and the scripts that make the clips and save a real run |
| `fonts/` | Playfair Display Italic and Lato, SIL Open Font License. Italic is always what is missing |

## Check it

```
node rule.test.mjs
node story.test.mjs
```

## Known limits

- The portrait beside the question shows the projector crew. If a run asks about another shot, that shot plays in the frame instead.
- The frames on the bench are painted for the five shots of the example cut. Any other shot lies flat in their place.
