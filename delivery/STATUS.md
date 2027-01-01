# Editor status

```text
Owner / phase / branch / checked HEAD
  Saisagar / S1 to S6 / feat/saisagar-editor / 9edef9e3ca8ad8975ef5dcf10a400b2caa13a771
  Committed on the fork vaishnavvenkat48-ui/missing-cut. Saisagar has not reviewed it yet.
Outcome: PARTIAL. S1 to S4 pass. S5 works and no study has been run. S6 passes in the browser; the rehearsal is not done.
Implemented: local editor in web/src: start and brief, import and review, playback, what is left out, comparison, apply and
  undo, approve and export, history, study mode at #/pilot. Browser tests in web/e2e. Papers in delivery/.
Observed (1 January 2027, engine and editor copied together into a new folder):
  npm run typecheck          exit 0
  npm run test               exit 0, 132 passed in 12 files. These use fake replies.
  npm run build              exit 0
  scripts/doctor.py          exit 0
  scripts/smoke_demo.py      all checks passed
  scripts/verify_export.py   600 frames, 20.000 seconds, no defects
  npm run e2e                19 passed in 50.9 s: real engine, built app, real files, nothing mocked
Proof: web/e2e/*.spec.ts, titled with the acceptance IDs below. Commands and versions: delivery/SETUP.md
Not run: see the list under the table
Boundaries: py -3.12 tools/mc.py scope saisagar -> OK, 123 changed paths, all under web/ and delivery/
Handoff: a person reviews and commits web/ and delivery/, then runs npm ci and the clean rehearsal (playbook section 7)
  in a fresh clone. Needs Venkat's branch.
```

## Acceptance rows (playbook section 8)

| ID | Result | Evidence |
|---|---|---|
| D01 | PARTIAL | Ran with no key, and the browser made no request outside 127.0.0.1. Not a fresh install, and the network was not unplugged. |
| D02 | PASS | `brief.spec.ts` |
| D03 | Engine row | The editor showed clear reasons for a corrupt file and a file that is too short |
| D04 | PASS | `import.spec.ts`: five files imported, tagged, drafted and exported; four refused with a reason |
| D05 | PASS | `review.spec.ts` |
| D06 | Engine row | See `api/STATUS.md` |
| D07 | PASS | `play.spec.ts`: 94.4, 3 of 4, played through all four joins |
| D08 | PASS | `compare.spec.ts`: all five removals match section 3, and previewing writes nothing |
| D09 | PASS | `compare.spec.ts` |
| D10 | PASS | `locks.spec.ts` |
| D11 | PASS | `two-pages.spec.ts`. A lost reply was also tested by hand: two sends, one saved change. |
| D12 | PASS | `history.spec.ts` |
| D13 | Engine row | No live AI request was made |
| D14 | PASS | `export.spec.ts`: original, A and B downloaded |
| D15 | PASS | `withdraw.spec.ts`. Withdrawing during a render is covered by the engine's tests only. |
| D16 | PASS | `access.spec.ts`, plus a second keyboard walk, 200% zoom and a contrast check. No screen reader was used. |
| D17 | PARTIAL | Unit tests for the assignment, timeout and CSV. One session walked in a browser. The full 240 seconds were not waited out. |
| D18 | NOT RUN | No rehearsal on the presentation laptop, no unplugged run |
| X01 | NOT RUN | Needs a key, a model name and permission for three specific stills |
| X02 | NOT RUN | No real footage. All clips are illustrations. |
| X03 | NOT RUN | No participant and no result |
| X04 | NOT RUN | Nothing has been submitted. Registration is not confirmed here. |

## Also not proven

- `npm ci` from the lock, a second computer, and any browser except Chrome 159
- NVDA or Narrator. Names, focus and announcements were read from the page, not heard.
- A file from a real phone
- The demo's timing: no person has rehearsed it
