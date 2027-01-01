# Pilot study protocol

**No sessions have been run.** No participant has been recruited and there are no results. Every record used in tests and rehearsal is synthetic. This is a proposed protocol (MISSING_CUT.md section 8, acceptance row X03).

## Before a session

- Saisagar runs the study. Venkat checks file integrity and re-computes the summary from the CSV. Project owners are not participants and do not rate pacing.
- Start the local engine and the editor, then open `/#/pilot` on the study computer. Use Chrome. The staff pages have no links from the participant's screens; type their addresses: `/?study=records#/pilot` and `/?study=pacing#/pilot`.
- Give each consenting adult the next unused number, 01 to 08. Keep any signed consent sheet or name list outside this project and separate from the records.
- Do not put participant data into an agent chat.
- Records stay in this browser profile (IndexedDB). Use the same profile and address for every session, not a private window. Clearing site data deletes them.

## Assignment

| Numbers | First task (4 min) | Second task (4 min) |
|---|---|---|
| 01, 02 | Festival · Standard | Theatre · Missing Cut |
| 03, 04 | Festival · Missing Cut | Theatre · Standard |
| 05, 06 | Theatre · Standard | Festival · Missing Cut |
| 07, 08 | Theatre · Missing Cut | Festival · Standard |

Both conditions have the same sources, labels, priorities, first draft, locks, playback, manual replacement, undo and time. Standard shows no statement of what the cut lacks, no ordering of choices by merit, no effect of a swap and no side-by-side. The screen never names the condition.

## Script

Read aloud, the same way for every participant and both tasks.

1. **Minutes 0–2.** “Please read this screen. Taking part is voluntary, and you can stop at any time.” After they agree: “These practice clips have nothing to do with the tasks. Try playing and swapping them.” Then give them their number.
2. **Minutes 2–10.** “Create a coherent twenty-second story that reflects the four priorities. You may keep the draft or change it.” Answer questions about the buttons only. Do not mention what any shot adds or removes.
   - At the first proposed swap the screen asks “Which activities, if any, would disappear?” The answer is saved before anything about the swap is shown, and cannot be changed.
   - At 4:00 the last saved cut is taken and marked as timed out.
3. **Minutes 10–12.** “Why did you keep or change the edit? What confused you?” Type at most one anonymous observation. Leave out names and anything identifying.
4. If they ask to stop, press **Withdraw and delete my session**. Record nothing about them.

## Pacing ratings (later)

Two raters who did not take part and do not know the conditions each open `/?study=pacing#/pilot`, choose Rater 1 or Rater 2, watch every coded cut and rate pacing from 1 (poor) to 5 (very good). The page shows a random code and the footage only. Each rater sees only their own column. Raters do not open the Study records page.

## Data

`/?study=records#/pilot` shows the summary, exports `pilot-results.csv` and deletes all records (after a confirmation). One row per finished task:

`session_id,event,condition,task_order,elapsed_seconds,timed_out,decision,incoming,outgoing,predicted_lost,actual_lost,prediction_correct,final_revision,priorities_kept,pace_1,pace_2,pace_mean`

- `decision`: `changed` if the final order differs from the first draft, else `kept`.
- `incoming`, `outgoing`: the first proposed swap. `NA` if none was proposed.
- `predicted_lost`, `actual_lost`: activity IDs joined by `;`, `None` for an explicit none, `NA` if unanswered.
- `prediction_correct`: `1`, `0` or `NA`. Correct means the two sets match exactly.
- `priorities_kept`: distinct priorities in the final cut, out of four, as counted by the engine.
- `pace_mean`: mean of both ratings, otherwise `NA`.
- Values that a spreadsheet would run as a formula are prefixed with `'`.
- Observations are not in the CSV. Copy them from the records page if needed.

## Analysis

Report priorities kept out of four, paired counts improved / tied / declined (Missing Cut against Standard, same person), median seconds per condition over complete pairs, and prediction accuracy with its real denominator. State missing rows, withdrawals (count them on paper, since their records are deleted), timeouts, slower results and limitations. Eight sessions cannot establish general effectiveness.

## Results

Blank until real sessions exist.

| Measure | Standard | Missing Cut | n |
|---|---|---|---|
| Priorities kept, of 4 (median) |  |  |  |
| Pairs improved / tied / declined |  |  |  |
| Median seconds |  |  |  |
| Timed out |  |  |  |
| Correct predictions |  |  |  |
| Pacing mean |  |  |  |

Missing rows: · Withdrawals: · Limitations:

## After testing

Rehearsals with made-up answers (acceptance row D17) must be deleted from the records page before the first real session.
