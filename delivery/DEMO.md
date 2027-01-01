# The four-minute demo

Status: **not rehearsed by people yet, and not recorded.** Times are targets.
This script is for the editor. The version 2 page has its own three-minute script on page 11 of the version 2 guide.

**Saisagar** talks and drives the laptop. **Venkat** prepares, watches the clock and has the backup ready.

## Before the judges arrive (Venkat)

1. Start the app: `.\.venv\Scripts\python.exe scripts/run_demo.py --offline`. Open <http://127.0.0.1:8000> in Chrome.
2. Turn notifications off, plug the laptop in, set browser zoom to 100%, sound off. The reel is silent.
3. Tab 1: choose **Open reviewed festival**. It drafts the first cut by itself. Check the brief says **3 of 4**, mean Q **94.4**, Repair missing.
   Shots: Doors open, Dance wide, Dance close, Applause, Trophy.
4. Tab 2: choose **Open festival**. Here one clip, “Projector setup”, still needs review. Leave it unreviewed.
5. Tab 3: in another reviewed festival apply A, choose **Approve this cut**, **Render the silent MP4**, and download it, so a finished file exists if rendering is slow.
6. Open `.runtime/demo/walkthrough.html` in a background window. It needs no server.
7. Disconnect from the internet and play the reel once.

## The script

| Time | Saisagar does | Saisagar says | Venkat |
|---|---|---|---|
| 0:00 | Plays the first cut in full (20 seconds) | “You saw the doors, the dance, the applause and the award. Who got the show running?” Wait. | Starts the clock |
| 0:25 | Under **Left out**, points to “Repair is not in this cut”, then to Dance side under the other angles | “One of these is a spare angle. The other is the only shot of two people fixing the projector.” | Checks that the illustrative badge is visible |
| 0:55 | Tab 2: **Review this shot**. Shows the suggestion “Unknown”, reads the organiser's note, ticks Repair, chooses **Confirm as Repair** | “A cable is visible. That they saved the show comes from a person.” | Says it is a **saved example**, not a live AI call |
| 1:30 | Tab 1: **See what it would cost** beside Projector repair. A removes Dance close, B removes Applause. Plays both, asks a judge to choose | “Bringing them back costs someone else. Who would you lose?” | Confirms: A is 4 of 4 and 86.4. B is 3 of 4 and 86.8, and loses the only reaction. |
| 2:20 | **Apply A** or **Apply B**, plays it, then **Undo** | “Still twenty seconds. The original files never changed.” | Has the finished MP4 ready |
| 2:50 | Shows the study plan | “We have not tested this with people yet. This is how we will.” | Replaces this line **only** if real sessions have been run |
| 3:30 | Returns to the crew shot and stops | “The editor decides what matters. We show what each cut costs.” | Stops the clock at 4:00 |

C01 is used because it is the clearest example. If a judge asks for a different shot, open it. The engine works out the options each time.

## If something breaks

| Problem | Do this |
|---|---|
| A video will not play | Press Play again once, then reload. The saved cut is kept. |
| The app stops | Venkat restarts `run_demo.py`. Saisagar carries on in the walkthrough and says it is precomputed. |
| Running late at 1:30 | Use **Replay the change** on A and B in place of two full plays |
| Running late at 2:20 | Skip playing the applied cut. Apply, Undo, move on. |
| A render takes too long | Show the finished MP4 and say when it was made |

## Questions to be ready for

- **Is the AI live?** No. The sample shows a saved example. The engine can ask Gemini, but no live request has been made.
- **Is the footage real?** No, it is drawn by our own code, and labelled. If it is filmed later, the repair is staged and we say so.
- **Did you script the omission?** The ratings and labels in the sample were chosen for this story. The draft and the swaps are worked out by a fixed rule from those values.
- **Why not pick the best swap automatically?** Two cuts can cover the same things and feel different. The editor decides.
- **Does the score measure worth?** No. It rates clarity, stability and framing only.
- **What is proven?** Read from `STATUS.md`. Software tests say nothing about whether people edit better.

## Captions for a recording

Burn in short captions for what is said, 42 characters a line at most, and keep them off the lower part of the player. Label
illustrated footage and saved suggestions on screen. MP4, at most five minutes. A person must watch the whole file before anyone says it exists.
