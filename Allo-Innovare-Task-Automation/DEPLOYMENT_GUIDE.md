# Deployment guide

The issued original of this guide is [Allo-Innovare-Deployment-Guide.pdf](docs/Allo-Innovare-Deployment-Guide.pdf) (document AI-TA-DG-001, revision 1.0). The same pages are in [Allo-Innovare-Deployment-Guide.html](docs/Allo-Innovare-Deployment-Guide.html). Open the HTML in a browser and use Print if you need another PDF copy.

This project does not create a Google spreadsheet on its own. The steps below install it into a blank spreadsheet in a Google account you control. Nothing in this repository has been authorized against a live sheet.

Plan on doing the first run as the spreadsheet owner. Triggers run as the person who installs them, and that person must be able to edit protected columns.

## 1. Create a blank Google Spreadsheet

1. Open [Google Sheets](https://sheets.google.com) while signed in as the owner account.
2. Create a blank spreadsheet.
3. Name it `Allo Innovare – Task Automation`.

Leave the default sheet empty. `setupSpreadsheet` removes an unused `Sheet1` after it has created the working sheets.

## 2. Open the Apps Script editor

In the spreadsheet: **Extensions → Apps Script**.

The project must stay bound to this spreadsheet. Do not create a standalone script. A standalone script has no active spreadsheet, and `setupSpreadsheet` will stop with that error.

## 3. Add the source files

In the Apps Script editor, remove the sample contents of the default `Code.gs` file.

For each file below, create a script file with the same name (without `.gs`) and paste the full contents. `appsscript.json` is the manifest: open the gear icon, show the manifest, and replace the generated file.

Paste these files from `Allo-Innovare-Task-Automation/`:

1. `Code.gs`
2. `Config.gs`
3. `Setup.gs`
4. `TaskEngine.gs`
5. `Completion.gs`
6. `Notifications.gs`
7. `Escalation.gs`
8. `Dashboard.gs`
9. `Triggers.gs`
10. `Testing.gs`
11. `appsscript.json`

Do not upload `tests/`, the README files, or `.clasp.json.example`. Those are for local checks and for the optional command-line install.

Save the project.

## 4. Configure the organization email addresses

You can do this after setup, and you should do it before switching to LIVE.

On the **Configuration** sheet, column B:

- **Manager Email** — the manager inbox
- **Leadership Email** — the leadership inbox

The installed values are `manager@example.com` and `leadership@example.com`. They are placeholders. No real address is written in the script. LIVE mode refuses to send to a blank address or an `@example.com` address and records `SKIPPED_PLACEHOLDER` instead.

Leave **Notification Mode** as `TEST` until you have sent yourself a test message on purpose.

## 5. Configure the time zone

The manifest and the default configuration use `Asia/Kolkata`, which is the same zone as Asia/Calcutta (IST, UTC+5:30).

If the team works in another zone, set **Time Zone** on the Configuration sheet to an IANA name such as `Asia/Kolkata` before you run setup, or run setup and then set the spreadsheet time zone in **File → Settings** while the task rows are still disposable.

Setup applies the configured zone only when Employee Tasks has no task rows yet. It will not silently rewrite the zone after due dates exist, because Google Sheets would display the existing instants differently. The System Log records a warning if the two zones disagree.

The daily trigger runs at 06:00 in the spreadsheet time zone.

## 6. Run setupSpreadsheet()

In the Apps Script editor:

1. Choose the function `setupSpreadsheet`.
2. Click **Run**.

The first run opens the authorization dialog. Continue to step 7. After you approve, the run creates the sheets, headers, dropdowns, colours, protections, dummy tasks, dashboard, charts, and triggers.

If trigger creation is refused because authorization is still incomplete, the sheets are still built. The function's return text says to run `setupTriggers` after approval. Do that once from the same function dropdown.

Running `setupSpreadsheet` again repairs headers, missing dummy tasks, validation, formatting, protections, and triggers. It does not duplicate the four dummy tasks or the three triggers, and it does not delete completion history.

## 7. Authorize Google permissions

The consent screen comes from `appsscript.json`. Approve these:

| Permission | Why |
| --- | --- |
| See and edit the spreadsheets this script is installed on | Read and write the bound spreadsheet only |
| Send email as you | MailApp, used only when Notification Mode is LIVE |
| Allow the script to manage triggers | Hourly job, daily job, and the edit handler |
| Display menus and prompts | The Allo Innovare menu |
| See your email address | Store who completed a cycle or acknowledged an alert |

Google may show the app as unverified because it is a private script. The owner account can continue with Advanced → Go to the project, then allow. That is a Google account warning, not a sign that the script failed.

## 8. Generate the required sheets

`setupSpreadsheet` creates, in order:

1. Employee Tasks
2. Task Master
3. Completion Log
4. Manager Dashboard
5. Manager Review
6. Configuration
7. Notification Log
8. System Log
9. Test Results

Reload the spreadsheet if the tabs do not appear immediately. The first sheet should be Employee Tasks.

## 9. Insert dummy tasks

Setup inserts the four assignment tasks if their IDs are not already present:

| ID | Task | Employee | Frequency | Ticket |
| --- | --- | --- | --- | --- |
| TSK-001 | Daily Operations Update | Employee A | Daily | No |
| TSK-002 | Portal Task A | Employee B | Every 7 days | Yes |
| TSK-003 | Portal Task B | Employee C | Every 15 days | Yes |
| TSK-004 | Portal Task C | Employee D | Every 30 days | Yes |

Each current cycle is due today at 17:00 in the configured zone. Add further tasks on Task Master. Leave Task ID blank to let the daily job assign the next ID.

## 10. Install automation triggers

Setup installs these handlers. Running it again deletes those three handlers first, then creates one of each.

| Handler | Schedule |
| --- | --- |
| `runHourlyAutomation` | Every hour |
| `runDailyAutomation` | Every day at 06:00 in the spreadsheet time zone |
| `handleEdit` | On edit, for this spreadsheet |

Confirm them in the Apps Script editor under **Triggers** (the clock icon). You should see three, not six, after a second setup.

The hourly pass processes any row left in Completed, repairs a cycle that was logged but not advanced, marks overdue tasks, sends due manager alerts, flags acknowledgement SLA breaches, sends due leadership escalations, and refreshes the dashboard.

The daily pass also syncs new master rows and runs the audit.

## 11. Test manager email notifications

Keep Notification Mode on `TEST` for this check.

1. Reload the sheet so the **Allo Innovare** menu appears.
2. Choose **Demonstration → Show same-day manager alert (test mode)**.

That action moves the daily task's due time two hours into the past, clears any earlier alert for the current cycle, and runs the hourly pass. Open **Notification Log**. You should see one new `MANAGER_ALERT` row for that cycle, with the subject `[ALERT] Pending Task – Allo Innovare`. Open **Manager Review** and confirm a Pending Review row. Your real inbox should be empty, because TEST mode does not send.

To send one real message later:

1. Put your own address in Manager Email.
2. Set Notification Mode to `LIVE`.
3. Run the same demonstration only if you intend to receive the message. The demonstration refuses to run unless the mode is TEST, so for a live send use **Automation → Run hourly automation now** after you have backdated a due time yourself, or temporarily set Notification Mode, run the hourly function from the editor, and set the mode back.

Set the mode back to `TEST` when you are finished experimenting.

## 12. Test leadership escalation

With Notification Mode still `TEST`:

**Demonstration → Show leadership escalation (test mode)**

The 30-day task's due time is moved 25 hours into the past and the hourly pass runs. Notification Log should contain one `LEADERSHIP_ESCALATION` row for that cycle. The review status becomes Escalated. No live email is sent.

The full timing story, including a completion that cancels escalation, is Test 7 in [TEST_CASES.md](TEST_CASES.md). Run all eight tests from the Demonstration menu before you treat the sheet as live. That run resets the demo rows.

## 13. Share the spreadsheet

Share from the spreadsheet's Share button.

| Person | Access | How they work |
| --- | --- | --- |
| Owner (the account that ran setup) | Owner | Installs triggers, edits configuration, can edit protected cells |
| Employees | Editor | Use Employee Tasks only. Yellow cells accept typing. Protected columns do not. |
| Manager | Editor | Uses Manager Dashboard and Manager Review |
| Leadership | Viewer, unless they also review alerts | Reads the dashboard |

Tell employees: select your name in row 2, fill Ticket ID only when the task requires one, type the update or WhatsApp reference, and set Task Status to Completed. They do not edit Task Master, Completion Log, or Configuration.

The manager sets the review status and comment on Manager Review. That does not complete the employee's task.

## 14. Access and go-live checklist

Before real operation:

1. Replace both placeholder email addresses.
2. Confirm the time zone.
3. Confirm the cutoff, the 15-minute alert delay, the 4 business-hour acknowledgement SLA, and the 24-hour leadership SLA. Change the numbers in Configuration if the team wants different ones. No script edit is required.
4. Run the eight tests while mode is TEST, and read Test Results.
5. Send one LIVE manager alert to an address you control, then consider the copy.
6. Set Notification Mode to `LIVE`.
7. Set Allow Test Reset to `FALSE` so the demonstration menu cannot wipe history.
8. Leave Notifications Enabled as `TRUE`.
9. Confirm the Triggers page still shows three handlers owned by the spreadsheet owner.

`runFullSystemAudit`, from **Automation → Run full system audit**, should start with `Audit OK` once triggers, formatting, charts, and configuration are in place. In LIVE mode the audit also reports placeholder inboxes as issues.

## Optional clasp workflow

[`clasp`](https://github.com/google/clasp) can push these files if you prefer the command line. This repository does not contain a logged-in clasp session.

```bash
npm install -g @google/clasp
clasp login
```

Create the bound script once in the browser (steps 1–2). Copy the Script ID from **Project Settings**.

```bash
cd Allo-Innovare-Task-Automation
cp .clasp.json.example .clasp.json
```

Edit `.clasp.json` and replace `PASTE_YOUR_SCRIPT_ID`. `.clasp.json` is local and should not be committed with a real ID.

```bash
clasp push
```

Then, in the browser, run `setupSpreadsheet` once so the authorization dialog and the sheet build happen in the owner's account. `clasp push` updates code. It does not grant consent and it does not run setup for you.

Pull later with `clasp pull` only if you have edited in the browser and want those edits locally. Prefer editing in this folder and pushing, so the local tests stay the source of the code.

## What to do if setup fails

| Symptom | What to do |
| --- | --- |
| "No active spreadsheet" | Open the script from Extensions → Apps Script on the sheet, not as a standalone project. |
| Authorization error on the first run | Run `setupSpreadsheet` again after allowing the permissions. Then run `setupTriggers` if the return text says triggers were not installed. |
| Menu is missing | Reload the spreadsheet. `onOpen` builds the menu. |
| Employees cannot edit Ticket ID | They need Editor access. Ticket ID, the proof column, and Task Status are the unprotected input cells. |
| System columns do not update | The triggers must be owned by an account that can edit the protections. Reinstall them as the owner with **Install or repair triggers**. |
| Emails are missing | Read Notification Log and System Log. TEST mode stores mail in the log. LIVE mode skips placeholder addresses. |
| Duplicate triggers | Run `setupTriggers` once. It deletes the project's three handlers and creates them again. |

## Local check before you deploy

From the repository root:

```bash
npm test
```

That runs all eight assignment tests without Google. It is the check to use after any script change, before `clasp push` or a paste into the editor.
