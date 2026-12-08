/**
 * Allo Innovare — shared constants, configuration, dates, and sheet helpers.
 *
 * Apps Script V8 keeps top-level let/const inside the file that declares them.
 * Cross-file values are declared with var, and cross-file entry points are
 * function declarations, so every file in this project can call them.
 */

var ALLO_VERSION = '1.0.0';

var SHEETS = {
  EMPLOYEE: 'Employee Tasks',
  MASTER: 'Task Master',
  COMPLETION: 'Completion Log',
  DASHBOARD: 'Manager Dashboard',
  REVIEW: 'Manager Review',
  CONFIG: 'Configuration',
  NOTICE: 'Notification Log',
  SYSTEM_LOG: 'System Log',
  TESTS: 'Test Results'
};

var SHEET_ORDER = [
  SHEETS.EMPLOYEE,
  SHEETS.MASTER,
  SHEETS.COMPLETION,
  SHEETS.DASHBOARD,
  SHEETS.REVIEW,
  SHEETS.CONFIG,
  SHEETS.NOTICE,
  SHEETS.SYSTEM_LOG,
  SHEETS.TESTS
];

var LAYOUT = {
  EMP_HEADER: 5,
  EMP_DATA: 6,
  MASTER_HEADER: 2,
  MASTER_DATA: 3,
  COMP_HEADER: 2,
  COMP_DATA: 3,
  REVIEW_HEADER: 3,
  REVIEW_DATA: 4,
  CONFIG_HEADER: 2,
  CONFIG_DATA: 3,
  NOTICE_HEADER: 2,
  NOTICE_DATA: 3,
  LOG_HEADER: 2,
  LOG_DATA: 3,
  TEST_HEADER: 2,
  TEST_DATA: 3
};

var COLOR = {
  NAVY: '#0B3A5B',
  TEAL: '#1F6F8B',
  WHITE: '#FFFFFF',
  INK: '#1C2833',
  MUTED: '#5C6B73',
  PAPER: '#F4F7FA',
  INPUT: '#FFFDF6',
  SYSTEM: '#EEF3F7',
  LINE: '#D6DEE6',
  GREEN: '#1E7F4F',
  GREEN_BG: '#E5F6EC',
  YELLOW: '#8A6A12',
  YELLOW_BG: '#FFF6D8',
  RED: '#C0392B',
  RED_BG: '#FDECEA',
  BLUE: '#1A5276',
  BLUE_BG: '#E8F1FA',
  DARK_RED: '#7B1E1E',
  DARK_RED_BG: '#F8E6E6',
  AMBER_BG: '#FBF3E4',
  CARD: '#EAF2F7'
};

var TASK_STATUS = {
  PENDING: 'Pending',
  OVERDUE: 'Overdue',
  COMPLETED: 'Completed',
  INACTIVE: 'Inactive'
};

var REVIEW_STATUS = {
  PENDING: 'Pending Review',
  ACKNOWLEDGED: 'Acknowledged',
  ACTION: 'Action Required',
  RESOLVED: 'Resolved'
};

var ESCALATION_STATUS = {
  NONE: 'Not escalated',
  MONITORING: 'Monitoring',
  REVIEW: 'Escalation Review',
  ESCALATED: 'Escalated',
  CANCELLED: 'Cancelled'
};

var NOTICE_TYPE = {
  MANAGER: 'MANAGER_ALERT',
  LEADERSHIP: 'LEADERSHIP_ESCALATION'
};

var FREQUENCY_DAYS = {
  'Daily': 1,
  'Every 7 days': 7,
  'Every 15 days': 15,
  'Every 30 days': 30
};

var EMP_COLUMNS = [
  { key: 'TASK_ID', header: 'Task ID' },
  { key: 'TASK_NAME', header: 'Task Name' },
  { key: 'EMPLOYEE', header: 'Assigned Employee' },
  { key: 'FREQUENCY', header: 'Frequency' },
  { key: 'CYCLE', header: 'Current Cycle' },
  { key: 'DUE', header: 'Due Date' },
  { key: 'STATUS', header: 'Task Status' },
  { key: 'TICKET', header: 'Ticket ID' },
  { key: 'PROOF', header: 'Completion Proof / Update' },
  { key: 'COMPLETED_BY', header: 'Completed By' },
  { key: 'COMPLETED_AT', header: 'Completion Date & Time' },
  { key: 'MGR_REVIEW', header: 'Manager Review Status' },
  { key: 'MGR_COMMENTS', header: 'Manager Comments' },
  { key: 'NEXT_DUE', header: 'Next Due Date' }
];

var MASTER_COLUMNS = [
  { key: 'TASK_ID', header: 'Task ID' },
  { key: 'TASK_NAME', header: 'Task Name' },
  { key: 'EMPLOYEE', header: 'Assigned Employee' },
  { key: 'FREQUENCY_TYPE', header: 'Frequency Type' },
  { key: 'FREQUENCY_DAYS', header: 'Frequency Days' },
  { key: 'DESCRIPTION', header: 'Task Description' },
  { key: 'EXPECTED', header: 'Expected Completion' },
  { key: 'REQUIRES_TICKET', header: 'Requires Ticket' },
  { key: 'DUE_TIME', header: 'Due Time' },
  { key: 'ACTIVE', header: 'Active Status' },
  { key: 'CREATED', header: 'Created Date' }
];

var COMP_COLUMNS = [
  { key: 'COMPLETION_ID', header: 'Completion ID' },
  { key: 'TASK_ID', header: 'Task ID' },
  { key: 'TASK_NAME', header: 'Task Name' },
  { key: 'EMPLOYEE', header: 'Employee' },
  { key: 'CYCLE', header: 'Cycle Number' },
  { key: 'COMPLETED_AT', header: 'Completion Date & Time' },
  { key: 'TICKET', header: 'Ticket ID' },
  { key: 'PROOF', header: 'Proof / Update' },
  { key: 'PREVIOUS_DUE', header: 'Previous Due Date' },
  { key: 'NEXT_DUE', header: 'Next Due Date' },
  { key: 'STATUS', header: 'Completion Status' },
  { key: 'RECORDED_BY', header: 'Recorded By' }
];

var REVIEW_COLUMNS = [
  { key: 'ALERT_ID', header: 'Alert ID' },
  { key: 'TASK_ID', header: 'Task ID' },
  { key: 'EMPLOYEE', header: 'Employee' },
  { key: 'TASK_NAME', header: 'Task Name' },
  { key: 'ALERT_DATE', header: 'Alert Date' },
  { key: 'REASON', header: 'Alert Reason' },
  { key: 'REVIEW_STATUS', header: 'Manager Review Status' },
  { key: 'ACK_AT', header: 'Manager Acknowledgement Date' },
  { key: 'COMMENTS', header: 'Manager Comments' },
  { key: 'ESCALATION', header: 'Escalation Status' },
  { key: 'CYCLE', header: 'Cycle Number' },
  { key: 'NOTICE_KEY', header: 'Notification Key' },
  { key: 'ALERT_SENT_AT', header: 'Manager Alert Sent At' },
  { key: 'ESCALATED_AT', header: 'Leadership Escalated At' },
  { key: 'ACK_BY', header: 'Acknowledged By' },
  { key: 'CYCLE_STATE', header: 'Cycle State' }
];

var CONFIG_COLUMNS = [
  { key: 'KEY', header: 'Setting' },
  { key: 'VALUE', header: 'Value' },
  { key: 'DESCRIPTION', header: 'Description' }
];

var NOTICE_COLUMNS = [
  { key: 'ID', header: 'Notification ID' },
  { key: 'KEY', header: 'Notification Key' },
  { key: 'TYPE', header: 'Type' },
  { key: 'TASK_ID', header: 'Task ID' },
  { key: 'CYCLE', header: 'Cycle Number' },
  { key: 'RECIPIENT', header: 'Recipient' },
  { key: 'SUBJECT', header: 'Subject' },
  { key: 'BODY', header: 'Body' },
  { key: 'SENT_AT', header: 'Sent At' },
  { key: 'MODE', header: 'Delivery Mode' },
  { key: 'STATUS', header: 'Status' }
];

var LOG_COLUMNS = [
  { key: 'TIMESTAMP', header: 'Timestamp' },
  { key: 'LEVEL', header: 'Level' },
  { key: 'CONTEXT', header: 'Context' },
  { key: 'MESSAGE', header: 'Message' }
];

var TEST_COLUMNS = [
  { key: 'ID', header: 'Test ID' },
  { key: 'SCENARIO', header: 'Test Scenario' },
  { key: 'DATA', header: 'Test Data' },
  { key: 'EXPECTED', header: 'Expected Result' },
  { key: 'ACTUAL', header: 'Actual Result' },
  { key: 'PASS', header: 'Pass/Fail' },
  { key: 'EXECUTED', header: 'Execution Date' },
  { key: 'REMARKS', header: 'Remarks' }
];

var EMP_HEADERS = headersOf(EMP_COLUMNS);
var MASTER_HEADERS = headersOf(MASTER_COLUMNS);
var COMP_HEADERS = headersOf(COMP_COLUMNS);
var REVIEW_HEADERS = headersOf(REVIEW_COLUMNS);
var CONFIG_HEADERS = headersOf(CONFIG_COLUMNS);
var NOTICE_HEADERS = headersOf(NOTICE_COLUMNS);
var LOG_HEADERS = headersOf(LOG_COLUMNS);
var TEST_HEADERS = headersOf(TEST_COLUMNS);

var EMP_COL = columnMap(EMP_COLUMNS);
var MASTER_COL = columnMap(MASTER_COLUMNS);
var COMP_COL = columnMap(COMP_COLUMNS);
var REVIEW_COL = columnMap(REVIEW_COLUMNS);
var CONFIG_COL = columnMap(CONFIG_COLUMNS);
var NOTICE_COL = columnMap(NOTICE_COLUMNS);
var LOG_COL = columnMap(LOG_COLUMNS);
var TEST_COL = columnMap(TEST_COLUMNS);

var DEFAULT_CONFIG = [
  ['Manager Email', 'manager@example.com', 'Inbox for same-day pending-task alerts. Replace this placeholder before live use. Do not put a personal address in source code.'],
  ['Leadership Email', 'leadership@example.com', 'Inbox for unresolved-task escalations. Replace this placeholder before live use.'],
  ['Organization Name', 'Allo Innovare', 'Used in the dashboard heading and the email signature.'],
  ['Time Zone', 'Asia/Kolkata', 'IANA time zone for due dates, business hours, and the daily trigger. Set this before real due dates are entered.'],
  ['Daily Task Cutoff Time', '17:00', 'Due time for daily tasks, 24-hour HH:mm. The manager alert is this time plus the alert delay.'],
  ['Manager Alert Delay', 15, 'Minutes after the due time before the single manager alert for that cycle is sent.'],
  ['Manager Acknowledgement SLA', 4, 'Business hours after the manager alert before the row is flagged Escalation Review. This flag does not send another email.'],
  ['Leadership Escalation SLA', 24, 'Elapsed hours after the due time before one leadership escalation email is sent, if the cycle is still open.'],
  ['Notification Mode', 'TEST', 'TEST writes emails to Notification Log and does not send them. LIVE sends real email through MailApp.'],
  ['Notifications Enabled', 'TRUE', 'FALSE pauses manager and leadership emails. Scheduling and completion continue.'],
  ['Business Hours Start', '09:00', 'Start of the manager acknowledgement window, 24-hour HH:mm.'],
  ['Business Hours End', '18:00', 'End of the manager acknowledgement window, 24-hour HH:mm. The end minute is not itself a business minute.'],
  ['Weekend Days', 'Saturday,Sunday', 'Comma-separated weekdays excluded from the acknowledgement SLA.'],
  ['Recurrence Anchor', 'COMPLETION_DATE', 'The next due date is the completion calendar date plus the frequency, at the task due time.'],
  ['Allow Test Reset', 'TRUE', 'FALSE blocks assignment tests, demos, and demo reset so a live completion history cannot be wiped from the menu.'],
  ['Test Now', '', 'ISO timestamp used by tests and demos, for example 2026-12-01T17:20:00+05:30. Leave blank in live operation.']
];

var TRIGGER_HANDLERS = ['runHourlyAutomation', 'runDailyAutomation', 'handleEdit'];

var _configCache = null;
var _lockDepth = 0;

function headersOf(columns) {
  var headers = [];
  for (var i = 0; i < columns.length; i++) headers.push(columns[i].header);
  return headers;
}

function columnMap(columns) {
  var map = {};
  for (var i = 0; i < columns.length; i++) map[columns[i].key] = i + 1;
  return map;
}

function getSpreadsheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    throw new Error('No active spreadsheet. Bind this project to a Google Sheet via Extensions → Apps Script, then run setupSpreadsheet.');
  }
  return ss;
}

function getSheet(name) {
  var sheet = getSpreadsheet().getSheetByName(name);
  if (!sheet) throw new Error('Sheet not found: ' + name + '. Run setupSpreadsheet() first.');
  return sheet;
}

function rangeOf(sheet, row, column, numRows, numColumns) {
  return sheet.getRange(row, column, numRows, numColumns);
}

function writeBlock(sheet, row, column, matrix) {
  if (!matrix || !matrix.length) return;
  var width = matrix[0].length;
  for (var i = 0; i < matrix.length; i++) {
    if (matrix[i].length !== width) throw new Error('Cannot write a jagged block at row offset ' + i);
  }
  rangeOf(sheet, row, column, matrix.length, width).setValues(matrix);
}

function appendRows(sheet, matrix) {
  if (!matrix || !matrix.length) return;
  writeBlock(sheet, sheet.getLastRow() + 1, 1, matrix);
}

function clearDataRows(sheet, dataStart, numColumns) {
  var last = sheet.getLastRow();
  if (last < dataStart) return;
  var range = rangeOf(sheet, dataStart, 1, last - dataStart + 1, numColumns);
  range.clearContent();
  range.clearNote();
}

function readObjects(sheet, headerRow) {
  var lastRow = sheet.getLastRow();
  var lastCol = Math.max(sheet.getLastColumn(), 1);
  if (lastRow < headerRow) return [];
  var headers = rangeOf(sheet, headerRow, 1, 1, lastCol).getValues()[0];
  if (lastRow === headerRow) return [];
  var values = rangeOf(sheet, headerRow + 1, 1, lastRow - headerRow, lastCol).getValues();
  var rows = [];
  for (var i = 0; i < values.length; i++) {
    if (!rowHasValue(values[i])) continue;
    var obj = { _row: headerRow + 1 + i };
    for (var c = 0; c < headers.length; c++) {
      var header = String(headers[c] || '');
      if (header) obj[header] = values[i][c];
    }
    rows.push(obj);
  }
  return rows;
}

function rowHasValue(values) {
  for (var i = 0; i < values.length; i++) {
    if (values[i] !== '' && values[i] != null) return true;
  }
  return false;
}

function blankRow(length) {
  var row = [];
  for (var i = 0; i < length; i++) row.push('');
  return row;
}

function withLock(fn, waitMs) {
  var lock = LockService.getScriptLock();
  var top = _lockDepth === 0;
  if (top) lock.waitLock(waitMs || 30000);
  _lockDepth++;
  try {
    return fn();
  } finally {
    _lockDepth--;
    if (top) lock.releaseLock();
  }
}

function clearConfigCache() {
  _configCache = null;
}

function getAllConfig() {
  if (_configCache) return _configCache;
  var map = {};
  for (var i = 0; i < DEFAULT_CONFIG.length; i++) map[DEFAULT_CONFIG[i][0]] = DEFAULT_CONFIG[i][1];
  var ss = null;
  try {
    ss = SpreadsheetApp.getActiveSpreadsheet();
  } catch (e) {
    ss = null;
  }
  var sheet = ss ? ss.getSheetByName(SHEETS.CONFIG) : null;
  if (sheet && sheet.getLastRow() >= LAYOUT.CONFIG_DATA) {
    var rows = readObjects(sheet, LAYOUT.CONFIG_HEADER);
    for (var r = 0; r < rows.length; r++) {
      var key = String(rows[r]['Setting'] || '').trim();
      if (!key) continue;
      var value = rows[r]['Value'];
      if (key === 'Test Now' || (value !== '' && value != null)) map[key] = value;
      if (key === 'Test Now' && (value === '' || value == null)) map[key] = '';
    }
  }
  _configCache = map;
  return map;
}

function getConfig(key) {
  var map = getAllConfig();
  return map[key];
}

function getConfigNumber(key, fallback) {
  var value = Number(getConfig(key));
  return isFinite(value) ? value : fallback;
}

function setConfig(key, value) {
  var sheet = getSheet(SHEETS.CONFIG);
  var rows = readObjects(sheet, LAYOUT.CONFIG_HEADER);
  var stored = key === 'Test Now' ? textTimestamp(value) : value;
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i]['Setting'] || '').trim() === key) {
      var cell = rangeOf(sheet, rows[i]._row, CONFIG_COL.VALUE, 1, 1);
      if (key === 'Test Now') {
        cell.setNumberFormat('@');
        cell.setValue(stored ? "'" + stored : '');
      } else {
        cell.setValue(stored);
      }
      clearConfigCache();
      return;
    }
  }
  appendRows(sheet, [[key, stored, '']]);
  clearConfigCache();
}

function getTimeZone() {
  var configured = String(getConfig('Time Zone') || '').trim();
  if (configured) return configured;
  try {
    var scriptZone = Session.getScriptTimeZone();
    if (scriptZone) return scriptZone;
  } catch (e) {
    Logger.log(e);
  }
  return 'Asia/Kolkata';
}

function notificationsEnabled() {
  return asBool(getConfig('Notifications Enabled'));
}

function isTestMode() {
  return String(getConfig('Notification Mode') || 'TEST').trim().toUpperCase() !== 'LIVE';
}

function testsAllowed() {
  return asBool(getConfig('Allow Test Reset'));
}

function now() {
  var override = getConfig('Test Now');
  if (override) {
    var simulated = toDate(override);
    if (simulated) return simulated;
  }
  return new Date();
}

function realNow() {
  return new Date();
}

function isDate(value) {
  return Object.prototype.toString.call(value) === '[object Date]' && !isNaN(value.getTime());
}

function toDate(value) {
  if (value == null || value === '') return null;
  if (isDate(value)) return value;
  if (typeof value === 'number' && isFinite(value)) {
    if (Math.abs(value) >= 100000000000) return new Date(value);
    return sheetsSerialToDate(value);
  }
  var text = String(value).trim();
  if (text.charAt(0) === "'") text = text.substring(1).trim();
  var parsed = new Date(text);
  if (isNaN(parsed.getTime())) return null;
  return parsed;
}

function sheetsSerialToDate(serial) {
  var utcWall = new Date(Date.UTC(1899, 11, 30) + Math.round(Number(serial) * 86400000));
  return zonedTimeToUtc(
    utcWall.getUTCFullYear(),
    utcWall.getUTCMonth() + 1,
    utcWall.getUTCDate(),
    utcWall.getUTCHours(),
    utcWall.getUTCMinutes(),
    utcWall.getUTCSeconds(),
    getTimeZone()
  );
}

function textTimestamp(value) {
  if (value == null || value === '') return '';
  var date = isDate(value) ? value : new Date(value);
  if (isNaN(date.getTime())) return String(value);
  return zonedTimestamp(date);
}

function zonedTimestamp(date) {
  var zone = getTimeZone();
  var stamp = Utilities.formatDate(date, zone, 'yyyy-MM-dd HH:mm:ss').replace(' ', 'T');
  return stamp + zoneOffsetSuffix(date, zone);
}

function zoneOffsetSuffix(date, zone) {
  var utc = Utilities.formatDate(date, 'UTC', 'yyyy-MM-dd HH:mm:ss');
  var local = Utilities.formatDate(date, zone, 'yyyy-MM-dd HH:mm:ss');
  var minutes = Math.round((Date.parse(local.replace(' ', 'T') + 'Z') - Date.parse(utc.replace(' ', 'T') + 'Z')) / 60000);
  var sign = minutes < 0 ? '-' : '+';
  var abs = Math.abs(minutes);
  var hours = Math.floor(abs / 60);
  var mins = abs % 60;
  return sign + (hours < 10 ? '0' : '') + hours + ':' + (mins < 10 ? '0' : '') + mins;
}

function asText(value) {
  if (value == null || value === '') return '';
  if (isDate(value)) return '';
  var text = String(value).trim();
  if (text.charAt(0) === "'") text = text.substring(1).trim();
  return text;
}

function asStoredText(value) {
  var text = String(value == null ? '' : value).trim();
  if (!text) return '';
  var first = text.charAt(0);
  if (first === '=' || first === '+' || first === '@') return "'" + text;
  return text;
}

function asBool(value) {
  if (value === true) return true;
  if (value === false) return false;
  var text = String(value == null ? '' : value).trim().toUpperCase();
  return text === 'TRUE' || text === 'YES' || text === 'Y' || text === '1';
}

function isActiveStatus(value) {
  if (value === true) return true;
  var text = String(value == null ? '' : value).trim().toUpperCase();
  return text === 'ACTIVE' || text === 'TRUE' || text === 'YES';
}

function isOpenStatus(status) {
  return status === TASK_STATUS.PENDING || status === TASK_STATUS.OVERDUE;
}

function pad2(value) {
  var number = Number(value);
  return (number < 10 ? '0' : '') + number;
}

function formatPattern(date, pattern) {
  var value = toDate(date);
  if (!value) return '';
  return Utilities.formatDate(value, getTimeZone(), pattern);
}

function formatDateTime(date) {
  var value = toDate(date);
  if (!value) return '';
  return formatPattern(value, 'dd MMM yyyy, HH:mm') + ' (' + getTimeZone() + ')';
}

function formatMinute(date) {
  return formatPattern(date, 'yyyy-MM-dd HH:mm');
}

/**
 * Builds the UTC instant for a wall-clock time in an IANA time zone.
 * A second pass corrects the rare instant that falls in a DST gap or overlap.
 */
function zonedTimeToUtc(year, month, day, hour, minute, second, timeZone) {
  var desired = Date.UTC(year, month - 1, day, hour, minute, second || 0);
  function offsetAt(instantMs) {
    var shown = Utilities.formatDate(new Date(instantMs), timeZone, 'yyyy-MM-dd HH:mm:ss');
    var parts = shown.split(/[- :]/);
    var shownAsUtc = Date.UTC(+parts[0], +parts[1] - 1, +parts[2], +parts[3], +parts[4], +parts[5]);
    return shownAsUtc - instantMs;
  }
  var instant = desired - offsetAt(desired);
  var corrected = desired - offsetAt(instant);
  return new Date(corrected);
}

function calendarParts(date, timeZone) {
  var value = toDate(date);
  return {
    year: Number(Utilities.formatDate(value, timeZone, 'yyyy')),
    month: Number(Utilities.formatDate(value, timeZone, 'MM')),
    day: Number(Utilities.formatDate(value, timeZone, 'dd')),
    hour: Number(Utilities.formatDate(value, timeZone, 'HH')),
    minute: Number(Utilities.formatDate(value, timeZone, 'mm')),
    second: Number(Utilities.formatDate(value, timeZone, 'ss'))
  };
}

/**
 * Adds calendar days in the time zone and keeps the wall-clock time.
 * Month lengths and leap days come from the calendar, not from 24-hour chunks,
 * so a daylight-saving transition cannot skip or repeat a due date.
 */
function addCalendarDays(date, days, timeZone) {
  var zone = timeZone || getTimeZone();
  var parts = calendarParts(date, zone);
  var shifted = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + Number(days)));
  return zonedTimeToUtc(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth() + 1,
    shifted.getUTCDate(),
    parts.hour,
    parts.minute,
    parts.second,
    zone
  );
}

function weekdayIndex(date, timeZone) {
  var parts = calendarParts(date, timeZone || getTimeZone());
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay();
}

function parseClock(value) {
  if (value == null || value === '') return null;
  if (isDate(value)) {
    var parts = calendarParts(value, getTimeZone());
    return { hour: parts.hour, minute: parts.minute };
  }
  var match = /^(\d{1,2}):(\d{2})/.exec(String(value).trim());
  if (!match) return null;
  var hour = Number(match[1]);
  var minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return { hour: hour, minute: minute };
}

function weekendIndexes() {
  var names = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };
  var source = String(getConfig('Weekend Days') || 'Saturday,Sunday').split(',');
  var indexes = [];
  for (var i = 0; i < source.length; i++) {
    var index = names[source[i].trim().toLowerCase()];
    if (index != null) indexes.push(index);
  }
  return indexes.length ? indexes : [0, 6];
}

function businessOptions() {
  var start = parseClock(getConfig('Business Hours Start')) || { hour: 9, minute: 0 };
  var end = parseClock(getConfig('Business Hours End')) || { hour: 18, minute: 0 };
  return {
    timeZone: getTimeZone(),
    startH: start.hour,
    startM: start.minute,
    endH: end.hour,
    endM: end.minute,
    weekends: weekendIndexes()
  };
}

function isWeekend(date, options) {
  var day = weekdayIndex(date, options.timeZone);
  for (var i = 0; i < options.weekends.length; i++) {
    if (options.weekends[i] === day) return true;
  }
  return false;
}

function minutesOfDay(date, timeZone) {
  var parts = calendarParts(date, timeZone);
  return parts.hour * 60 + parts.minute;
}

function isBusinessMoment(date, options) {
  if (isWeekend(date, options)) return false;
  var minute = minutesOfDay(date, options.timeZone);
  var start = options.startH * 60 + options.startM;
  var end = options.endH * 60 + options.endM;
  return minute >= start && minute < end;
}

function startOfBusinessDay(date, options) {
  var parts = calendarParts(date, options.timeZone);
  return zonedTimeToUtc(parts.year, parts.month, parts.day, options.startH, options.startM, 0, options.timeZone);
}

function nextBusinessOpen(date, options) {
  var opening = startOfBusinessDay(date, options);
  var cursor = (!isWeekend(date, options) && date.getTime() < opening.getTime())
    ? opening
    : addCalendarDays(opening, 1, options.timeZone);
  var guard = 0;
  while (isWeekend(cursor, options) && guard < 14) {
    cursor = addCalendarDays(cursor, 1, options.timeZone);
    guard++;
  }
  return cursor;
}

/**
 * Adds business hours, skipping the configured weekends and closed hours.
 * An alert that lands after closing starts counting at the next opening.
 */
function addBusinessHours(start, hours, options) {
  var opts = options || businessOptions();
  var remaining = Number(hours) * 3600000;
  if (!(remaining > 0)) return toDate(start);
  var cursor = toDate(start);
  if (!isBusinessMoment(cursor, opts)) cursor = nextBusinessOpen(cursor, opts);
  var guard = 0;
  while (remaining > 0 && guard < 40) {
    guard++;
    if (!isBusinessMoment(cursor, opts)) {
      cursor = nextBusinessOpen(cursor, opts);
      continue;
    }
    var parts = calendarParts(cursor, opts.timeZone);
    var close = zonedTimeToUtc(parts.year, parts.month, parts.day, opts.endH, opts.endM, 0, opts.timeZone);
    var available = close.getTime() - cursor.getTime();
    if (available <= 0) {
      cursor = nextBusinessOpen(close, opts);
      continue;
    }
    if (available >= remaining) return new Date(cursor.getTime() + remaining);
    remaining -= available;
    cursor = nextBusinessOpen(close, opts);
  }
  return cursor;
}

function formatDuration(milliseconds) {
  if (!(milliseconds > 0)) return '—';
  var minutes = Math.floor(milliseconds / 60000);
  var days = Math.floor(minutes / (60 * 24));
  var hours = Math.floor((minutes - days * 24 * 60) / 60);
  var remainder = minutes % 60;
  if (days > 0) return days + 'd ' + hours + 'h';
  if (hours > 0) return hours + 'h ' + remainder + 'm';
  return Math.max(remainder, 1) + 'm';
}

function hoursBetween(start, end) {
  var from = toDate(start);
  var to = toDate(end);
  if (!from || !to) return 0;
  var hours = (to.getTime() - from.getTime()) / 3600000;
  if (hours < 0) return 0;
  return Math.round(hours * 10) / 10;
}

function nextSequentialId(existingIds, prefix, width) {
  var max = 0;
  var pattern = new RegExp('^' + prefix + '(\\d+)$');
  for (var i = 0; i < existingIds.length; i++) {
    var match = pattern.exec(String(existingIds[i] || ''));
    if (match) max = Math.max(max, Number(match[1]));
  }
  var number = String(max + 1);
  while (number.length < width) number = '0' + number;
  return prefix + number;
}

function notificationKey(taskId, cycle, type) {
  return String(taskId) + '|' + String(cycle) + '|' + type;
}

function currentUserEmail() {
  try {
    var active = Session.getActiveUser().getEmail();
    if (active) return active;
  } catch (e) {
    Logger.log(e);
  }
  try {
    return Session.getEffectiveUser().getEmail() || '';
  } catch (e2) {
    return '';
  }
}

function toast(message) {
  try {
    getSpreadsheet().toast(String(message), 'Allo Innovare', 8);
  } catch (e) {
    Logger.log(message);
  }
}

function appendSystemLog(level, context, message) {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss ? ss.getSheetByName(SHEETS.SYSTEM_LOG) : null;
    var text = String(message == null ? '' : message);
    if (text.length > 5000) text = text.substring(0, 5000);
    if (!sheet || sheet.getLastRow() < LAYOUT.LOG_HEADER) {
      Logger.log(level + ' [' + context + '] ' + text);
      return;
    }
    appendRows(sheet, [[now(), level, asStoredText(context), asStoredText(text)]]);
  } catch (e) {
    Logger.log('System log failed: ' + e);
  }
}

function logInfo(context, message) {
  Logger.log('INFO [' + context + '] ' + message);
  appendSystemLog('INFO', context, message);
}

function logWarn(context, message) {
  Logger.log('WARN [' + context + '] ' + message);
  appendSystemLog('WARN', context, message);
}

function logError(context, error) {
  var message = error && error.stack ? String(error.stack) : String(error);
  Logger.log('ERROR [' + context + '] ' + message);
  appendSystemLog('ERROR', context, message);
}

function isPlaceholderEmail(email) {
  var value = String(email || '').trim().toLowerCase();
  if (!value || value.indexOf('@') === -1) return true;
  if (value.indexOf('@example.com') !== -1) return true;
  if (value.indexOf('@example.org') !== -1) return true;
  if (value.indexOf('your-') === 0) return true;
  return false;
}

function statusColor(status) {
  if (status === TASK_STATUS.COMPLETED) return { bg: COLOR.GREEN_BG, font: COLOR.GREEN };
  if (status === TASK_STATUS.OVERDUE) return { bg: COLOR.RED_BG, font: COLOR.RED };
  if (status === TASK_STATUS.PENDING) return { bg: COLOR.YELLOW_BG, font: COLOR.YELLOW };
  if (status === REVIEW_STATUS.PENDING || status === REVIEW_STATUS.ACKNOWLEDGED || status === REVIEW_STATUS.ACTION) {
    return { bg: COLOR.BLUE_BG, font: COLOR.BLUE };
  }
  if (status === ESCALATION_STATUS.ESCALATED || status === ESCALATION_STATUS.REVIEW) {
    return { bg: COLOR.DARK_RED_BG, font: COLOR.DARK_RED };
  }
  return { bg: COLOR.WHITE, font: COLOR.INK };
}

function organizationName() {
  return String(getConfig('Organization Name') || 'Allo Innovare');
}
