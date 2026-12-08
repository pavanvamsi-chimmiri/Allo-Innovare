/**
 * Allo Innovare — spreadsheet construction.
 * setupSpreadsheet() is safe to run more than once: sheets, headers, dummy
 * tasks, validations, and triggers are repaired without duplicating rows.
 */

function removeSheetFilter(sheet) {
  if (!sheet || !sheet.getFilter) return;
  var filter = null;
  try {
    filter = sheet.getFilter();
  } catch (error) {
    filter = null;
  }
  if (!filter) return;
  try {
    filter.remove();
  } catch (error) {
    Logger.log(error);
  }
}

function setupSpreadsheet() {
  // A full rebuild rewrites every sheet. During the eight tests that work
  // already exists, and doing it twice pushes Apps Script past its time limit
  // before Test 8 can be recorded.
  if (typeof ALLO_SKIP_DASHBOARD_PAINT !== 'undefined' && ALLO_SKIP_DASHBOARD_PAINT) {
    return repairInstalledSpreadsheet();
  }
  var triggerMessage = '';
  var result = withLock(function () {
    createSheets();
    initializeHeaders();
    removeSheetFilter(getSpreadsheet().getSheetByName(SHEETS.EMPLOYEE));
    ensureDefaultConfig();
    clearConfigCache();
    ensureSpreadsheetTimeZone();
    insertDummyData();
    setupConditionalFormatting();
    setupDataValidation();
    setupProtections();
    setupDashboard();
    updateEmployeeView('All');
    try {
      setupTriggers();
    } catch (error) {
      triggerMessage = String(error && error.message ? error.message : error);
      logError('setupTriggers', error);
    }
    logInfo('setupSpreadsheet', 'Setup finished. Version ' + ALLO_VERSION);
    return 'Setup complete. Reload the spreadsheet to see the Allo Innovare menu.';
  });
  if (triggerMessage) {
    return result + ' Trigger installation still needs authorization: ' + triggerMessage + ' Run setupTriggers() from the editor after approving permissions.';
  }
  return result;
}

function repairInstalledSpreadsheet() {
  var triggerMessage = '';
  var result = withLock(function () {
    ensureDefaultConfig();
    clearConfigCache();
    insertDummyData();
    var employeeRules = getSheet(SHEETS.EMPLOYEE).getConditionalFormatRules();
    if (!employeeRules || employeeRules.length < 3) setupConditionalFormatting();
    var dashboard = getSheet(SHEETS.DASHBOARD);
    if (!dashboard.getCharts() || dashboard.getCharts().length < 2) setupDashboard();
    try {
      setupTriggers();
    } catch (error) {
      triggerMessage = String(error && error.message ? error.message : error);
      logError('setupTriggers', error);
    }
    logInfo('setupSpreadsheet', 'Repair finished. Version ' + ALLO_VERSION);
    return 'Setup repaired. Sheet layout was left in place.';
  });
  if (triggerMessage) {
    return result + ' Trigger installation still needs authorization: ' + triggerMessage + ' Run setupTriggers() from the editor after approving permissions.';
  }
  return result;
}

function createSheets() {
  var ss = getSpreadsheet();
  for (var i = 0; i < SHEET_ORDER.length; i++) {
    if (!ss.getSheetByName(SHEET_ORDER[i])) ss.insertSheet(SHEET_ORDER[i]);
  }
  var leftover = ss.getSheetByName('Sheet1');
  if (leftover && ss.getSheets().length > 1) ss.deleteSheet(leftover);
  for (var position = 0; position < SHEET_ORDER.length; position++) {
    var sheet = ss.getSheetByName(SHEET_ORDER[position]);
    ss.setActiveSheet(sheet);
    ss.moveActiveSheet(position + 1);
  }
  ss.setActiveSheet(ss.getSheetByName(SHEETS.EMPLOYEE));
  if (ss.getName() === 'Untitled spreadsheet' || ss.getName() === 'Sheet1') {
    ss.setName(organizationName() + ' – Task Automation');
  }
}

function initializeHeaders() {
  writeSimpleSheet(SHEETS.MASTER, 'Task Master', 'Administrators add recurring tasks here. Employees do not complete work on this sheet.', MASTER_HEADERS, COLOR.NAVY);
  writeSimpleSheet(SHEETS.COMPLETION, 'Completion Log', 'Immutable history. One row is written for every closed cycle and is never overwritten.', COMP_HEADERS, COLOR.GREEN);
  writeSimpleSheet(SHEETS.CONFIG, 'Configuration', 'Change values in column B only. SLA timings, inboxes, and the notification mode live here.', CONFIG_HEADERS, COLOR.MUTED);
  writeSimpleSheet(SHEETS.NOTICE, 'Notification Log', 'One row per manager alert or leadership escalation. TEST mode stores the email here instead of sending it.', NOTICE_HEADERS, COLOR.DARK_RED);
  writeSimpleSheet(SHEETS.SYSTEM_LOG, 'System Log', 'Automation messages, warnings, and audit results.', LOG_HEADERS, COLOR.MUTED);
  writeSimpleSheet(SHEETS.TESTS, 'Test Results', 'Results of the eight assignment tests. Running the tests in TEST mode resets demo tasks, not this sheet.', TEST_HEADERS, '#8A6A2F');
  initializeManagerReview();
  initializeEmployeeSheet();
  initializeDashboardChrome();
}

function writeSimpleSheet(name, title, subtitle, headers, tabColor) {
  var sheet = getSheet(name);
  sheet.setTabColor(tabColor);
  sheet.setFrozenRows(LAYOUT.MASTER_HEADER === 2 ? 2 : 2);
  rangeOf(sheet, 1, 1, 1, headers.length).breakApart();
  rangeOf(sheet, 1, 1, 1, headers.length).merge();
  rangeOf(sheet, 1, 1, 1, 1).setValue(title);
  styleBanner(rangeOf(sheet, 1, 1, 1, headers.length));
  sheet.setRowHeight(1, 36);
  writeHeaderRow(sheet, 2, headers);
  sheet.setFrozenRows(2);
  setWidths(sheet, widthsFor(name, headers.length));
  rangeOf(sheet, 1, 1, 1, 1).setNote(subtitle);
}

function initializeManagerReview() {
  var sheet = getSheet(SHEETS.REVIEW);
  var width = REVIEW_HEADERS.length;
  sheet.setTabColor(COLOR.BLUE);
  rangeOf(sheet, 1, 1, 1, width).breakApart();
  rangeOf(sheet, 1, 1, 1, width).merge();
  rangeOf(sheet, 1, 1, 1, 1).setValue('Manager Review');
  styleBanner(rangeOf(sheet, 1, 1, 1, width));
  sheet.setRowHeight(1, 36);
  rangeOf(sheet, 2, 1, 1, width).breakApart();
  rangeOf(sheet, 2, 1, 1, width).merge();
  rangeOf(sheet, 2, 1, 1, 1).setValue('Choose a review status and write a comment. Acknowledgement records your review. It does not mark the employee task completed.');
  rangeOf(sheet, 2, 1, 1, width).setBackground(COLOR.BLUE_BG).setFontColor(COLOR.BLUE).setFontSize(10).setWrap(true).setVerticalAlignment('middle');
  sheet.setRowHeight(2, 32);
  writeHeaderRow(sheet, LAYOUT.REVIEW_HEADER, REVIEW_HEADERS);
  sheet.setFrozenRows(LAYOUT.REVIEW_HEADER);
  setWidths(sheet, [120, 110, 140, 220, 170, 280, 170, 190, 280, 160, 90, 220, 170, 180, 180, 110]);
}

function initializeEmployeeSheet() {
  var sheet = getSheet(SHEETS.EMPLOYEE);
  var width = EMP_HEADERS.length;
  sheet.setTabColor(COLOR.TEAL);
  rangeOf(sheet, 1, 1, 1, width).breakApart();
  rangeOf(sheet, 1, 1, 1, width).merge();
  rangeOf(sheet, 1, 1, 1, 1).setValue(organizationName() + '  ·  Employee Tasks');
  styleBanner(rangeOf(sheet, 1, 1, 1, width));
  sheet.setRowHeight(1, 40);

  rangeOf(sheet, 2, 1, 1, 1).setValue('Show employee');
  rangeOf(sheet, 2, 1, 1, 1).setFontColor(COLOR.NAVY).setFontWeight('bold').setBackground(COLOR.PAPER);
  if (!sheet.getRange(2, 2).getValue()) sheet.getRange(2, 2).setValue('All');
  sheet.getRange(2, 2).setBackground(COLOR.INPUT).setFontWeight('bold').setFontColor(COLOR.NAVY).setBorder(true, true, true, true, true, true, COLOR.TEAL, SpreadsheetApp.BorderStyle.SOLID);
  rangeOf(sheet, 2, 3, 1, 1).setValue('Open tasks in this view');
  rangeOf(sheet, 2, 3, 1, 1).setFontColor(COLOR.MUTED);
  sheet.setRowHeight(2, 28);

  rangeOf(sheet, 3, 1, 1, width).breakApart();
  rangeOf(sheet, 3, 1, 1, width).merge();
  rangeOf(sheet, 3, 1, 1, 1).setValue('Complete a task on this sheet only. Enter the Ticket ID when the task requires one. Otherwise enter a work summary or a WhatsApp update reference such as "Ops Group — 28 Nov — posted the daily operations note". Set Task Status to Completed. The system records the cycle, calculates the next due date, and clears this row for the next cycle.');
  rangeOf(sheet, 3, 1, 1, width).setWrap(true).setBackground('#EAF4F8').setFontColor(COLOR.INK).setVerticalAlignment('middle');
  sheet.setRowHeight(3, 48);

  rangeOf(sheet, 4, 1, 1, width).breakApart();
  rangeOf(sheet, 4, 1, 1, width).merge();
  rangeOf(sheet, 4, 1, 1, 1).setValue('Green = Completed    Yellow = Pending    Red = Overdue    Blue = Manager review    Dark red = Leadership escalation. Pale yellow cells are the only cells employees edit.');
  rangeOf(sheet, 4, 1, 1, width).setBackground(COLOR.PAPER).setFontColor(COLOR.MUTED).setFontSize(9);
  sheet.setRowHeight(4, 22);

  writeHeaderRow(sheet, LAYOUT.EMP_HEADER, EMP_HEADERS);
  rangeOf(sheet, LAYOUT.EMP_HEADER, EMP_COL.NEXT_DUE, 1, 1).setNote('Projected next due date if this cycle is completed on its due date. The date that is saved uses the actual completion time.');
  sheet.setFrozenRows(LAYOUT.EMP_HEADER);
  setWidths(sheet, [110, 230, 150, 140, 90, 170, 130, 150, 320, 180, 190, 180, 260, 170]);
  paintEmployeeColumns();
}

function initializeDashboardChrome() {
  var sheet = getSheet(SHEETS.DASHBOARD);
  sheet.setTabColor(COLOR.NAVY);
  sheet.setFrozenRows(1);
  setWidths(sheet, [210, 180, 160, 150, 180, 170, 210, 180]);
  sheet.setColumnWidth(16, 140);
  sheet.setColumnWidth(17, 120);
  sheet.setColumnWidth(18, 120);
}

function writeHeaderRow(sheet, row, headers) {
  writeBlock(sheet, row, 1, [headers]);
  var range = rangeOf(sheet, row, 1, 1, headers.length);
  range.setBackground(COLOR.NAVY);
  range.setFontColor(COLOR.WHITE);
  range.setFontWeight('bold');
  range.setFontSize(10);
  range.setFontFamily('Calibri');
  range.setVerticalAlignment('middle');
  range.setWrap(true);
  sheet.setRowHeight(row, 32);
}

function styleBanner(range) {
  range.setBackground(COLOR.NAVY);
  range.setFontColor(COLOR.WHITE);
  range.setFontWeight('bold');
  range.setFontSize(16);
  range.setFontFamily('Calibri');
  range.setVerticalAlignment('middle');
  range.setHorizontalAlignment('left');
}

function setWidths(sheet, widths) {
  for (var i = 0; i < widths.length; i++) sheet.setColumnWidth(i + 1, widths[i]);
}

function widthsFor(name, count) {
  if (name === SHEETS.MASTER) return [110, 220, 150, 150, 110, 320, 240, 120, 100, 120, 160];
  if (name === SHEETS.COMPLETION) return [130, 110, 220, 150, 90, 190, 150, 320, 170, 170, 150, 200];
  if (name === SHEETS.CONFIG) return [260, 280, 640];
  if (name === SHEETS.NOTICE) return [130, 260, 180, 110, 90, 220, 320, 420, 170, 120, 160];
  if (name === SHEETS.SYSTEM_LOG) return [170, 80, 180, 640];
  if (name === SHEETS.TESTS) return [90, 220, 280, 320, 360, 90, 170, 280];
  var generic = [];
  for (var i = 0; i < count; i++) generic.push(140);
  return generic;
}

function ensureDefaultConfig() {
  var sheet = getSheet(SHEETS.CONFIG);
  var existing = {};
  var rows = readObjects(sheet, LAYOUT.CONFIG_HEADER);
  for (var i = 0; i < rows.length; i++) existing[String(rows[i]['Setting'] || '').trim()] = true;
  var missing = [];
  for (var d = 0; d < DEFAULT_CONFIG.length; d++) {
    if (!existing[DEFAULT_CONFIG[d][0]]) missing.push(DEFAULT_CONFIG[d].slice());
  }
  if (missing.length) appendRows(sheet, missing);
  rangeOf(sheet, LAYOUT.CONFIG_DATA, CONFIG_COL.DESCRIPTION, Math.max(DEFAULT_CONFIG.length, 1), 1).setWrap(true);
  clearConfigCache();
}

function isSameZone(left, right) {
  function canon(zone) {
    var name = String(zone || '').trim();
    if (name === 'Asia/Calcutta') return 'Asia/Kolkata';
    return name;
  }
  return canon(left) === canon(right);
}

function ensureSpreadsheetTimeZone() {
  var ss = getSpreadsheet();
  var desired = getTimeZone();
  var current = '';
  try {
    current = ss.getSpreadsheetTimeZone();
  } catch (error) {
    current = '';
  }
  if (isSameZone(current, desired)) return;
  var employee = getSheet(SHEETS.EMPLOYEE);
  if (employee.getLastRow() >= LAYOUT.EMP_DATA) {
    logWarn('timezone', 'Spreadsheet timezone is ' + current + ' and configuration is ' + desired + '. Existing due dates were left untouched.');
    return;
  }
  ss.setSpreadsheetTimeZone(desired);
}

function insertDummyData() {
  var master = getSheet(SHEETS.MASTER);
  var existing = {};
  var current = readObjects(master, LAYOUT.MASTER_HEADER);
  for (var i = 0; i < current.length; i++) existing[asText(current[i]['Task ID'])] = true;
  var created = now();
  var seeds = [
    ['TSK-001', 'Daily Operations Update', 'Employee A', 'Daily', 1, 'Post the daily operations summary for the founder\'s office.', 'A short written update is shared with the operations WhatsApp group.', 'FALSE', '17:00', 'Active', created],
    ['TSK-002', 'Portal Task A', 'Employee B', 'Every 7 days', 7, 'Complete the weekly portal workflow and capture the portal ticket.', 'The portal ticket ID is recorded on Employee Tasks.', 'TRUE', '17:00', 'Active', created],
    ['TSK-003', 'Portal Task B', 'Employee C', 'Every 15 days', 15, 'Complete the 15-day portal workflow and capture the portal ticket.', 'The portal ticket ID is recorded on Employee Tasks.', 'TRUE', '17:00', 'Active', created],
    ['TSK-004', 'Portal Task C', 'Employee D', 'Every 30 days', 30, 'Complete the 30-day portal workflow and capture the portal ticket.', 'The portal ticket ID is recorded on Employee Tasks.', 'TRUE', '17:00', 'Active', created]
  ];
  var toAdd = [];
  for (var s = 0; s < seeds.length; s++) {
    if (!existing[seeds[s][0]]) toAdd.push(seeds[s]);
  }
  if (toAdd.length) appendRows(master, toAdd);
  syncTasksFromMaster();
}

function setupDataValidation() {
  var statuses = [TASK_STATUS.PENDING, TASK_STATUS.OVERDUE, TASK_STATUS.COMPLETED];
  var employeeSheet = getSheet(SHEETS.EMPLOYEE);
  var statusRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(statuses, true)
    .setAllowInvalid(false)
    .setHelpText('Set a one-time task to Completed to close it. A repeating task needs its ticket or work summary first. Overdue is set by automation.')
    .build();
  rangeOf(employeeSheet, LAYOUT.EMP_DATA, EMP_COL.STATUS, 400, 1).setDataValidation(statusRule);

  var names = ['All'];
  var seen = {};
  var masters = getMasterTasks();
  for (var i = 0; i < masters.length; i++) {
    if (masters[i].employee && !seen[masters[i].employee]) {
      seen[masters[i].employee] = true;
      names.push(masters[i].employee);
    }
  }
  var viewRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(names, true)
    .setAllowInvalid(false)
    .setHelpText('Filter this sheet to one employee. Automation still tracks every employee.')
    .build();
  employeeSheet.getRange(2, 2).setDataValidation(viewRule);

  var master = getSheet(SHEETS.MASTER);
  var frequencyRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(['Daily', 'Every 7 days', 'Every 15 days', 'Every 30 days', 'One time'], true)
    .setAllowInvalid(false)
    .setHelpText('One time marks that task Completed on Employee Tasks. Other frequencies fill Frequency Days and keep repeating.')
    .build();
  rangeOf(master, LAYOUT.MASTER_DATA, MASTER_COL.FREQUENCY_TYPE, 400, 1).setDataValidation(frequencyRule);
  var ticketRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(['TRUE', 'FALSE'], true)
    .setAllowInvalid(false)
    .setHelpText('TRUE requires a Ticket ID before the cycle can close.')
    .build();
  rangeOf(master, LAYOUT.MASTER_DATA, MASTER_COL.REQUIRES_TICKET, 400, 1).setDataValidation(ticketRule);
  var activeRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(['Active', 'Inactive'], true)
    .setAllowInvalid(false)
    .build();
  rangeOf(master, LAYOUT.MASTER_DATA, MASTER_COL.ACTIVE, 400, 1).setDataValidation(activeRule);

  var review = getSheet(SHEETS.REVIEW);
  var reviewRule = SpreadsheetApp.newDataValidation()
    .requireValueInList([REVIEW_STATUS.PENDING, REVIEW_STATUS.ACKNOWLEDGED, REVIEW_STATUS.ACTION, REVIEW_STATUS.RESOLVED], true)
    .setAllowInvalid(false)
    .setHelpText('Recording a review does not complete the employee task.')
    .build();
  rangeOf(review, LAYOUT.REVIEW_DATA, REVIEW_COL.REVIEW_STATUS, 400, 1).setDataValidation(reviewRule);

  var config = getSheet(SHEETS.CONFIG);
  var rows = readObjects(config, LAYOUT.CONFIG_HEADER);
  for (var r = 0; r < rows.length; r++) {
    var key = String(rows[r]['Setting'] || '');
    var cell = rangeOf(config, rows[r]._row, CONFIG_COL.VALUE, 1, 1);
    if (key === 'Notification Mode') {
      cell.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['TEST', 'LIVE'], true).setAllowInvalid(false).build());
    } else if (key === 'Notifications Enabled' || key === 'Allow Test Reset') {
      cell.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['TRUE', 'FALSE'], true).setAllowInvalid(false).build());
    } else if (key === 'Recurrence Anchor') {
      cell.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['COMPLETION_DATE'], true).setAllowInvalid(false).build());
    }
  }
  applyDateFormats();
}

function applyDateFormats() {
  var stamp = 'dd mmm yyyy hh:mm';
  rangeOf(getSheet(SHEETS.EMPLOYEE), LAYOUT.EMP_DATA, EMP_COL.DUE, 400, 1).setNumberFormat(stamp);
  rangeOf(getSheet(SHEETS.EMPLOYEE), LAYOUT.EMP_DATA, EMP_COL.COMPLETED_AT, 400, 1).setNumberFormat(stamp);
  rangeOf(getSheet(SHEETS.EMPLOYEE), LAYOUT.EMP_DATA, EMP_COL.NEXT_DUE, 400, 1).setNumberFormat(stamp);
  rangeOf(getSheet(SHEETS.MASTER), LAYOUT.MASTER_DATA, MASTER_COL.CREATED, 400, 1).setNumberFormat(stamp);
  rangeOf(getSheet(SHEETS.COMPLETION), LAYOUT.COMP_DATA, COMP_COL.COMPLETED_AT, 400, 1).setNumberFormat(stamp);
  rangeOf(getSheet(SHEETS.COMPLETION), LAYOUT.COMP_DATA, COMP_COL.PREVIOUS_DUE, 400, 1).setNumberFormat(stamp);
  rangeOf(getSheet(SHEETS.COMPLETION), LAYOUT.COMP_DATA, COMP_COL.NEXT_DUE, 400, 1).setNumberFormat(stamp);
  var review = getSheet(SHEETS.REVIEW);
  rangeOf(review, LAYOUT.REVIEW_DATA, REVIEW_COL.ALERT_DATE, 400, 1).setNumberFormat(stamp);
  rangeOf(review, LAYOUT.REVIEW_DATA, REVIEW_COL.ACK_AT, 400, 1).setNumberFormat(stamp);
  rangeOf(review, LAYOUT.REVIEW_DATA, REVIEW_COL.ALERT_SENT_AT, 400, 1).setNumberFormat(stamp);
  rangeOf(review, LAYOUT.REVIEW_DATA, REVIEW_COL.ESCALATED_AT, 400, 1).setNumberFormat(stamp);
  rangeOf(getSheet(SHEETS.NOTICE), LAYOUT.NOTICE_DATA, NOTICE_COL.SENT_AT, 400, 1).setNumberFormat(stamp);
  rangeOf(getSheet(SHEETS.SYSTEM_LOG), LAYOUT.LOG_DATA, LOG_COL.TIMESTAMP, 400, 1).setNumberFormat(stamp);
  rangeOf(getSheet(SHEETS.TESTS), LAYOUT.TEST_DATA, TEST_COL.EXECUTED, 50, 1).setNumberFormat(stamp);
  rangeOf(getSheet(SHEETS.EMPLOYEE), LAYOUT.EMP_DATA, EMP_COL.TICKET, 400, 1).setNumberFormat('@');
  rangeOf(getSheet(SHEETS.EMPLOYEE), LAYOUT.EMP_DATA, EMP_COL.PROOF, 400, 1).setNumberFormat('@');
}

function setupConditionalFormatting() {
  applyStatusFormatting(getSheet(SHEETS.EMPLOYEE), LAYOUT.EMP_DATA, EMP_COL.STATUS);
  applyStatusFormatting(getSheet(SHEETS.REVIEW), LAYOUT.REVIEW_DATA, REVIEW_COL.REVIEW_STATUS);
  var review = getSheet(SHEETS.REVIEW);
  var escalationRange = rangeOf(review, LAYOUT.REVIEW_DATA, REVIEW_COL.ESCALATION, 400, 1);
  var rules = review.getConditionalFormatRules();
  rules.push(textRule(ESCALATION_STATUS.ESCALATED, COLOR.DARK_RED_BG, COLOR.DARK_RED, escalationRange));
  rules.push(textRule(ESCALATION_STATUS.REVIEW, COLOR.DARK_RED_BG, COLOR.DARK_RED, escalationRange));
  rules.push(textRule(ESCALATION_STATUS.CANCELLED, COLOR.PAPER, COLOR.MUTED, escalationRange));
  rules.push(textRule(ESCALATION_STATUS.MONITORING, COLOR.BLUE_BG, COLOR.BLUE, escalationRange));
  review.setConditionalFormatRules(rules);
}

function applyStatusFormatting(sheet, dataRow, column) {
  var range = rangeOf(sheet, dataRow, column, 400, 1);
  var rules = [
    textRule(TASK_STATUS.COMPLETED, COLOR.GREEN_BG, COLOR.GREEN, range),
    textRule(TASK_STATUS.PENDING, COLOR.YELLOW_BG, COLOR.YELLOW, range),
    textRule(TASK_STATUS.OVERDUE, COLOR.RED_BG, COLOR.RED, range),
    textRule(REVIEW_STATUS.PENDING, COLOR.BLUE_BG, COLOR.BLUE, range),
    textRule(REVIEW_STATUS.ACKNOWLEDGED, COLOR.BLUE_BG, COLOR.BLUE, range),
    textRule(REVIEW_STATUS.ACTION, COLOR.BLUE_BG, COLOR.BLUE, range),
    textRule(REVIEW_STATUS.RESOLVED, COLOR.BLUE_BG, COLOR.BLUE, range)
  ];
  sheet.setConditionalFormatRules(rules);
}

function textRule(text, background, font, range) {
  return SpreadsheetApp.newConditionalFormatRule()
    .whenTextEqualTo(text)
    .setBackground(background)
    .setFontColor(font)
    .setBold(true)
    .setRanges([range])
    .build();
}

function paintEmployeeColumns() {
  var sheet = getSheet(SHEETS.EMPLOYEE);
  var rows = 40;
  var systemColumns = [EMP_COL.TASK_ID, EMP_COL.TASK_NAME, EMP_COL.EMPLOYEE, EMP_COL.FREQUENCY, EMP_COL.CYCLE, EMP_COL.DUE, EMP_COL.COMPLETED_BY, EMP_COL.COMPLETED_AT, EMP_COL.MGR_REVIEW, EMP_COL.MGR_COMMENTS, EMP_COL.NEXT_DUE];
  for (var s = 0; s < systemColumns.length; s++) {
    rangeOf(sheet, LAYOUT.EMP_DATA, systemColumns[s], rows, 1).setBackground(COLOR.SYSTEM);
  }
  rangeOf(sheet, LAYOUT.EMP_DATA, EMP_COL.STATUS, rows, 1).setBackground(COLOR.INPUT);
  rangeOf(sheet, LAYOUT.EMP_DATA, EMP_COL.TICKET, rows, 1).setBackground(COLOR.INPUT);
  rangeOf(sheet, LAYOUT.EMP_DATA, EMP_COL.PROOF, rows, 1).setBackground(COLOR.INPUT);
  rangeOf(sheet, LAYOUT.EMP_DATA, EMP_COL.PROOF, rows, 1).setWrap(true);
}

function setupProtections() {
  clearSheetProtections(getSheet(SHEETS.EMPLOYEE));
  clearSheetProtections(getSheet(SHEETS.COMPLETION));
  clearSheetProtections(getSheet(SHEETS.NOTICE));
  clearSheetProtections(getSheet(SHEETS.SYSTEM_LOG));
  clearSheetProtections(getSheet(SHEETS.CONFIG));
  clearSheetProtections(getSheet(SHEETS.REVIEW));
  protectColumns(getSheet(SHEETS.EMPLOYEE), LAYOUT.EMP_HEADER, 1, 1, EMP_HEADERS.length, 'Allo Innovare header');
  var employeeLocks = [EMP_COL.TASK_ID, EMP_COL.TASK_NAME, EMP_COL.EMPLOYEE, EMP_COL.FREQUENCY, EMP_COL.CYCLE, EMP_COL.DUE, EMP_COL.COMPLETED_BY, EMP_COL.COMPLETED_AT, EMP_COL.MGR_REVIEW, EMP_COL.MGR_COMMENTS, EMP_COL.NEXT_DUE];
  for (var i = 0; i < employeeLocks.length; i++) {
    protectColumns(getSheet(SHEETS.EMPLOYEE), LAYOUT.EMP_DATA, employeeLocks[i], 400, 1, 'Allo Innovare employee column ' + employeeLocks[i]);
  }
  protectColumns(getSheet(SHEETS.COMPLETION), 1, 1, 400, COMP_HEADERS.length, 'Allo Innovare completion history');
  protectColumns(getSheet(SHEETS.NOTICE), 1, 1, 400, NOTICE_HEADERS.length, 'Allo Innovare notification history');
  protectColumns(getSheet(SHEETS.SYSTEM_LOG), 1, 1, 400, LOG_HEADERS.length, 'Allo Innovare system log');
  protectColumns(getSheet(SHEETS.CONFIG), LAYOUT.CONFIG_DATA, CONFIG_COL.KEY, 40, 1, 'Allo Innovare setting name');
  protectColumns(getSheet(SHEETS.CONFIG), LAYOUT.CONFIG_DATA, CONFIG_COL.DESCRIPTION, 40, 1, 'Allo Innovare setting description');
  var reviewLocks = [REVIEW_COL.ALERT_ID, REVIEW_COL.TASK_ID, REVIEW_COL.EMPLOYEE, REVIEW_COL.TASK_NAME, REVIEW_COL.ALERT_DATE, REVIEW_COL.REASON, REVIEW_COL.ACK_AT, REVIEW_COL.CYCLE, REVIEW_COL.NOTICE_KEY, REVIEW_COL.ALERT_SENT_AT, REVIEW_COL.ESCALATED_AT, REVIEW_COL.ACK_BY, REVIEW_COL.CYCLE_STATE];
  for (var r = 0; r < reviewLocks.length; r++) {
    protectColumns(getSheet(SHEETS.REVIEW), LAYOUT.REVIEW_DATA, reviewLocks[r], 400, 1, 'Allo Innovare review column ' + reviewLocks[r]);
  }
}

function clearSheetProtections(sheet) {
  var protections = [];
  try {
    protections = sheet.getProtections(SpreadsheetApp.ProtectionType.RANGE);
  } catch (error) {
    protections = [];
  }
  for (var i = 0; i < protections.length; i++) {
    var description = String(protections[i].getDescription() || '');
    if (description.indexOf('Allo Innovare') === 0) {
      try {
        protections[i].remove();
      } catch (removeError) {
        Logger.log(removeError);
      }
    }
  }
}

function protectColumns(sheet, row, column, numRows, numColumns, description) {
  var range = rangeOf(sheet, row, column, numRows, numColumns);
  try {
    var protection = range.protect();
    protection.setDescription(description);
    protection.setWarningOnly(false);
    var me = Session.getEffectiveUser();
    protection.addEditor(me);
    var editors = protection.getEditors();
    var others = [];
    for (var i = 0; i < editors.length; i++) {
      if (!editors[i].getEmail || editors[i].getEmail() !== me.getEmail()) others.push(editors[i]);
    }
    if (others.length) protection.removeEditors(others);
    try {
      if (protection.canDomainEdit()) protection.setDomainEdit(false);
    } catch (domainError) {
      Logger.log(domainError);
    }
  } catch (error) {
    try {
      var fallback = range.protect();
      fallback.setDescription(description);
      fallback.setWarningOnly(true);
      logWarn('protect', description + ' fell back to a warning: ' + error);
    } catch (second) {
      logWarn('protect', second);
    }
  }
}
