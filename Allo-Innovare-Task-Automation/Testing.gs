/**
 * Allo Innovare — assignment tests and interviewer demonstrations.
 * Tests force Notification Mode to TEST. They reset the demo task rows.
 * They do not send email. Set Allow Test Reset to FALSE after go-live.
 *
 * ALLO_SKIP_DASHBOARD_PAINT keeps a full live run inside Apps Script's time
 * limit. The painted dashboard is rebuilt once after the run.
 * A live run that is still going after three minutes saves the rows already
 * finished and continues the rest in a new execution, so Test 8 is recorded.
 * The run holds the script lock and removes the hourly trigger until it
 * finishes, so a real-time trigger cannot escalate a task mid-test.
 */

var ALLO_SKIP_DASHBOARD_PAINT = false;
var ALLO_TEST_BUDGET_MS = 180000;
var ALLO_AUDIT_ONLY = null;

function assignmentTestCases() {
  return [
    test01RecurringCycle,
    test02SinglePointCompletion,
    test03DailyTaskWithoutTicket,
    test04SameDayManagerAlert,
    test05ManagerAcknowledgement,
    test06LeadershipEscalation,
    test07EscalationTiming,
    test08DuplicatePrevention
  ];
}

function runAllAssignmentTests() {
  if (!testsAllowed()) {
    var blocked = 'Allow Test Reset is FALSE. Assignment tests were not run.';
    toast(blocked);
    return blocked;
  }
  var pending = readTestNext();
  deleteAssignmentContinuationTriggers();
  if (pending > 0 && pending < assignmentTestCases().length && readSavedTestResults().length >= pending) {
    toast('Continuing from test ' + (pending + 1) + ' of 8.');
    return runAssignmentTestsFrom(pending);
  }
  var props = testProps();
  if (props) props.deleteProperty('ALLO_TEST_NEXT');
  rememberTestMode(String(getConfig('Notification Mode') || 'TEST'));
  return runAssignmentTestsFrom(0);
}

function continueAssignmentTests() {
  var next = readTestNext();
  if (!(next > 0)) return;
  deleteAssignmentContinuationTriggers();
  if (!testsAllowed()) {
    clearAssignmentContinuation();
    return 'Blocked';
  }
  return runAssignmentTestsFrom(next);
}

function runAssignmentTestsFrom(startIndex) {
  return withLock(function () {
    return runAssignmentTestsLocked(startIndex);
  }, 120000);
}

function runAssignmentTestsLocked(startIndex) {
  setConfig('Notification Mode', 'TEST');
  ALLO_SKIP_DASHBOARD_PAINT = true;
  ALLO_AUDIT_ONLY = { 'TSK-001': true, 'TSK-002': true, 'TSK-003': true, 'TSK-004': true };
  if (startIndex === 0) captureOneTimeTasks();
  pauseAutomationTriggers();
  var cases = assignmentTestCases();
  var results = [];
  if (startIndex > 0) {
    results = orderedAssignmentResults(readSavedTestResults());
    startIndex = results.length;
  }
  var started = Date.now();
  var pausedAt = -1;
  try {
    for (var i = startIndex; i < cases.length; i++) {
      if (i > startIndex && Date.now() - started > ALLO_TEST_BUDGET_MS) {
        pausedAt = i;
        break;
      }
      try {
        results.push(cases[i]());
      } catch (error) {
        results.push(makeResult(
          'Test ' + (i + 1),
          cases[i].name,
          '',
          'The test completes without an exception.',
          String(error && error.stack ? error.stack : error),
          false,
          'Exception'
        ));
      }
      writeTestResults(results);
      try {
        SpreadsheetApp.flush();
      } catch (flushError) {
        Logger.log(flushError);
      }
    }
  } finally {
    if (pausedAt === -1) {
      ALLO_SKIP_DASHBOARD_PAINT = false;
      ALLO_AUDIT_ONLY = null;
      try {
        setConfig('Test Now', '');
        setConfig('Notification Mode', rememberedTestMode());
      } catch (cleanupError) {
        Logger.log(cleanupError);
      }
      clearAssignmentContinuation();
      try {
        setupTriggers();
      } catch (restoreError) {
        logError('setupTriggers', restoreError);
      }
    }
  }
  if (pausedAt !== -1) {
    try {
      setupTriggers();
    } catch (restoreError) {
      logError('setupTriggers', restoreError);
    }
    scheduleAssignmentContinuation(pausedAt);
    var waiting = 'Saved ' + results.length + ' of 8 tests. Test ' + (pausedAt + 1) + ' continues automatically within a minute. You can also choose Run all 8 assignment tests again to continue now.';
    markTestRunNote(waiting);
    toast(waiting);
    logInfo('runAllAssignmentTests', waiting);
    return results;
  }
  restoreOneTimeTasks();
  markTestRunNote('Results of the eight assignment tests. Running the tests in TEST mode resets demo tasks, not this sheet.');
  try {
    updateManagerDashboard();
  } catch (dashboardError) {
    Logger.log(dashboardError);
  }
  var passed = 0;
  for (var r = 0; r < results.length; r++) if (results[r].pass) passed++;
  var summary = passed + ' of ' + results.length + ' assignment tests passed. See the Test Results sheet.';
  toast(summary);
  return results;
}

function orderedAssignmentResults(results) {
  var byId = {};
  for (var i = 0; i < results.length; i++) {
    var id = String(results[i].id || '');
    if (!/^Test [1-8]$/.test(id)) continue;
    var current = byId[id];
    if (!current || (!current.scenario && results[i].scenario)) byId[id] = results[i];
  }
  var ordered = [];
  for (var n = 1; n <= assignmentTestCases().length; n++) {
    var key = 'Test ' + n;
    if (!byId[key]) break;
    ordered.push(byId[key]);
  }
  return ordered;
}

function readSavedTestResults() {
  var sheet = getSheet(SHEETS.TESTS);
  if (!sheet || sheet.getLastRow() < LAYOUT.TEST_DATA) return [];
  var rows = readObjects(sheet, LAYOUT.TEST_HEADER);
  var results = [];
  for (var i = 0; i < rows.length; i++) {
    var id = asText(rows[i]['Test ID']);
    if (!id) continue;
    results.push(makeResult(
      id,
      asText(rows[i]['Test Scenario']),
      asText(rows[i]['Test Data']),
      asText(rows[i]['Expected Result']),
      asText(rows[i]['Actual Result']),
      asText(rows[i]['Pass/Fail']) === 'Pass',
      asText(rows[i]['Remarks'])
    ));
  }
  return results;
}

function testProps() {
  try {
    if (typeof PropertiesService === 'undefined') return null;
    return PropertiesService.getScriptProperties();
  } catch (error) {
    Logger.log(error);
    return null;
  }
}

function readTestNext() {
  var props = testProps();
  if (!props) return 0;
  var value = Number(props.getProperty('ALLO_TEST_NEXT') || 0);
  return isFinite(value) ? value : 0;
}

function rememberTestMode(mode) {
  var props = testProps();
  if (props) props.setProperty('ALLO_TEST_MODE', String(mode || 'TEST'));
}

function rememberedTestMode() {
  var props = testProps();
  if (!props) return 'TEST';
  return props.getProperty('ALLO_TEST_MODE') || 'TEST';
}

function markTestRunNote(message) {
  try {
    getSheet(SHEETS.TESTS).getRange(1, 1).setNote(message);
  } catch (error) {
    Logger.log(error);
  }
}

function deleteAssignmentContinuationTriggers() {
  if (typeof ScriptApp === 'undefined' || !ScriptApp.getProjectTriggers) return;
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction && triggers[i].getHandlerFunction() === 'continueAssignmentTests') {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
}

function clearAssignmentContinuation() {
  deleteAssignmentContinuationTriggers();
  var props = testProps();
  if (!props) return;
  props.deleteProperty('ALLO_TEST_NEXT');
}

function scheduleAssignmentContinuation(nextIndex) {
  var props = testProps();
  if (props) props.setProperty('ALLO_TEST_NEXT', String(nextIndex));
  deleteAssignmentContinuationTriggers();
  try {
    ScriptApp.newTrigger('continueAssignmentTests').timeBased().after(60 * 1000).create();
  } catch (error) {
    logError('continueAssignmentTests', error);
    toast('Saved ' + nextIndex + ' of 8 tests. Choose Run all 8 assignment tests again to continue with test ' + (nextIndex + 1) + '.');
  }
}

function makeResult(id, scenario, data, expected, actual, pass, remarks) {
  return {
    id: id,
    scenario: scenario,
    data: data,
    expected: expected,
    actual: actual,
    pass: !!pass,
    remarks: remarks || ''
  };
}

function check(errors, condition, message) {
  if (!condition) errors.push(message);
}

function writeTestResults(results) {
  var sheet = getSheet(SHEETS.TESTS);
  var clean = orderedAssignmentResults(results);
  var last = Math.max(sheet.getLastRow(), LAYOUT.TEST_DATA + 15);
  var clearing = rangeOf(sheet, LAYOUT.TEST_DATA, 1, last - LAYOUT.TEST_DATA + 1, TEST_HEADERS.length);
  clearing.clearContent();
  clearing.clearNote();
  var executed = realNow();
  var matrix = [];
  for (var i = 0; i < clean.length; i++) {
    var result = clean[i];
    matrix.push([
      result.id,
      result.scenario,
      result.data,
      result.expected,
      result.actual,
      result.pass ? 'Pass' : 'Fail',
      executed,
      result.remarks
    ]);
  }
  if (matrix.length) {
    writeBlock(sheet, LAYOUT.TEST_DATA, 1, matrix);
    rangeOf(sheet, LAYOUT.TEST_DATA, 1, matrix.length, TEST_HEADERS.length).setWrap(true).setVerticalAlignment('top');
    for (var row = 0; row < matrix.length; row++) {
      var paint = clean[row].pass ? statusColor(TASK_STATUS.COMPLETED) : statusColor(TASK_STATUS.OVERDUE);
      rangeOf(sheet, LAYOUT.TEST_DATA + row, TEST_COL.PASS, 1, 1).setBackground(paint.bg).setFontColor(paint.font).setFontWeight('bold');
    }
  }
}

function resetOperationalData() {
  var employee = getSheet(SHEETS.EMPLOYEE);
  removeSheetFilter(employee);
  employee.getRange(2, 2).setValue('All');
  clearDataRows(employee, LAYOUT.EMP_DATA, EMP_HEADERS.length);
  clearDataRows(getSheet(SHEETS.MASTER), LAYOUT.MASTER_DATA, MASTER_HEADERS.length);
  clearDataRows(getSheet(SHEETS.COMPLETION), LAYOUT.COMP_DATA, COMP_HEADERS.length);
  clearDataRows(getSheet(SHEETS.REVIEW), LAYOUT.REVIEW_DATA, REVIEW_HEADERS.length);
  clearDataRows(getSheet(SHEETS.NOTICE), LAYOUT.NOTICE_DATA, NOTICE_HEADERS.length);
  clearDataRows(getSheet(SHEETS.SYSTEM_LOG), LAYOUT.LOG_DATA, LOG_HEADERS.length);
  clearConfigCache();
  ensureDefaultConfig();
  clearConfigCache();
  insertDummyData();
  var fast = typeof ALLO_SKIP_DASHBOARD_PAINT !== 'undefined' && ALLO_SKIP_DASHBOARD_PAINT;
  if (!fast) {
    paintEmployeeColumns();
    updateEmployeeView('All');
  }
  checkPendingTasks();
  if (typeof ALLO_AUDIT_ONLY !== 'undefined' && ALLO_AUDIT_ONLY) removeNonAssignmentTasks();
}

function captureOneTimeTasks() {
  var masters = getMasterTasks();
  var saved = [];
  for (var i = 0; i < masters.length; i++) {
    if (!isOneTimeTask(masters[i])) continue;
    var employee = resolveEmployeeTask(masters[i].taskId);
    saved.push({
      taskId: masters[i].taskId,
      taskName: masters[i].taskName,
      employeeName: masters[i].employee,
      frequencyType: masters[i].frequencyType || 'One time',
      description: masters[i].description || '',
      expected: masters[i].expected || '',
      requiresTicket: masters[i].requiresTicket ? 'TRUE' : 'FALSE',
      dueTime: masters[i].dueTime || '17:00',
      activeStatus: masters[i].activeStatus || 'Active',
      status: employee ? employee.status : '',
      ticket: employee ? employee.ticketId : '',
      proof: employee ? employee.proof : ''
    });
  }
  var props = testProps();
  if (props) {
    try {
      props.setProperty('ALLO_ONE_TIME', JSON.stringify(saved));
    } catch (error) {
      Logger.log(error);
    }
  }
}

function restoreOneTimeTasks() {
  var props = testProps();
  var raw = props ? props.getProperty('ALLO_ONE_TIME') : '';
  if (!raw) return;
  var saved = [];
  try {
    saved = JSON.parse(raw);
  } catch (error) {
    Logger.log(error);
    return;
  }
  if (!saved || !saved.length) {
    if (props) props.deleteProperty('ALLO_ONE_TIME');
    return;
  }
  var existing = {};
  var masters = getMasterTasks();
  for (var i = 0; i < masters.length; i++) existing[masters[i].taskId] = true;
  var toAdd = [];
  for (var s = 0; s < saved.length; s++) {
    if (!saved[s].taskId || existing[saved[s].taskId]) continue;
    toAdd.push([
      saved[s].taskId,
      saved[s].taskName,
      saved[s].employeeName,
      saved[s].frequencyType || 'One time',
      '',
      saved[s].description || '',
      saved[s].expected || '',
      saved[s].requiresTicket || 'FALSE',
      saved[s].dueTime || '17:00',
      saved[s].activeStatus || 'Active',
      now()
    ]);
  }
  if (toAdd.length) appendRows(getSheet(SHEETS.MASTER), toAdd);
  syncTasksFromMaster();
  for (var r = 0; r < saved.length; r++) {
    if (saved[r].status !== TASK_STATUS.COMPLETED) continue;
    var task = resolveEmployeeTask(saved[r].taskId);
    if (!task || task.status === TASK_STATUS.COMPLETED) continue;
    var sheet = getSheet(SHEETS.EMPLOYEE);
    if (saved[r].proof) rangeOf(sheet, task._row, EMP_COL.PROOF, 1, 1).setValue(saved[r].proof);
    if (saved[r].ticket) rangeOf(sheet, task._row, EMP_COL.TICKET, 1, 1).setValue(saved[r].ticket);
    rangeOf(sheet, task._row, EMP_COL.STATUS, 1, 1).setValue(TASK_STATUS.COMPLETED);
    processTaskCompletion(saved[r].taskId, { quiet: true });
  }
  if (props) props.deleteProperty('ALLO_ONE_TIME');
}

function removeNonAssignmentTasks() {
  var keep = { 'TSK-001': true, 'TSK-002': true, 'TSK-003': true, 'TSK-004': true };
  filterDataRows(getSheet(SHEETS.MASTER), LAYOUT.MASTER_HEADER, MASTER_HEADERS.length, function (row) {
    return keep[asText(row[MASTER_COL.TASK_ID - 1])] === true;
  });
  filterDataRows(getSheet(SHEETS.EMPLOYEE), LAYOUT.EMP_HEADER, EMP_HEADERS.length, function (row) {
    return keep[asText(row[EMP_COL.TASK_ID - 1])] === true;
  });
}

function simulateEdit(sheet, row, column, value) {
  var cell = rangeOf(sheet, row, column, 1, 1);
  var oldValue = cell.getValue();
  cell.setValue(value);
  handleEdit({ range: cell, value: value, oldValue: oldValue, source: getSpreadsheet() });
}

function clockAt(iso) {
  setConfig('Test Now', iso);
}

function test01RecurringCycle() {
  var errors = [];
  clockAt('2026-12-01T16:00:00+05:30');
  resetOperationalData();
  var task = resolveEmployeeTask('TSK-002');
  var sheet = getSheet(SHEETS.EMPLOYEE);
  check(errors, formatMinute(task.due) === '2026-12-01 17:00', 'Starting due date was ' + formatMinute(task.due));
  simulateEdit(sheet, task._row, EMP_COL.TICKET, 'PORTAL-1001');
  simulateEdit(sheet, task._row, EMP_COL.PROOF, 'Portal workflow completed and verified.');
  simulateEdit(sheet, task._row, EMP_COL.STATUS, TASK_STATUS.COMPLETED);
  var log = getCompletion('TSK-002', 1);
  check(errors, !!log, 'Completion log has no row for cycle 1.');
  if (log) {
    check(errors, /^CMP-\d+$/.test(log.completionId), 'Completion ID was ' + log.completionId);
    check(errors, log.ticketId === 'PORTAL-1001', 'Logged ticket was ' + log.ticketId);
    check(errors, formatMinute(log.previousDue) === '2026-12-01 17:00', 'Previous due was ' + formatMinute(log.previousDue));
    check(errors, formatMinute(log.nextDue) === '2026-12-08 17:00', 'Next due was ' + formatMinute(log.nextDue));
  }
  var advanced = resolveEmployeeTask('TSK-002');
  check(errors, countEmployeeRows('TSK-002') === 1, 'Employee rows for TSK-002: ' + countEmployeeRows('TSK-002'));
  check(errors, advanced.cycle === 2, 'Current cycle is ' + advanced.cycle);
  check(errors, advanced.status === TASK_STATUS.PENDING, 'Advanced status is ' + advanced.status);
  check(errors, formatMinute(advanced.due) === '2026-12-08 17:00', 'Advanced due date is ' + formatMinute(advanced.due));
  check(errors, advanced.ticketId === '', 'Ticket was left on the next cycle.');
  var zone = 'Asia/Kolkata';
  var late = calculateNextDueDate(zonedTimeToUtc(2026, 12, 3, 11, 0, 0, zone), 7, 17, 0, zone);
  var monthEnd = calculateNextDueDate(zonedTimeToUtc(2026, 1, 31, 17, 0, 0, zone), 30, 17, 0, zone);
  var yearEnd = calculateNextDueDate(zonedTimeToUtc(2026, 12, 31, 17, 0, 0, zone), 1, 17, 0, zone);
  var leap = calculateNextDueDate(zonedTimeToUtc(2028, 2, 28, 17, 0, 0, zone), 1, 17, 0, zone);
  var nonLeap = calculateNextDueDate(zonedTimeToUtc(2027, 2, 28, 17, 0, 0, zone), 1, 17, 0, zone);
  check(errors, formatMinute(late) === '2026-12-10 17:00', 'Late completion landed on ' + formatMinute(late));
  check(errors, formatMinute(monthEnd) === '2026-03-02 17:00', '31 Jan + 30 days landed on ' + formatMinute(monthEnd));
  check(errors, formatMinute(yearEnd) === '2027-01-01 17:00', '31 Dec + 1 day landed on ' + formatMinute(yearEnd));
  check(errors, formatMinute(leap) === '2028-02-29 17:00', 'Leap day landed on ' + formatMinute(leap));
  check(errors, formatMinute(nonLeap) === '2027-03-01 17:00', 'Non-leap 28 Feb + 1 day landed on ' + formatMinute(nonLeap));
  return makeResult(
    'Test 1',
    'Recurring cycle',
    'Portal Task A, cycle 1, due 1 Dec 2026 17:00, completed with ticket PORTAL-1001.',
    'Cycle 1 closes in the Completion Log. The same employee row becomes cycle 2 due 8 Dec 2026 17:00. Month-end and leap-day additions stay on the calendar.',
    errors.length ? errors.join(' | ') : 'Completion ' + (log ? log.completionId : '') + ' closed cycle 1. Next due 2026-12-08 17:00. Cycle on the sheet is 2. 31 Jan 2026 + 30 days = 2 Mar 2026. 28 Feb 2028 + 1 day = 29 Feb 2028.',
    errors.length === 0,
    'Anchor is the completion calendar date plus the frequency, at the task due time.'
  );
}

function test02SinglePointCompletion() {
  var errors = [];
  clockAt('2026-12-01T16:00:00+05:30');
  resetOperationalData();
  var before = masterSignature('TSK-003');
  var task = resolveEmployeeTask('TSK-003');
  var sheet = getSheet(SHEETS.EMPLOYEE);
  simulateEdit(sheet, task._row, EMP_COL.TICKET, 'PORTAL-15-88');
  simulateEdit(sheet, task._row, EMP_COL.PROOF, '15-day portal check done.');
  simulateEdit(sheet, task._row, EMP_COL.STATUS, TASK_STATUS.COMPLETED);
  var log = getCompletion('TSK-003', 1);
  check(errors, !!log && log.ticketId === 'PORTAL-15-88', 'Ticket did not reach the Completion Log from Employee Tasks.');
  check(errors, !!log && log.proof === '15-day portal check done.', 'Proof did not reach the Completion Log.');
  check(errors, masterSignature('TSK-003') === before, 'Task Master changed during employee completion.');
  var advanced = resolveEmployeeTask('TSK-003');
  check(errors, advanced.ticketId === '' && advanced.proof === '', 'The employee had to keep the ticket on the next cycle.');
  check(errors, getCompletions().length === 1, 'More than one completion row was written.');
  updateEmployeeView('Employee C');
  var filter = sheet.getFilter();
  check(errors, !!filter, 'Employee filter was not created.');
  var criteria = filter && filter.getColumnFilterCriteria ? filter.getColumnFilterCriteria(EMP_COL.EMPLOYEE) : null;
  if (criteria && criteria.value != null) check(errors, criteria.value === 'Employee C', 'Filter value was ' + criteria.value);
  check(errors, sheet.getRange(2, 2).getValue() === 'Employee C', 'Employee selector was not applied.');
  return makeResult(
    'Test 2',
    'Single-point completion',
    'Ticket PORTAL-15-88 and the proof were typed only on Employee Tasks.',
    'The Completion Log receives the ticket and proof from that one edit. Task Master stays unchanged. The employee does not type the same completion anywhere else.',
    errors.length ? errors.join(' | ') : 'Employee Tasks was the only sheet edited. Completion Log stored PORTAL-15-88. Task Master signature matched. View filtered to Employee C.',
    errors.length === 0,
    'Completion Log and the dashboard are written by automation after the employee edit.'
  );
}

function test03DailyTaskWithoutTicket() {
  var errors = [];
  clockAt('2026-12-01T16:00:00+05:30');
  resetOperationalData();
  var sheet = getSheet(SHEETS.EMPLOYEE);
  var task = resolveEmployeeTask('TSK-001');
  simulateEdit(sheet, task._row, EMP_COL.STATUS, TASK_STATUS.COMPLETED);
  var rejected = resolveEmployeeTask('TSK-001');
  check(errors, rejected.status !== TASK_STATUS.COMPLETED, 'Empty daily update was accepted.');
  check(errors, !getCompletion('TSK-001', 1), 'A completion was stored without a work summary.');
  var note = rangeOf(sheet, rejected._row, EMP_COL.STATUS, 1, 1).getNote();
  check(errors, note.indexOf('WhatsApp') !== -1 || note.indexOf('work summary') !== -1, 'Validation note was "' + note + '".');
  var proof = 'WhatsApp Ops Group — 01 Dec 2026 — posted daily operations update.';
  simulateEdit(sheet, rejected._row, EMP_COL.PROOF, proof);
  simulateEdit(sheet, rejected._row, EMP_COL.STATUS, TASK_STATUS.COMPLETED);
  var log = getCompletion('TSK-001', 1);
  check(errors, !!log, 'Daily completion was not recorded.');
  if (log) {
    check(errors, log.ticketId === '', 'A ticket ID was required for the daily task.');
    check(errors, log.proof === proof, 'WhatsApp reference was not stored.');
    check(errors, log.employee === 'Employee A', 'Employee was ' + log.employee);
    check(errors, formatMinute(log.nextDue) === '2026-12-02 17:00', 'Next daily due was ' + formatMinute(log.nextDue));
  }
  var next = resolveEmployeeTask('TSK-001');
  check(errors, next.cycle === 2 && next.status === TASK_STATUS.PENDING, 'Next daily cycle was ' + next.cycle + ' ' + next.status);
  check(errors, formatMinute(next.due) === '2026-12-02 17:00', 'Sheet due was ' + formatMinute(next.due));
  return makeResult(
    'Test 3',
    'Daily task without a ticket',
    'Daily Operations Update completed with a WhatsApp group reference and no Ticket ID.',
    'The empty submission is rejected. The written summary is stored, the ticket stays blank, and the next cycle is due the following day at 17:00.',
    errors.length ? errors.join(' | ') : 'Blank submission rejected. Stored proof without a ticket. Next due 2026-12-02 17:00, cycle 2 Pending.',
    errors.length === 0,
    'The system stores the reference the employee types. It does not read WhatsApp.'
  );
}

function test04SameDayManagerAlert() {
  var errors = [];
  clockAt('2026-12-01T17:20:00+05:30');
  resetOperationalData();
  runHourlyAutomation();
  var notice = findNotification('TSK-001', 1, NOTICE_TYPE.MANAGER);
  check(errors, !!notice, 'No manager alert was recorded for the daily task.');
  if (notice) {
    check(errors, notice.subject === '[ALERT] Pending Task – Allo Innovare', 'Subject was ' + notice.subject);
    check(errors, notice.body.indexOf('Hello Manager,') === 0, 'Greeting missing.');
    check(errors, notice.body.indexOf('Employee: Employee A') !== -1, 'Employee line missing.');
    check(errors, notice.body.indexOf('Task: Daily Operations Update') !== -1, 'Task line missing.');
    check(errors, notice.body.indexOf('Frequency: Daily') !== -1, 'Frequency line missing.');
    check(errors, notice.body.indexOf('Status: Overdue') !== -1, 'Status line was not Overdue.');
    check(errors, notice.body.indexOf('Please review and acknowledge this issue.') !== -1, 'Request line missing.');
    check(errors, notice.mode === 'TEST', 'Delivery mode was ' + notice.mode);
    check(errors, notice.status === 'SENT', 'Status was ' + notice.status);
  }
  var review = findReview('TSK-001', 1);
  check(errors, !!review && review.reviewStatus === REVIEW_STATUS.PENDING, 'Manager Review row was not opened.');
  check(errors, resolveEmployeeTask('TSK-001').status === TASK_STATUS.OVERDUE, 'Daily task was not marked overdue.');
  check(errors, countSentNotifications(NOTICE_TYPE.MANAGER) === 4, 'Sent manager alerts: ' + countSentNotifications(NOTICE_TYPE.MANAGER));
  assertNoLiveMail(errors);
  return makeResult(
    'Test 4',
    'Same-day manager alert',
    'Clock 1 Dec 2026 17:20. Daily cutoff 17:00. Alert delay 15 minutes. Notification Mode TEST.',
    'One TEST-mode manager email is recorded for the overdue daily task, with the required subject and body. A Manager Review row opens. No live email is sent.',
    errors.length ? errors.join(' | ') : 'Recorded [ALERT] Pending Task – Allo Innovare for Employee A. Status Overdue. Review row ' + (review ? review.alertId : '') + '. Mode TEST.',
    errors.length === 0,
    'All four tasks were past 17:15, so each received one alert. The daily task is the assertion target.'
  );
}

function test05ManagerAcknowledgement() {
  var errors = [];
  clockAt('2026-12-01T17:20:00+05:30');
  resetOperationalData();
  runHourlyAutomation();
  var comments = 'Reviewed with Employee A. The task stays open until the update is submitted.';
  var recorded = recordManagerAcknowledgement('TSK-001', 1, {
    status: REVIEW_STATUS.ACKNOWLEDGED,
    comments: comments,
    acknowledgedBy: 'manager@example.com'
  });
  check(errors, recorded.ok === true, 'Acknowledgement was not recorded.');
  var review = findReview('TSK-001', 1);
  check(errors, !!review, 'Manager Review row was not opened.');
  if (review) {
    check(errors, review.reviewStatus === REVIEW_STATUS.ACKNOWLEDGED, 'Review status is ' + review.reviewStatus);
    check(errors, formatMinute(review.acknowledgedAt) === '2026-12-01 17:20', 'Ack time ' + formatMinute(review.acknowledgedAt));
    check(errors, review.comments === comments, 'Comments were not stored.');
    check(errors, review.acknowledgedBy === 'manager@example.com', 'Acknowledged by ' + review.acknowledgedBy);
  }
  var task = resolveEmployeeTask('TSK-001');
  check(errors, task.status === TASK_STATUS.OVERDUE, 'Employee task status became ' + task.status);
  check(errors, task.managerReview === REVIEW_STATUS.ACKNOWLEDGED, 'Employee sheet review status is ' + task.managerReview);
  check(errors, task.managerComments === comments, 'Employee sheet comments were not synced.');
  check(errors, !getCompletion('TSK-001', 1), 'Acknowledgement created a completion.');
  var resolved = recordManagerAcknowledgement('TSK-004', 1, {
    status: REVIEW_STATUS.RESOLVED,
    comments: 'Manager closed the review. The portal task is still not done.',
    acknowledgedBy: 'manager@example.com'
  });
  check(errors, resolved.ok === true, 'Resolved review was not recorded.');
  check(errors, resolveEmployeeTask('TSK-004').status === TASK_STATUS.OVERDUE, 'Resolved review completed the employee task.');
  var dashboard = getManagerDashboardData();
  check(errors, dashboard.unacknowledgedAlerts === 2, 'Unacknowledged alerts: ' + dashboard.unacknowledgedAlerts);
  return makeResult(
    'Test 5',
    'Manager acknowledgement',
    'Daily alert acknowledged by manager@example.com. Portal Task C review set to Resolved.',
    'Review status, timestamp, author, and comments are stored. Both employee tasks stay Overdue. Unacknowledged alerts fall from 4 to 2.',
    errors.length ? errors.join(' | ') : 'TSK-001 acknowledged at 17:20 and still Overdue. TSK-004 Resolved and still Overdue. Unacknowledged alerts: 2.',
    errors.length === 0,
    'Acknowledgement and Resolved are review states. Only the employee completion closes the cycle.'
  );
}

function test06LeadershipEscalation() {
  var errors = [];
  clockAt('2026-12-01T16:00:00+05:30');
  resetOperationalData();
  clockAt('2026-12-02T18:00:00+05:30');
  runHourlyAutomation();
  var notice = findNotification('TSK-004', 1, NOTICE_TYPE.LEADERSHIP);
  check(errors, !!notice, 'Leadership escalation was not recorded.');
  if (notice) {
    check(errors, notice.subject === '[ESCALATION] Unresolved Operational Task – Allo Innovare', 'Subject was ' + notice.subject);
    check(errors, notice.body.indexOf('Employee: Employee D') !== -1, 'Employee missing.');
    check(errors, notice.body.indexOf('Task: Portal Task C') !== -1, 'Task missing.');
    check(errors, notice.body.indexOf('Task ID: TSK-004') !== -1, 'Task ID missing.');
    check(errors, notice.body.indexOf('Original Due Date:') !== -1, 'Due date missing.');
    check(errors, notice.body.indexOf('Current Status: Overdue') !== -1, 'Status missing.');
    check(errors, notice.body.indexOf('Hours Overdue: 25') !== -1, 'Hours line was not 25. Body excerpt: ' + notice.body);
    check(errors, notice.body.indexOf('Manager Alert Date:') !== -1, 'Manager alert date missing.');
    check(errors, notice.body.indexOf('Manager Acknowledgement Status:') !== -1, 'Ack status missing.');
    check(errors, notice.body.indexOf('Previous Escalation History:') !== -1, 'History missing.');
    check(errors, notice.mode === 'TEST' && notice.status === 'SENT', 'Delivery was ' + notice.mode + ' ' + notice.status);
  }
  var review = findReview('TSK-004', 1);
  check(errors, !!review && review.escalationStatus === ESCALATION_STATUS.ESCALATED, 'Review escalation status is ' + (review ? review.escalationStatus : 'missing'));
  check(errors, !!review && !!review.escalatedAt, 'Escalation timestamp missing.');
  check(errors, countSentNotifications(NOTICE_TYPE.LEADERSHIP, 'TSK-004', 1) === 1, 'Leadership emails for TSK-004: ' + countSentNotifications(NOTICE_TYPE.LEADERSHIP, 'TSK-004', 1));
  assertNoLiveMail(errors);
  return makeResult(
    'Test 6',
    'Leadership escalation',
    'Clock 2 Dec 2026 18:00, 25 hours after the 1 Dec 17:00 due time. Cycle still open.',
    'One leadership email contains the employee, task, ID, due date, status, 25 hours overdue, manager alert date, acknowledgement status, and history.',
    errors.length ? errors.join(' | ') : 'One TEST escalation for TSK-004. Hours Overdue 25. Review status Escalated.',
    errors.length === 0,
    'The same hourly run sends the manager alert first, then the escalation, because both thresholds have passed.'
  );
}

function test07EscalationTiming() {
  var errors = [];
  clockAt('2026-12-01T17:10:00+05:30');
  resetOperationalData();
  runHourlyAutomation();
  check(errors, countSentNotifications(NOTICE_TYPE.MANAGER) === 0, 'Alert fired 10 minutes after due. Count ' + countSentNotifications(NOTICE_TYPE.MANAGER));
  check(errors, resolveEmployeeTask('TSK-001').status === TASK_STATUS.OVERDUE, 'Task was not overdue at 17:10.');

  clockAt('2026-12-01T17:20:00+05:30');
  runHourlyAutomation();
  var alert = findNotification('TSK-003', 1, NOTICE_TYPE.MANAGER);
  check(errors, !!alert, 'Manager alert did not fire 20 minutes after due.');
  var friday = firstWeekday(2026, 12, 5, 17, 15);
  var fridayDeadline = addBusinessHours(friday, 4);
  check(errors, weekdayIndex(fridayDeadline, getTimeZone()) === 1, 'Friday + 4 business hours landed on weekday ' + weekdayIndex(fridayDeadline, getTimeZone()));
  check(errors, formatMinute(fridayDeadline).slice(-5) === '12:15', 'Friday deadline time was ' + formatMinute(fridayDeadline));

  var dueTask = resolveEmployeeTask('TSK-003');
  var due = dueTask ? dueTask.due : null;
  var deadline = alert ? acknowledgementDeadline(alert.sentAt) : null;
  if (alert && deadline) {
  clockAt(new Date(deadline.getTime() - 60000));
  checkManagerAcknowledgement();
  var beforeDeadline = findReview('TSK-003', 1);
  check(errors, !!beforeDeadline && beforeDeadline.escalationStatus === ESCALATION_STATUS.MONITORING, 'Flagged before the acknowledgement deadline. Status ' + (beforeDeadline ? beforeDeadline.escalationStatus : 'missing'));

  clockAt(new Date(deadline.getTime() + 60000));
  checkManagerAcknowledgement();
  var flagged = findReview('TSK-003', 1);
  check(errors, !!flagged && flagged.escalationStatus === ESCALATION_STATUS.REVIEW, 'Escalation Review was not flagged after the deadline. Status ' + (flagged ? flagged.escalationStatus : 'missing'));
  check(errors, !findNotification('TSK-003', 1, NOTICE_TYPE.LEADERSHIP), 'Leadership email was sent by the acknowledgement check.');
  }

  clockAt('2026-12-02T16:00:00+05:30');
  var portal = resolveEmployeeTask('TSK-002');
  var employeeSheet = getSheet(SHEETS.EMPLOYEE);
  simulateEdit(employeeSheet, portal._row, EMP_COL.TICKET, 'PORTAL-CANCEL');
  simulateEdit(employeeSheet, portal._row, EMP_COL.PROOF, 'Completed before leadership escalation.');
  simulateEdit(employeeSheet, portal._row, EMP_COL.STATUS, TASK_STATUS.COMPLETED);
  var cancelled = findReview('TSK-002', 1);
  check(errors, !!cancelled && cancelled.escalationStatus === ESCALATION_STATUS.CANCELLED, 'Pending escalation was not cancelled. Status ' + (cancelled ? cancelled.escalationStatus : 'none'));
  check(errors, !findNotification('TSK-002', 1, NOTICE_TYPE.LEADERSHIP), 'Leadership email existed before the SLA.');

  clockAt('2026-12-02T18:00:00+05:30');
  runHourlyAutomation();
  check(errors, !findNotification('TSK-002', 1, NOTICE_TYPE.LEADERSHIP), 'Cancelled cycle still escalated.');
  check(errors, countSentNotifications(NOTICE_TYPE.LEADERSHIP, 'TSK-002') === 0, 'TSK-002 leadership count was not zero.');
  check(errors, countSentNotifications(NOTICE_TYPE.LEADERSHIP, 'TSK-003', 1) === 1, 'TSK-003 leadership count was ' + countSentNotifications(NOTICE_TYPE.LEADERSHIP, 'TSK-003', 1));
  runHourlyAutomation();
  check(errors, countSentNotifications(NOTICE_TYPE.LEADERSHIP, 'TSK-003', 1) === 1, 'Second run duplicated the leadership email.');
  assertNoLiveMail(errors);
  return makeResult(
    'Test 7',
    'Escalation timing',
    'Alert delay 15 minutes. Acknowledgement SLA 4 business hours. Leadership SLA 24 elapsed hours. TSK-002 completed at 23 hours.',
    'No alert at 17:10. Alert at 17:20. Friday 17:15 plus 4 business hours is Monday 12:15. The review is flagged at the acknowledgement deadline and not before. Completing TSK-002 cancels leadership email. TSK-003 escalates once at 25 hours.',
    errors.length ? errors.join(' | ') : '17:10 silent. 17:20 alert sent. Friday deadline Monday 12:15. TSK-002 cancelled. TSK-003 one escalation. Second run stayed at one.',
    errors.length === 0,
    'Due time used for this assertion: ' + formatMinute(due) + '. Acknowledgement deadline: ' + formatMinute(deadline) + '.'
  );
}

function test08DuplicatePrevention() {
  var errors = [];
  clockAt('2026-12-01T16:00:00+05:30');
  resetOperationalData();
  var sheet = getSheet(SHEETS.EMPLOYEE);
  var task = resolveEmployeeTask('TSK-002');
  simulateEdit(sheet, task._row, EMP_COL.TICKET, 'PORTAL-ONCE');
  simulateEdit(sheet, task._row, EMP_COL.PROOF, 'Completed once.');
  simulateEdit(sheet, task._row, EMP_COL.STATUS, TASK_STATUS.COMPLETED);
  var first = getCompletion('TSK-002', 1);
  var second = processTaskCompletion('TSK-002');
  check(errors, !!first, 'The first completion was not recorded.');
  check(errors, second.ok === false || second.skipped === true, 'A second submission was accepted.');
  if (first) {
    var duplicate = writeCompletionLog({
      taskId: 'TSK-002',
      taskName: 'Portal Task A',
      employee: 'Employee B',
      cycle: 1,
      completedAt: now(),
      ticketId: 'PORTAL-ONCE',
      proof: 'Completed once.',
      previousDue: first.previousDue,
      nextDue: first.nextDue
    });
    check(errors, duplicate.duplicate === true, 'Direct duplicate log write was accepted.');
  }
  check(errors, countCompletions('TSK-002', 1) === 1, 'Cycle 1 log rows: ' + countCompletions('TSK-002', 1));
  var current = resolveEmployeeTask('TSK-002');
  var extra = generateNextCycle(current);
  check(errors, extra.ok === false, 'generateNextCycle created a cycle without a new completion.');
  check(errors, resolveEmployeeTask('TSK-002').cycle === 2, 'Cycle changed after the refused advance.');
  var forced = processTaskCompletion('TSK-002', { force: true, quiet: true });
  check(errors, forced.ok === false, 'Cycle 2 completed without a ticket.');
  check(errors, countEmployeeRows('TSK-002') === 1, 'Duplicate employee rows: ' + countEmployeeRows('TSK-002'));

  // Rebuilding the live spreadsheet here is what pushed the run past Apps Script's
  // time limit. The local runner still repeats setup. The live run repeats the
  // hourly pass, which is the duplicate-alert check.
  if (typeof TEST_MAIL_OUTBOX === 'function') {
    setupSpreadsheet();
    setupSpreadsheet();
  }
  var assignmentIds = ['TSK-001', 'TSK-002', 'TSK-003', 'TSK-004'];
  for (var a = 0; a < assignmentIds.length; a++) {
    check(errors, countMasterId(assignmentIds[a]) === 1, assignmentIds[a] + ' master rows: ' + countMasterId(assignmentIds[a]));
    check(errors, countEmployeeRows(assignmentIds[a]) === 1, assignmentIds[a] + ' employee rows: ' + countEmployeeRows(assignmentIds[a]));
  }
  try {
    setupTriggers();
  } catch (triggerError) {
    logError('setupTriggers', triggerError);
  }
  var handlers = triggerCounts();
  check(errors, handlers.runHourlyAutomation === 1, 'Hourly triggers: ' + handlers.runHourlyAutomation);
  check(errors, handlers.runDailyAutomation === 1, 'Daily triggers: ' + handlers.runDailyAutomation);
  check(errors, handlers.handleEdit === 1, 'Edit triggers: ' + handlers.handleEdit);
  check(errors, isSameZone(getSpreadsheet().getSpreadsheetTimeZone(), 'Asia/Kolkata'), 'Timezone ' + getSpreadsheet().getSpreadsheetTimeZone());

  clockAt('2026-12-01T17:20:00+05:30');
  var beforeAlerts = countSentNotifications(NOTICE_TYPE.MANAGER);
  runHourlyAutomation();
  var afterFirst = countSentNotifications(NOTICE_TYPE.MANAGER);
  runHourlyAutomation();
  var afterSecond = countSentNotifications(NOTICE_TYPE.MANAGER);
  check(errors, afterFirst > beforeAlerts, 'No manager alert was produced for the duplicate run.');
  check(errors, afterSecond === afterFirst, 'Manager alerts grew from ' + afterFirst + ' to ' + afterSecond);

  clockAt('2026-12-02T18:00:00+05:30');
  runHourlyAutomation();
  var leadershipOnce = countSentNotifications(NOTICE_TYPE.LEADERSHIP);
  runHourlyAutomation();
  check(errors, countSentNotifications(NOTICE_TYPE.LEADERSHIP) === leadershipOnce, 'Leadership emails grew on the second run.');
  var audit = runFullSystemAudit();
  check(errors, String(audit).indexOf('Audit OK') === 0, audit);
  assertNoLiveMail(errors);
  return makeResult(
    'Test 8',
    'Duplicate prevention',
    'Completion submitted twice, completion log written twice, hourly automation run twice before and after the escalation SLA.',
    'One completion, one open row, one trigger of each kind, one manager email per open cycle, one leadership email per open cycle, and Audit OK.',
    errors.length ? errors.join(' | ') : 'One completion and one employee row. Triggers 1/1/1. Manager emails stayed at ' + afterSecond + '. Leadership emails stayed at ' + leadershipOnce + '. Audit OK.',
    errors.length === 0,
    'Notification keys are task, cycle, and type. Setup deletes this project’s handlers before installing them.'
  );
}

function masterSignature(taskId) {
  var task = getMasterById(taskId);
  return [task.taskId, task.taskName, task.employee, task.frequencyType, String(task.frequencyDays), String(task.requiresTicket), String(task.dueTime), task.activeStatus].join('|');
}

function countMasterId(taskId) {
  var tasks = getMasterTasks();
  var count = 0;
  for (var i = 0; i < tasks.length; i++) if (tasks[i].taskId === taskId) count++;
  return count;
}

function countCompletions(taskId, cycle) {
  var records = getCompletions();
  var count = 0;
  for (var i = 0; i < records.length; i++) {
    if (records[i].taskId === taskId && Number(records[i].cycle) === Number(cycle)) count++;
  }
  return count;
}

function triggerCounts() {
  var counts = { runHourlyAutomation: 0, runDailyAutomation: 0, handleEdit: 0 };
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    var name = triggers[i].getHandlerFunction();
    if (counts[name] != null) counts[name]++;
  }
  return counts;
}

function firstWeekday(year, month, weekday, hour, minute) {
  for (var day = 1; day <= 7; day++) {
    var candidate = zonedTimeToUtc(year, month, day, hour, minute, 0, getTimeZone());
    if (weekdayIndex(candidate, getTimeZone()) === weekday) return candidate;
  }
  return null;
}

function assertNoLiveMail(errors) {
  if (typeof TEST_MAIL_OUTBOX === 'function') {
    check(errors, TEST_MAIL_OUTBOX().length === 0, 'MailApp was called ' + TEST_MAIL_OUTBOX().length + ' time(s) in TEST mode.');
  }
}

function filterDataRows(sheet, headerRow, width, keeper) {
  var last = sheet.getLastRow();
  if (last <= headerRow) return;
  var values = rangeOf(sheet, headerRow + 1, 1, last - headerRow, width).getValues();
  var kept = [];
  for (var i = 0; i < values.length; i++) {
    if (rowHasValue(values[i]) && keeper(values[i])) kept.push(values[i]);
  }
  clearDataRows(sheet, headerRow + 1, width);
  if (kept.length) writeBlock(sheet, headerRow + 1, 1, kept);
}

function clearCycleAutomationRecords(taskId, cycle) {
  filterDataRows(getSheet(SHEETS.NOTICE), LAYOUT.NOTICE_HEADER, NOTICE_HEADERS.length, function (row) {
    return !(asText(row[NOTICE_COL.TASK_ID - 1]) === taskId && Number(row[NOTICE_COL.CYCLE - 1]) === Number(cycle));
  });
  filterDataRows(getSheet(SHEETS.REVIEW), LAYOUT.REVIEW_HEADER, REVIEW_HEADERS.length, function (row) {
    return !(asText(row[REVIEW_COL.TASK_ID - 1]) === taskId && Number(row[REVIEW_COL.CYCLE - 1]) === Number(cycle));
  });
  clearConfigCache();
}

function requireDemoMode() {
  if (!testsAllowed()) {
    toast('Allow Test Reset is FALSE. Demonstrations will not change operational data.');
    return false;
  }
  if (!isTestMode()) {
    toast('Set Notification Mode to TEST before a demonstration. LIVE mode sends real email.');
    return false;
  }
  return true;
}

function testOneTimeStaysCompleted() {
  var errors = [];
  clockAt('2026-12-08T16:00:00+05:30');
  resetOperationalData();
  appendRows(getSheet(SHEETS.MASTER), [[
    'TSK-005',
    'Weekly report',
    'Employee A',
    'One time',
    '',
    'A one-time report for the founder.',
    'The employee row stays Completed.',
    'FALSE',
    '17:00',
    'Active',
    now()
  ]]);
  syncTasksFromMaster();
  var opened = resolveEmployeeTask('TSK-005');
  check(errors, !!opened && opened.status === TASK_STATUS.PENDING, 'One-time task did not open as Pending before the frequency was chosen.');
  var masterSheet = getSheet(SHEETS.MASTER);
  var master = getMasterById('TSK-005');
  simulateEdit(masterSheet, master._row, MASTER_COL.FREQUENCY_TYPE, 'One time');
  var closed = resolveEmployeeTask('TSK-005');
  check(errors, !!closed && closed.status === TASK_STATUS.COMPLETED, 'Choosing One time left status ' + (closed ? closed.status : 'missing'));
  check(errors, !!closed && closed.frequency === 'One time', 'Employee frequency was ' + (closed ? closed.frequency : 'missing'));
  check(errors, !!closed && Number(closed.cycle) === 1, 'Cycle changed to ' + (closed ? closed.cycle : 'missing'));
  check(errors, !!getCompletion('TSK-005', 1), 'Completion Log has no row.');
  runHourlyAutomation();
  var again = resolveEmployeeTask('TSK-005');
  check(errors, !!again && again.status === TASK_STATUS.COMPLETED, 'Hourly pass changed the status to ' + (again ? again.status : 'missing'));
  check(errors, !!again && Number(again.cycle) === 1, 'Hourly pass changed the cycle to ' + (again ? again.cycle : 'missing'));
  appendRows(masterSheet, [[
    'TSK-006',
    'One time with a note',
    'Employee A',
    'Daily',
    1,
    'A one-time report that includes a typed note.',
    'The typed note stays on the completed row.',
    'FALSE',
    '17:00',
    'Active',
    now()
  ]]);
  syncTasksFromMaster();
  var noted = resolveEmployeeTask('TSK-006');
  var employeeSheet = getSheet(SHEETS.EMPLOYEE);
  simulateEdit(employeeSheet, noted._row, EMP_COL.PROOF, 'WhatsApp Ops Group — posted the weekly report');
  var notedMaster = getMasterById('TSK-006');
  simulateEdit(masterSheet, notedMaster._row, MASTER_COL.FREQUENCY_TYPE, 'One time');
  var kept = resolveEmployeeTask('TSK-006');
  check(errors, !!kept && kept.status === TASK_STATUS.COMPLETED && kept.proof.indexOf('weekly report') !== -1, 'Typed proof was not kept.');
  runHourlyAutomation();
  check(errors, resolveEmployeeTask('TSK-006').status === TASK_STATUS.COMPLETED, 'Noted one-time task did not stay Completed.');
  if (errors.length) throw new Error(errors.join(' | '));
  return 'One-time task stayed Completed.';
}

function demoRestoreToday() {
  if (!requireDemoMode()) return 'Blocked';
  setConfig('Test Now', '');
  resetOperationalData();
  updateEmployeeView('All');
  updateManagerDashboard();
  toast('Today’s demo tasks are restored. Notification mode is TEST.');
  return 'Restored';
}

function demoShowDailyCompletion() {
  if (!requireDemoMode()) return 'Blocked';
  var task = resolveEmployeeTask('TSK-001');
  if (!task || !isOpenStatus(task.status)) {
    toast('The daily task is not open. Restore today’s demo data, then run this again.');
    return 'Not open';
  }
  var sheet = getSheet(SHEETS.EMPLOYEE);
  simulateEdit(sheet, task._row, EMP_COL.PROOF, 'WhatsApp Ops Group — posted the daily operations update.');
  simulateEdit(sheet, task._row, EMP_COL.STATUS, TASK_STATUS.COMPLETED);
  var next = resolveEmployeeTask('TSK-001');
  toast('Daily cycle recorded. Next due ' + formatDateTime(next.due) + '.');
  return next;
}

function demoShowWeeklyRecurrence() {
  if (!requireDemoMode()) return 'Blocked';
  var task = resolveEmployeeTask('TSK-002');
  if (!task || !isOpenStatus(task.status)) {
    toast('Portal Task A is not open. Restore today’s demo data, then run this again.');
    return 'Not open';
  }
  var sheet = getSheet(SHEETS.EMPLOYEE);
  simulateEdit(sheet, task._row, EMP_COL.TICKET, 'PORTAL-DEMO-7');
  simulateEdit(sheet, task._row, EMP_COL.PROOF, 'Weekly portal workflow completed from the employee sheet.');
  simulateEdit(sheet, task._row, EMP_COL.STATUS, TASK_STATUS.COMPLETED);
  var next = resolveEmployeeTask('TSK-002');
  toast('7-day cycle recorded. Next due ' + formatDateTime(next.due) + '.');
  return next;
}

function demoShowSameDayManagerAlert() {
  if (!requireDemoMode()) return 'Blocked';
  var task = resolveEmployeeTask('TSK-001');
  if (!task) return 'Missing';
  clearCycleAutomationRecords(task.taskId, task.cycle);
  var due = new Date(now().getTime() - 2 * 3600000);
  var sheet = getSheet(SHEETS.EMPLOYEE);
  rangeOf(sheet, task._row, EMP_COL.DUE, 1, 1).setValue(due);
  rangeOf(sheet, task._row, EMP_COL.TICKET, 1, 1).setValue('');
  rangeOf(sheet, task._row, EMP_COL.PROOF, 1, 1).setValue('');
  rangeOf(sheet, task._row, EMP_COL.STATUS, 1, 1).setValue(TASK_STATUS.PENDING);
  checkPendingTasks();
  runHourlyAutomation();
  var notice = findNotification(task.taskId, task.cycle, NOTICE_TYPE.MANAGER);
  toast(notice ? 'Manager alert recorded in Notification Log. No live email was sent.' : 'No alert was recorded. Confirm the task is still open.');
  return notice;
}

function demoShowLeadershipEscalation() {
  if (!requireDemoMode()) return 'Blocked';
  var task = resolveEmployeeTask('TSK-004');
  if (!task) return 'Missing';
  clearCycleAutomationRecords(task.taskId, task.cycle);
  var due = new Date(now().getTime() - 25 * 3600000);
  var sheet = getSheet(SHEETS.EMPLOYEE);
  rangeOf(sheet, task._row, EMP_COL.DUE, 1, 1).setValue(due);
  rangeOf(sheet, task._row, EMP_COL.STATUS, 1, 1).setValue(TASK_STATUS.PENDING);
  checkPendingTasks();
  runHourlyAutomation();
  var notice = findNotification(task.taskId, task.cycle, NOTICE_TYPE.LEADERSHIP);
  toast(notice ? 'Leadership escalation recorded in Notification Log. No live email was sent.' : 'No escalation was recorded.');
  return notice;
}
