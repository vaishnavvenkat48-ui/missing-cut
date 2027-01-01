# Set up and run on Windows

Commands are for PowerShell, from the root of a checkout that holds both `api/` and `web/` (the merged branch).
`api/SETUP.md` covers the engine alone.

## You need

- Windows 11, Git, **Python 3.12**, **Node 24** (`web/package.json` refuses other majors), npm
- FFmpeg with libx264, and ffprobe, both on PATH
- Google Chrome. Playwright's own Chromium cannot play the H.264 clips.

## Install (once, uses the internet)

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r api/requirements.lock
.\.venv\Scripts\python.exe -m pip check
npm --prefix web ci
npm --prefix web run e2e:install      # checks that Chrome is there and plays H.264
```

## Build and run (offline)

```powershell
npm --prefix web run build
$Py = ".\.venv\Scripts\python.exe"
& $Py scripts/prepare_demo.py --set all
& $Py scripts/doctor.py                 # exit 0 means ready
& $Py scripts/run_demo.py --offline     # leave running, Ctrl+C to stop
```

Open <http://127.0.0.1:8000>. If 8000 is taken, add `--port 8010` and open that port. Projects are kept in
`.runtime/offline-demo`. For a clean start, stop the server and delete that folder.

## Work on the screens

Terminal 1, the engine:

```powershell
.\.venv\Scripts\python.exe -m uvicorn api.main:app --host 127.0.0.1 --port 8000
```

Terminal 2, the editor at <http://127.0.0.1:5173>:

```powershell
npm --prefix web run dev
```

Engine on another port: `$env:MC_API = "http://127.0.0.1:8010"` before `npm run dev`.

## Test

```powershell
npm --prefix web run typecheck
npm --prefix web run test
.\.venv\Scripts\python.exe -m pytest -q tests
```

Browser tests use the real engine, so leave `run_demo.py` running and use a second terminal:

```powershell
$env:MC_BASE_URL = "http://127.0.0.1:8000"
npm --prefix web run e2e
```

## What was actually run

1 January 2027, one Windows 11 laptop, Node 24.12.0, npm 11.6.2, Python 3.12.10, FFmpeg 9.0.1, Chrome 159. The engine and the
editor were copied into one new folder, as they will sit after the merge.

| Command | Result |
|---|---|
| `pip check` | no broken requirements |
| `prepare_demo.py --set all` | 24 clips ready in 63 seconds |
| `e2e:install` | Chrome 159 found, H.264 plays |
| `typecheck`, `test`, `build` | exit 0; 131 tests passed in 11 files |
| `doctor.py` | exit 0 |
| `run_demo.py --offline --port 8308` | served the built app |
| `smoke_demo.py`, `verify_export.py` | all checks passed; 600 frames, 20 seconds |
| `e2e` against that server | 19 passed |
| `package_demo.py --illustrative-only` | bundle made before the app was built. Make it again so it includes the app. |

**Not run:** `npm ci`, creating `.venv` and `pip install` (the copy borrowed folders that were already installed), `pytest` today,
a run with the network unplugged, the walkthrough opened from disk today, and any second computer.

## If something is wrong

| You see | Do this |
|---|---|
| The editor says the engine is not answering | Start `run_demo.py` again, then choose Retry. Saved work is kept. |
| `Port 8000 ... is already in use` | Close the other server or use `--port` |
| The server answers `/api/health` but shows no page | Run `npm --prefix web run build`, then restart it |
| Opening a sample says the pack is missing | Run `prepare_demo.py --set all` |
| Videos stay black in a deep folder | Move the checkout somewhere short. Browsers cannot open files whose full path passes 259 characters. |
| The server will not start at the demo | Open `.runtime/demo/walkthrough.html`. Make it first with `scripts/package_demo.py --illustrative-only`. |
