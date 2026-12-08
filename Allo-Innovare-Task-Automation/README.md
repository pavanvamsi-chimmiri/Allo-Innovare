# Allo Innovare Task Automation

Recurring task tracking for a team of about four people. Employees finish work from one sheet. The script closes the cycle, stores the history, opens the next cycle, alerts the manager on the same day, and escalates to leadership when the configured SLA passes.

This repository is the Apps Script project and its tests. It does not create a Google spreadsheet by itself. Follow [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md) to install it into a blank Google Sheet that you own.

## Business problem

Different tasks repeat on different clocks: every day, every 7 days, every 15 days, and every 30 days. Some of those tasks produce a portal ticket ID. The daily operations update does not. It is a short note, often posted in a WhatsApp group.

The team needs one place to see what is due, record the proof, keep the history, tell the manager the same day when something is still open, and tell leadership when it stays open past the SLA. The same cycle must not generate a second completion, a second alert, or a second escalation.

## Proposed solution

| Layer | What it does |
| --- | --- |
| Google Sheets | Database and the screens employees and the manager use |
| Google Apps Script | Validation, recurrence, alerts, escalation, dashboard refresh |
| MailApp | Sends email only when Notification Mode is `LIVE` |
| Time-driven triggers | Hourly monitoring and a daily 06:00 reconciliation in the spreadsheet time zone |
| Installable `onEdit` | Records a completion or a manager acknowledgement as soon as the cell changes |

Notification Mode starts as `TEST`. In that mode the email is written to **Notification Log** and MailApp is not called. Switch to `LIVE` only after the two inboxes in **Configuration** are real addresses.

## System architecture

```text
Task Master  ──sync──►  Employee Tasks  ──submit──►  Completion Log
                              │                         (append only)
                              │
                     hourly / onEdit
                              │
                              ▼
                     Manager Review  ──email──►  Manager inbox
                              │
                     24h after due, still open
                              │
                              ▼
                     Leadership inbox
                              │
                              ▼
                     Manager Dashboard
```

Employees edit three cells on **Employee Tasks**: Ticket ID, Completion Proof / Update, and Task Status. Everything else on that row is maintained by the script. The installable edit trigger runs as the account that installed it, so that account can update protected system columns after an employee edits an open cell.

## Sheet structure

| Sheet | Who uses it | Role |
| --- | --- | --- |
| Employee Tasks | Employees | The only sheet they complete work on |
| Task Master | Administrator | Task name, owner, frequency, ticket rule, active flag |
| Completion Log | System | One immutable row per closed cycle |
| Manager Dashboard | Manager | Counts, employee workload, task detail, two charts |
| Manager Review | Manager | Acknowledge an alert without closing the task |
| Configuration | Administrator | Inboxes, time zone, cutoff, SLAs, TEST/LIVE |
| Notification Log | System | One row per alert or escalation, used to block duplicates |
| System Log | Operator | Info, warnings, and the latest audit |
| Test Results | Operator | The eight assignment tests |

System columns sit to the right of the columns named in the assignment. They are protected with the rest of the system fields.

- Manager Review adds Cycle Number, Notification Key, Manager Alert Sent At, Leadership Escalated At, Acknowledged By, and Cycle State.
- Completion Log adds Recorded By, the Google account that submitted the cycle when that account is available.
- Notification Log and System Log are operational sheets. The duplicate check and the TEST-mode mailbox need them.

### Employee Tasks

Row 2 is the employee selector (`All` or one person). The filter changes the view only. Automation still reads every row.

Editable cells are pale yellow:

- Task Status: `Pending`, `Overdue`, or `Completed`
- Ticket ID
- Completion Proof / Update

`Overdue` is set by the hourly job when the clock passes the due time. An employee does not calculate it.

### Task Master dummy tasks

| Task ID | Task | Employee | Frequency | Ticket |
| --- | --- | --- | --- | --- |
| TSK-001 | Daily Operations Update | Employee A | Daily, 1 day | No |
| TSK-002 | Portal Task A | Employee B | Every 7 days | Yes |
| TSK-003 | Portal Task B | Employee C | Every 15 days | Yes |
| TSK-004 | Portal Task C | Employee D | Every 30 days | Yes |

Add another task by typing a row under the header. Leave Task ID blank and the daily job assigns the next `TSK-###`. Choose a frequency and Frequency Days fills in. Set Active Status to `Inactive` to stop alerts for that task. The next setup or daily run creates the employee row for a new active task.

## Task lifecycle

1. The active master row has one current row on Employee Tasks. The first due time is today at the task's due clock (17:00 by default), including when that time has already passed.
2. Before the due time the status is Pending. After it, the status is Overdue.
3. The employee fills the proof and, when required, the ticket, then sets Task Status to Completed.
4. The script validates the row under a script lock.
5. A new Completion Log row is appended. The ID looks like `CMP-00001`.
6. The same employee row advances to the next cycle. Ticket, proof, and review fields are cleared. The history stays in the log.
7. If a manager alert existed for the closed cycle and leadership has not been emailed, that alert is marked Cancelled.

A failed validation puts the status back to Pending or Overdue and writes the reason in the cell note. A missing ticket or a missing daily summary is not stored as a completion.

## Recurrence logic

The anchor is the completion calendar date in the configured time zone, plus the frequency in days, at the task's due clock. The setting is `Recurrence Anchor = COMPLETION_DATE`.

Daily tasks take their clock from **Daily Task Cutoff Time**. Other tasks take it from **Due Time** on the master row.

| Example | Result |
| --- | --- |
| 7-day task due 1 Dec, completed 1 Dec | Next due 8 Dec at the due clock |
| Same task completed late on 3 Dec at 11:00 | Next due 10 Dec at the due clock |
| 30-day task completed 31 Jan 2026 | Next due 2 Mar 2026 |
| Daily task completed 31 Dec | Next due 1 Jan |
| Daily task completed 28 Feb 2028 | Next due 29 Feb 2028 |
| Daily task completed 28 Feb 2027 | Next due 1 Mar 2027 |

Day counts use the calendar in the time zone, not a fixed number of milliseconds, so a 30-day span that crosses a month boundary lands on the real date. "Every 30 days" is 30 days, not "the same day next month".

The **Next Due Date** column, while a cycle is still open, shows the date that would apply if the task were completed on its due date. The value written into the log and into the next cycle uses the actual completion time. Those two dates match when the work is finished on the due date. They differ when the work is finished on a later day.

The next cycle is created only after the completion row is written. Running the advance again for a cycle that was already logged does not create a second open row.

## Daily tasks and WhatsApp

The daily update has no portal ticket. The employee opens Employee Tasks, finds Daily Operations Update, and types a work summary in Completion Proof / Update. A practical reference is:

```text
WhatsApp Ops Group — 28 Nov 2026 — posted the daily operations update.
```

They set Task Status to Completed. The script stores that text, the employee, the cycle, and the timestamp. Ticket ID stays blank. The next row is due the following day at the cutoff.

This does not read WhatsApp. There is no WhatsApp API, no message import, and no claim that a group post is detected automatically. The cell is the record of what was posted.

## Manager alert

Default timing, all of it editable in Configuration:

- Daily cutoff 17:00
- Manager alert 15 minutes after the due time
- The same delay applies to 7-day, 15-day, and 30-day tasks, measured from their own due time

The hourly job sends at most one manager email per task cycle. The subject is:

```text
[ALERT] Pending Task – Allo Innovare
```

The body names the employee, task, frequency, due date, and Pending or Overdue status, and asks the manager to review the issue. A Manager Review row is opened at the same time with status Pending Review.

If the manager address is blank or still ends in `@example.com`, LIVE mode does not send. It records `SKIPPED_PLACEHOLDER` once for that cycle and writes a warning. TEST mode records the full message as `SENT` in the log and does not send.

## Manager acknowledgement

On Manager Review the manager sets a status and may type a comment:

- Pending Review
- Acknowledged
- Action Required
- Resolved

The script stamps Manager Acknowledgement Date and Acknowledged By the first time the status leaves Pending Review. The same status and comment are copied onto the current employee row so the dashboard can show them.

None of these statuses completes the task. The employee row stays Pending or Overdue until the employee submits the cycle. Resolved means the manager closed the review, not that the work was done.

## Leadership escalation

Two different clocks:

1. **Acknowledgement SLA**, default 4 business hours after the manager alert. Business hours are 09:00–18:00, excluding Saturday and Sunday. When this passes and the review is still Pending Review, the escalation status becomes **Escalation Review**. That is a flag. It does not send an email.
2. **Leadership SLA**, default 24 elapsed hours after the due time. If the cycle is still open, one leadership email is sent and the status becomes **Escalated**. The timestamp is stored.

An alert at 17:20 has 40 minutes left before 18:00, so the remaining 3 hours 20 minutes start at 09:00 the next business day. The deadline is 12:20. An alert at 17:15 on a Friday is due Monday at 12:15.

The leadership subject is:

```text
[ESCALATION] Unresolved Operational Task – Allo Innovare
```

The body includes employee, task, task ID, original due date, current status, hours overdue, manager alert date, acknowledgement status, and earlier notification history for that task. "None" is used when there is no earlier history.

If the employee completes the cycle before the leadership email is sent, the review is marked Cancelled and the email is not sent. An email that was already sent is left in the log.

## Duplicate prevention

| Risk | Control |
| --- | --- |
| Two open cycles for one task | One employee row per task. Advance updates that row. Sync will not append a second row. |
| Two completions for one cycle | Completion Log key is Task ID + cycle. The write is inside a script lock. |
| Two manager emails | Notification key `TSK-002\|1\|MANAGER_ALERT` |
| Two leadership emails | Notification key `TSK-002\|1\|LEADERSHIP_ESCALATION` |
| Two sets of triggers | `setupTriggers` deletes these three handlers, then creates them again |
| Two task IDs | Editing a duplicate Task ID clears the new cell. The audit reports any duplicate that is already stored. |
| Re-running the hourly job | Sent and skipped keys are left in place, so a later run does not send again |

`LockService.getScriptLock()` wraps completion and the alert passes. The lock wrapper is re-entrant inside one execution so the hourly job can call the same functions without deadlocking. Separate executions wait for the lock.

## Installation

The short version:

1. Create a blank Google Sheet.
2. Extensions → Apps Script.
3. Add each `.gs` file and `appsscript.json` from this folder.
4. Run `setupSpreadsheet`.
5. Approve the permissions.
6. Reload the sheet and use the **Allo Innovare** menu.

The exact clicks, the consent screen, sharing, and the optional `clasp` flow are in [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md). A click-by-click interviewer script is in [DEMONSTRATION_GUIDE.md](DEMONSTRATION_GUIDE.md).

## Configuration

Edit column B on the Configuration sheet. Do not rename column A.

| Setting | Default | Meaning |
| --- | --- | --- |
| Manager Email | `manager@example.com` | Replace before LIVE |
| Leadership Email | `leadership@example.com` | Replace before LIVE |
| Organization Name | Allo Innovare | Dashboard title and email signature |
| Time Zone | Asia/Kolkata | IANA zone. Set it before real due dates exist. |
| Daily Task Cutoff Time | 17:00 | Due clock for daily tasks |
| Manager Alert Delay | 15 | Minutes after due time |
| Manager Acknowledgement SLA | 4 | Business hours |
| Leadership Escalation SLA | 24 | Elapsed hours after due time |
| Notification Mode | TEST | `TEST` or `LIVE` |
| Notifications Enabled | TRUE | FALSE pauses email only |
| Business Hours Start / End | 09:00 / 18:00 | Acknowledgement window. 18:00 is not a business minute. |
| Weekend Days | Saturday,Sunday | Skipped by the acknowledgement SLA |
| Recurrence Anchor | COMPLETION_DATE | The only anchor implemented |
| Allow Test Reset | TRUE | FALSE blocks tests and demos so live history cannot be wiped from the menu |
| Test Now | blank | ISO time used by tests and demos. Leave blank in operation. |

No employee, manager, or leadership address is hardcoded in the script. The two example.com values are placeholders in the sheet.

Changing the spreadsheet time zone after due dates exist can shift how those dates display. Setup sets the zone only while Employee Tasks has no data rows, and afterwards it leaves the zone alone and writes a warning if the configuration disagrees.

## Testing

Local execution uses the real `.gs` files and an in-memory Apps Script stand-in:

```bash
npm test
```

Inside the spreadsheet, **Allo Innovare → Demonstration → Run all 8 assignment tests** does the same checks against the live sheet. It forces TEST mode for the run, resets the demo tasks, and writes **Test Results**. It does not send email. Set Allow Test Reset to FALSE before real operations so that menu item cannot clear history.

The eight scenarios and the local results are in [TEST_CASES.md](TEST_CASES.md).

## Menu

**Allo Innovare**

- Submit completions. Backup for rows already marked Completed, if the edit trigger has not run.
- Refresh my task list. Reapplies the employee filter.
- Refresh manager dashboard.
- Record manager acknowledgements.
- Demonstration. Restore today's data, complete a daily or 7-day task, fire a TEST alert, fire a TEST escalation, or run all eight tests.
- Automation. Hourly pass, daily reconciliation, audit, or reinstall triggers.
- Run full spreadsheet setup.

Employees do not need the menu for the normal path. They set Task Status to Completed. The edit trigger, installed by the owner, records the cycle. The hourly job is the backup for a row left in Completed.

## Security and reliability

- Ticket and proof text that starts with `=`, `+`, or `@` is stored as text so it is not evaluated as a formula.
- Ticket length is capped at 100 characters and the update at 1,000.
- System columns and the completion history are protected. The owner who installs the triggers remains an editor of those ranges. If protection cannot be applied strictly, the range falls back to a warning.
- Missing or placeholder inboxes are not mailed in LIVE mode.
- Errors are written to System Log with a stack trace.
- Dates are calculated in the configured IANA time zone.

Share the file with employees as Editors so they can type in the yellow cells. The protected columns reject their edits. The manager uses Manager Review and the dashboard. Leadership only needs a view of the dashboard unless they also acknowledge alerts.

Install the triggers while logged in as the spreadsheet owner. The hourly and edit triggers run as that user, which is what allows them to write protected cells after an employee edits a yellow cell.

## Limitations and assumptions

- A live Google Sheet is not included. Deployment is a manual or `clasp` step in an account you control.
- The team is identified by name (Employee A–D), not by a directory. Completed By stores the signed-in Google account when Google returns it, and otherwise the assignee name.
- WhatsApp is a typed reference, not an integration.
- "Every 30 days" is 30 calendar days.
- The first due date of a new task is today at the due clock, even if that time has passed. Edit the due date if the first cycle should start later.
- Acknowledgement hours skip the configured weekend and the hours outside 09:00–18:00. Leadership hours are elapsed hours and do not skip the weekend.
- TEST mode is the default so a first installation cannot email example.com.
- The dashboard refreshes when a cycle is submitted and on the hourly and daily jobs. It is not a set of live spreadsheet formulas.
- MailApp sends as the account that installed the triggers. The message name is the organization name plus "Task Automation".
- This project uses the standard MailApp send scope rather than a restricted Gmail API scope. The assignment allows either MailApp or GmailApp.

## Project files

```text
Allo-Innovare-Task-Automation/
├── Code.gs                 Menu
├── Config.gs               Constants, dates, configuration, locks, logs
├── Setup.gs                Sheets, dummy data, validation, formatting, protection
├── TaskEngine.gs           Master sync, recurrence, employee view
├── Completion.gs           Validation, completion log, edit handling
├── Notifications.gs        Manager alerts and the notification log
├── Escalation.gs           Acknowledgement and leadership escalation
├── Dashboard.gs            Manager dashboard and charts
├── Triggers.gs             Schedules, hourly pass, daily pass, audit
├── Testing.gs              Eight tests and the demonstration actions
├── appsscript.json
├── README.md
├── TEST_CASES.md
├── DEPLOYMENT_GUIDE.md
└── DEMONSTRATION_GUIDE.md
```

The local runner lives in `tests/` at the repository root and is not part of the Apps Script upload.
