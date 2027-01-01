# Filming the real shots

Status: **nothing has been filmed.** Every clip in the app today is an illustration.

## Every take

- Landscape, 1080p, 30 fps. Hold each take **6 to 8 seconds**. The reel uses four of them, chosen later.
- Start recording, wait one second, then start the action. Keep holding for one second after it ends.
- Rest the phone on something solid. No zooming during a take.
- **iPhone: turn HDR off** before the first take: Settings > Camera > Record Video > HDR Video. The app converts HDR,
  but that has only been tested with generated clips, never with a file from a real phone.
- Keep out logos, posters, screens with private content, music and passers-by. The reel is silent, so nobody needs to speak.
- Film two good takes of each shot and write down which is better and why.
- Send original files, not copies that went through a chat app. Accepted: `.mp4`, `.mov`, `.webm`, up to 250 MiB and 120 seconds.

## Stage the repair safely

Use a prop or an **unplugged** projector with a loose, unpowered cable. No open casing, mains wiring, ladder, or real fault.
An adult in charge watches. To show the light coming on, move clear, then plug in and switch on a working projector as
normal. Say in the entry and the demo that this moment is **staged**.

## Festival: 12 shots

| ID | Shot | Film this |
|---|---|---|
| C01 | Projector repair | Two volunteers adjust the prop cable; the projector light comes on. Staged. |
| C02 | Entry queue | People waiting at the door, from the side |
| C03 | Doors open | Doors open and the first people walk in |
| C04 | Welcome | Someone greets the audience from the stage |
| C05 | Dance wide | The whole dance, full stage in frame |
| C06 | Dance close | One dancer, close. Same costume, light and stage as C05 |
| C07 | Dance side | The same dance from the side |
| C08 | Applause | The audience claps, faces towards the camera |
| C09 | Cheering | A different part of the audience cheers |
| C10 | Trophy | A plain trophy with no institution's name is handed over |
| C11 | Curtain call | Performers line up and bow |
| C12 | Packing up | People stack chairs and coil cables |

## Theatre rehearsal: 12 shots

| ID | Shot | Film this |
|---|---|---|
| T01 | Cast arrives | Cast walk in with bags |
| T02 | Cue check | Someone checks a light or sound cue at the desk |
| T03 | Director welcome | The director speaks to the cast |
| T04 | Stage left | A movement scene from stage left |
| T05 | Ensemble | The whole cast moving together, wide |
| T06 | Director reaction | The director's face while watching |
| T07 | Cast reaction | Cast members watching from the side |
| T08 | Solo detail | One performer's hands or feet, close |
| T09 | Dress run ending | The final bow |
| T10 | Notes and thanks | The director thanks the cast |
| T11 | Fold backdrop | Two people fold the backdrop |
| T12 | Clear props | Props go back into boxes |

Keep one activity in each shot. The ID decides the title and label, so check that each file shows its own activity.

## Permission checklist (blank)

Ask willing adults only, in writing, **before** filming. These are three separate questions. A yes to one is not a yes to another.
If anyone in a shot says no, leave the shot out or film it again without them.

| Shot | Everyone in it was asked | Local review | Stills to a named AI provider | Public showing | Reference in the private register |
|---|---|---|---|---|---|
| | ☐ | ☐ yes ☐ no | ☐ yes ☐ no, provider: | ☐ yes ☐ no | |

Keep the register outside this repository. For each person it records: purpose, who approved, who may see it, the date it will
be deleted, and how to withdraw. **Do not write names in this file.**

## Bring the files in

Either choose them in the editor's import queue, or prepare a whole pack from a private folder outside the repository. The
format is in `api/MEDIA.md`:

```powershell
.\.venv\Scripts\python.exe scripts/prepare_demo.py --set fest --source-dir "D:\private\approved-footage"
```

Guided mode is refused for real footage, because its saved observation describes the drawing.
