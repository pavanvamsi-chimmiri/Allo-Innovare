# Demonstration guide

Use this order when you walk an interviewer through the prototype. Have the spreadsheet open as the owner, with setup already finished and Notification Mode still on `TEST`. The walk takes the interviewer through the employee screen, one real completion, the manager view, and the eight automated checks.

A live Google Sheet is not attached to this repository. Complete [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md) first, then follow this script in that sheet.

## Before the conversation

1. Run `setupSpreadsheet` and reload the sheet so the **Allo Innovare** menu is visible.
2. Confirm Configuration shows Notification Mode `TEST`, cutoff `17:00`, alert delay `15`, acknowledgement SLA `4`, and leadership SLA `24`.
3. Confirm Manager Email and Leadership Email are still the example.com placeholders, or are inboxes you are willing to write into the log. TEST mode will not deliver either way.
4. Choose **Demonstration → Restore today's demo data** so the four tasks are due today and the logs are empty.
5. Open Employee Tasks. Set **Show employee** to `All`.

Say this at the start: the sheet is the system of record, the script is the only writer of history and of the next due date, and email is being captured in Notification Log so the demonstration cannot mail a real inbox by accident.

## 1. The operating screen

Stay on **Employee Tasks**.

Point to row 2, the employee selector, and to the sentence in row 3. Point to the pale yellow cells: Task Status, Ticket ID, and Completion Proof / Update. The navy columns are protected. Employees do not maintain a second sheet.

Point to the four dummy rows and to the legend: yellow Pending, red Overdue, green Completed, blue manager review, dark red escalation.

Open **Task Master** only long enough to show that frequency, ticket rule, and active flag live there, then come back. The employee never types on Task Master.

## 2. Daily work without a ticket

1. Select Employee A, or stay on All and use the Daily Operations Update row.
2. Leave Ticket ID empty.
3. In Completion Proof / Update, type a reference the interviewer can read, for example `WhatsApp Ops Group — posted today's operations note`.
4. Set Task Status to Completed.

The row should change under you. Cycle becomes 2. The due date moves to tomorrow at 17:00. The proof cell is cleared because this row is now the next cycle.

Open **Completion Log**. One new row has the proof, a blank ticket, Employee A, cycle 1, a `CMP-` ID, and the next due date. Say clearly that the script did not read WhatsApp. The sentence in the cell is the evidence.

If you set Completed with the proof still empty, the status should bounce back and the cell note should ask for a work summary. That is the validation. Put the summary in and set Completed again.

You can use **Demonstration → Show daily completion and next cycle** if you would rather have the menu perform this same edit.

## 3. A 7-day portal task, from one sheet

1. On Portal Task A, type a ticket such as `PORTAL-DEMO-7`.
2. Type a short proof.
3. Set Task Status to Completed.

Show the Completion Log row for cycle 1 and the employee row now on cycle 2, due 7 days later at 17:00. Open Task Master and show that you did not type the ticket there. That is the single-point completion.

If you want the menu to do it: **Demonstration → Show 7-day recurrence**.

For the date rule, say: the next due date is the completion date plus the frequency, at the task's due time. Completing on the due date gives the example in the assignment (1 December completed, next due 8 December). Completing two days late moves the next due date two days later as well. Thirty days after 31 January is 2 March, because the count is days, not "the same date next month".

## 4. The manager dashboard

Open **Manager Dashboard**.

Point to the five snapshot figures: active tasks, completed cycles, pending, overdue, and the completion percentage. The percentage is completed cycles divided by completed plus still-open cycles.

Point to the attention row: reviews waiting, unacknowledged alerts, leadership escalations, and escalation-review flags. After the two completions above, and before any alert, escalations should be zero.

Point to the employee workload table and the task detail under it. The detail lists every current cycle with overdue duration, manager acknowledgement, and escalation status. The manager does not open each employee record to see this.

Point to the two charts: the mix of pending, overdue, and completed cycles, and pending versus overdue by employee. The mode chip in row 2 should say `TEST` and that emails are recorded, not sent.

The SLA line under the attention numbers is read from Configuration, so a change there shows up on the next refresh.

## 5. Same-day manager alert

**Demonstration → Show same-day manager alert (test mode).**

The daily task's due time moves two hours into the past and the hourly pass runs. Open **Notification Log**. Read the subject `[ALERT] Pending Task – Allo Innovare` and the body: employee, task, frequency, due date, status. Open **Manager Review**. A row is Pending Review, escalation status Monitoring.

Run the demonstration a second time. The log should not grow a second manager email for that same cycle. The key is the task, the cycle, and `MANAGER_ALERT`.

If the clock is already after 17:15 and other tasks are also overdue, they receive their own first alert. Each cycle still gets only one.

## 6. Acknowledgement is not completion

On the new Manager Review row:

1. Set Manager Review Status to Acknowledged.
2. Type a comment such as `Spoke with the employee. The update is still outstanding.`

The acknowledgement time and your account fill in. Go back to Employee Tasks. Manager Review Status on that row shows Acknowledged. Task Status is still Overdue or Pending. There is no new Completion Log row.

Say this sentence: the manager has reviewed the alert, and the work is still not done.

Set another open alert to Resolved and show that the task status still does not become Completed.

## 7. Leadership escalation, and a cancellation

**Demonstration → Show leadership escalation (test mode).**

Portal Task C is moved 25 hours past due. The hourly pass writes one leadership message to Notification Log and marks the review Escalated. Read the body with the interviewer: task ID, hours overdue, manager alert date, acknowledgement status, and history.

To show the cancellation path without waiting:

1. Choose **Run all 8 assignment tests**.
2. Open Test Results.
3. Read Test 7. It records: no alert at 10 minutes past due, an alert at 20 minutes, a Monday 12:15 deadline for a Friday 17:15 alert, Escalation Review one minute after the acknowledgement deadline, TSK-002 completed before the leadership email and therefore cancelled, and TSK-003 escalated once.

That test is the timing story. The menu demonstration is the visible email.

## 8. The eight tests and the audit

**Demonstration → Run all 8 assignment tests.**

This resets the demo data. Say that before you click it. When it finishes, open **Test Results**. Eight rows should say Pass. The actual-result column is what the script observed.

Then **Automation → Run full system audit**. The result should start with `Audit OK`.

Open **Triggers** in the Apps Script editor and show one hourly trigger, one daily trigger at 06:00, and one edit trigger. Run setup a second time only if they ask about duplicates. The trigger count stays at three.

## 9. Close on configuration

Open **Configuration** and point to the values that are not buried in code: the two inboxes, the time zone, the cutoff, the alert delay, both SLAs, TEST versus LIVE, and Allow Test Reset.

Say what go-live changes: real inboxes, one LIVE test to your own inbox, then Allow Test Reset set to FALSE.

## If something does not match

| What you see | What it means |
| --- | --- |
| Status jumps back to Pending | The note on Task Status has the validation error. A ticket task needs a Ticket ID. A daily task needs a summary. |
| No menu | Reload the sheet. |
| No alert row | Notification Mode is TEST, so look in Notification Log rather than an inbox. Confirm the due time is at least 15 minutes ago and the cycle was not already alerted. |
| Alert but the task is Completed | Acknowledgement and escalation never mark the task completed. Look at Task Status, not the review status. |
| Demonstration menu does nothing useful | Allow Test Reset is FALSE, or Notification Mode is LIVE. The toast explains which one. |

## What not to claim

- Do not say a Google Sheet was provisioned by this repository. You created it with the deployment guide.
- Do not say the system reads the WhatsApp group.
- Do not say acknowledgement finishes the employee's work.
- Do not switch to LIVE mode during the interview unless you intend a real email to an address you control.
