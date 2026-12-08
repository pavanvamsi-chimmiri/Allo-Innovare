# Test cases

The eight assignment tests live in `Testing.gs` as `test01RecurringCycle` through `test08DuplicatePrevention`. `runAllAssignmentTests` runs them in order, writes the **Test Results** sheet, and restores the previous notification mode.

Both entry points force Notification Mode to `TEST` before the first assertion. MailApp is not called. `tests/run-tests.js` loads the same `.gs` files in an in-memory Apps Script environment and fails if MailApp receives a message.

Running the tests resets Task Master, Employee Tasks, Completion Log, Manager Review, Notification Log, and System Log. It does not clear Test Results. Set **Allow Test Reset** to `FALSE` before real use so the menu cannot do this to operational history.

## How to run

Locally, from the repository root:

```bash
npm test
```

In the spreadsheet, after `setupSpreadsheet`:

**Allo Innovare → Demonstration → Run all 8 assignment tests**

Or select `runAllAssignmentTests` in the Apps Script editor and run it.

## Local results

`npm test` was run against this project on 28 November 2026. All eight tests passed. No MailApp call was recorded. A Google account was not used, and a live spreadsheet was not created or modified.

| Test | Result | What the run observed |
| --- | --- | --- |
| 1 Recurring cycle | Pass | `CMP-00001` closed cycle 1. Next due `2026-12-08 17:00`. The employee row became cycle 2. 31 Jan 2026 + 30 days landed on 2 Mar 2026. 28 Feb 2028 + 1 day landed on 29 Feb 2028. |
| 2 Single-point completion | Pass | Ticket `PORTAL-15-88` was typed only on Employee Tasks and appeared in the Completion Log. The Task Master signature did not change. The view filtered to Employee C. |
| 3 Daily task without a ticket | Pass | A completion with no summary was rejected. The WhatsApp reference was stored with a blank ticket. Next due `2026-12-02 17:00`, cycle 2, Pending. |
| 4 Same-day manager alert | Pass | Subject `[ALERT] Pending Task – Allo Innovare` for Employee A, status Overdue. Review row `ALT-00001`. Delivery mode TEST. |
| 5 Manager acknowledgement | Pass | TSK-001 acknowledged at 17:20 and still Overdue. TSK-004 set to Resolved and still Overdue. Unacknowledged alerts fell to 2. |
| 6 Leadership escalation | Pass | One TEST escalation for TSK-004. Hours Overdue 25. Review status Escalated. |
| 7 Escalation timing | Pass | Silent at 17:10. Alert at 17:20. Friday 17:15 plus 4 business hours landed on Monday 12:15. TSK-002 was cancelled. TSK-003 escalated once. The second run stayed at one. |
| 8 Duplicate prevention | Pass | One completion and one employee row. One trigger of each kind. Manager emails stayed at 3. Leadership emails stayed at 3. Audit OK. |

The paragraphs below are the checks inside each test. The Pass/Fail column on the sheet is produced by those checks, not by a hand-edited status.

## Test 1 — Recurring cycle

**Data.** Portal Task A (`TSK-002`), cycle 1, due 1 Dec 2026 17:00. Clock 1 Dec 2026 16:00. Ticket `PORTAL-1001` and a proof sentence are entered on Employee Tasks. Status is set to Completed.

**Expected.** The current cycle is closed in the Completion Log with a unique ID. The previous due date is 1 Dec 2026 17:00. The next due date is 8 Dec 2026 17:00. The same employee row becomes cycle 2, Pending, with the ticket cleared. There is still one row for the task.

The same function is checked for a late completion and for month lengths:

- Completed 3 Dec 2026 + 7 days → 10 Dec 2026 17:00
- 31 Jan 2026 + 30 days → 2 Mar 2026 17:00
- 31 Dec 2026 + 1 day → 1 Jan 2027 17:00
- 28 Feb 2028 + 1 day → 29 Feb 2028 17:00
- 28 Feb 2027 + 1 day → 1 Mar 2027 17:00

## Test 2 — Single-point completion

**Data.** Portal Task B (`TSK-003`). Ticket `PORTAL-15-88` and the proof are written with edits on Employee Tasks only.

**Expected.** The Completion Log receives that ticket and proof. The Task Master row is unchanged. The employee does not type the completion into a second sheet. The employee selector can show only Employee C.

The Completion Log row is written by the script after that one edit. That is the history, not a second place the employee has to maintain.

## Test 3 — Daily task

**Data.** Daily Operations Update (`TSK-001`) at 1 Dec 2026 16:00. The first attempt sets Completed with an empty proof. The second attempt uses:

```text
WhatsApp Ops Group — 01 Dec 2026 — posted daily operations update.
```

**Expected.** The empty attempt is rejected, the status returns to Pending, and the note tells the employee a summary is required. No completion row exists yet. The second attempt stores the text, leaves Ticket ID blank, records Employee A, and opens cycle 2 due 2 Dec 2026 17:00.

## Test 4 — Same-day manager alert

**Data.** Clock 1 Dec 2026 17:20. Cutoff 17:00. Alert delay 15 minutes. All four dummy tasks are still open. Notification Mode is TEST.

**Expected.** The daily task is Overdue. One manager notification is stored for `TSK-001` cycle 1 with:

- Subject `[ALERT] Pending Task – Allo Innovare`
- Greeting `Hello Manager,`
- Employee, task, frequency, due date, and status Overdue
- The request to review and acknowledge
- Delivery mode TEST and status SENT

A Manager Review row is opened at Pending Review. Each of the four overdue cycles gets one alert. MailApp is not called.

## Test 5 — Manager acknowledgement

**Data.** The same overdue board as Test 4. `TSK-001` is set to Acknowledged with a comment and author `manager@example.com`. `TSK-004` is set to Resolved with a different comment.

**Expected.** The review row stores the status, the timestamp 1 Dec 2026 17:20, the comment, and the author. Both employee tasks remain Overdue. The employee sheet shows the review status and comment. No completion row is created. Unacknowledged alerts drop from 4 to 2 because two reviews are still Pending Review.

## Test 6 — Leadership escalation

**Data.** Due dates are created on 1 Dec 2026 at 17:00. The clock then moves to 2 Dec 2026 18:00, which is 25 elapsed hours later. The hourly pass runs once.

**Expected.** One leadership notification for Portal Task C / Employee D / `TSK-004` with:

- Subject `[ESCALATION] Unresolved Operational Task – Allo Innovare`
- Employee, task, task ID, original due date
- Current status Overdue
- Hours Overdue 25
- Manager alert date, acknowledgement status, and previous history
- Delivery mode TEST

The review row becomes Escalated and stores the escalation time. The cycle has exactly one leadership notification.

## Test 7 — Escalation timing

**Data.** Due 1 Dec 2026 17:00. Alert delay 15 minutes. Acknowledgement SLA 4 business hours. Leadership SLA 24 elapsed hours.

**Expected, in order.**

1. At 17:10 the task is Overdue and no manager email exists.
2. At 17:20 the manager email exists.
3. Friday 17:15 plus 4 business hours is Monday at 12:15. The 1 Dec 2026 alert at 17:20 has its own deadline of 2 Dec 2026 12:20, because 1 Dec 2026 is a Tuesday and 40 minutes remain before 18:00.
4. One minute before that deadline the review stays Monitoring. One minute after, it becomes Escalation Review. The acknowledgement check does not send leadership email.
5. TSK-002 is completed at 2 Dec 2026 16:00, before the leadership email. Its review becomes Cancelled.
6. At 2 Dec 2026 18:00, TSK-002 still has no leadership email. TSK-003 has one. A second hourly run does not add another.

## Test 8 — Duplicate prevention

**Data.** TSK-002 is completed once. The same submission is attempted again, and `writeCompletionLog` is called again for cycle 1. `generateNextCycle` is called on the already advanced row. Cycle 2 is forced without a ticket. `setupSpreadsheet` runs twice. The hourly pass runs twice at 17:20 and twice at 25 hours after due.

**Expected.**

- The second submission does not create a second completion.
- The direct log write reports a duplicate.
- Cycle 1 has one log row, and the task still has one employee row on cycle 2.
- A cycle is not created without a completion, and cycle 2 cannot close without a ticket.
- Task Master still has 4 tasks and Employee Tasks still has 4 rows.
- There is one hourly trigger, one daily trigger, and one edit trigger.
- The spreadsheet time zone is Asia/Kolkata.
- The second hourly run does not increase manager emails.
- The second escalation run does not increase leadership emails.
- `runFullSystemAudit` returns a report that starts with `Audit OK`.
- MailApp was not called.

## What the local runner also checks

Before the scenarios, the runner confirms every required entry point exists and that no `.gs` file uses a top-level `const`, `let`, or `class`. Apps Script V8 would keep those names inside one file, so the project uses `var` and function declarations for anything shared across files.
