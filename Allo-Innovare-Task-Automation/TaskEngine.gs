/**
 * Allo Innovare — task master, the employee operating sheet, and recurrence.
 * A cycle advances only after a completion record exists for that same cycle.
 */

function getMasterTasks() {
  var sheet = getSheet(SHEETS.MASTER);
  var rows = readObjects(sheet, LAYOUT.MASTER_HEADER);
  var tasks = [];
  for (var i = 0; i < rows.length; i++) {
    var task = normalizeMaster(rows[i]);
    if (task.taskId || task.taskName) tasks.push(task);
  }
  return tasks;
}

function getMasterById(taskId) {
  var tasks = getMasterTasks();
  for (var i = 0; i < tasks.length; i++) {
    if (tasks[i].taskId === String(taskId)) return tasks[i];
  }
  return null;
}

function normalizeMaster(obj) {
  return {
    _row: obj._row,
    taskId: asText(obj['Task ID']),
    taskName: asText(obj['Task Name']),
    employee: asText(obj['Assigned Employee']),
    frequencyType: asText(obj['Frequency Type']),
    frequencyDays: obj['Frequency Days'],
    description: asText(obj['Task Description']),
    expected: asText(obj['Expected Completion']),
    requiresTicket: asBool(obj['Requires Ticket']),
    dueTime: obj['Due Time'],
    activeStatus: asText(obj['Active Status']) || 'Active',
    created: obj['Created Date']
  };
}

function isOneTimeTask(master) {
  var type = String(master && master.frequencyType ? master.frequencyType : '').trim().toLowerCase();
  return type === 'one time' || type === 'one-time' || type === 'once';
}

function frequencyDaysOf(master) {
  if (isOneTimeTask(master)) return 0;
  var numeric = Number(master.frequencyDays);
  if (isFinite(numeric) && numeric > 0) return Math.round(numeric);
  return FREQUENCY_DAYS[master.frequencyType] || 0;
}

function dueClock(master) {
  var source = master && master.frequencyType === 'Daily'
    ? getConfig('Daily Task Cutoff Time')
    : master.dueTime;
  return parseClock(source) || parseClock(getConfig('Daily Task Cutoff Time')) || { hour: 17, minute: 0 };
}

function initialDueDate(master) {
  var clock = dueClock(master);
  var parts = calendarParts(now(), getTimeZone());
  return zonedTimeToUtc(parts.year, parts.month, parts.day, clock.hour, clock.minute, 0, getTimeZone());
}

/**
 * Next due date = completion calendar date + frequency days, at the task due time.
 * Adding calendar days handles 31 January + 30 days and 28 February in leap years.
 */
function calculateNextDueDate(anchor, frequencyDays, hour, minute, timeZone) {
  var zone = timeZone || getTimeZone();
  var shifted = addCalendarDays(anchor, frequencyDays, zone);
  var parts = calendarParts(shifted, zone);
  return zonedTimeToUtc(parts.year, parts.month, parts.day, hour, minute, 0, zone);
}

function projectNextDue(dueDate, master) {
  var clock = dueClock(master);
  return calculateNextDueDate(dueDate, frequencyDaysOf(master), clock.hour, clock.minute, getTimeZone());
}

function getEmployeeTasks() {
  var sheet = getSheet(SHEETS.EMPLOYEE);
  var rows = readObjects(sheet, LAYOUT.EMP_HEADER);
  var tasks = [];
  for (var i = 0; i < rows.length; i++) {
    var task = normalizeEmployee(rows[i]);
    if (task.taskId) tasks.push(task);
  }
  return tasks;
}

function normalizeEmployee(obj) {
  return {
    _row: obj._row,
    taskId: asText(obj['Task ID']),
    taskName: asText(obj['Task Name']),
    employee: asText(obj['Assigned Employee']),
    frequency: asText(obj['Frequency']),
    cycle: Number(obj['Current Cycle'] || 0),
    due: toDate(obj['Due Date']),
    status: asText(obj['Task Status']),
    ticketId: asText(obj['Ticket ID']),
    proof: asText(obj['Completion Proof / Update']),
    completedBy: asText(obj['Completed By']),
    completedAt: toDate(obj['Completion Date & Time']),
    managerReview: asText(obj['Manager Review Status']),
    managerComments: asText(obj['Manager Comments']),
    nextDue: toDate(obj['Next Due Date'])
  };
}

function resolveEmployeeTask(taskIdOrRow) {
  var tasks = getEmployeeTasks();
  if (typeof taskIdOrRow === 'number') {
    for (var i = 0; i < tasks.length; i++) {
      if (tasks[i]._row === taskIdOrRow) return tasks[i];
    }
    return null;
  }
  var id = String(taskIdOrRow);
  for (var j = 0; j < tasks.length; j++) {
    if (tasks[j].taskId === id) return tasks[j];
  }
  return null;
}

function syncTasksFromMaster() {
  assignMissingTaskIds();
  fillFrequencyDays();
  var masters = getMasterTasks();
  var tasks = getEmployeeTasks();
  var present = {};
  for (var i = 0; i < tasks.length; i++) present[tasks[i].taskId] = tasks[i];
  var additions = [];
  for (var m = 0; m < masters.length; m++) {
    var master = masters[m];
    if (!master.taskId || !isActiveStatus(master.activeStatus)) continue;
    if (!present[master.taskId]) additions.push(buildEmployeeValues(master, 1, initialDueDate(master), TASK_STATUS.PENDING));
  }
  if (additions.length) appendRows(getSheet(SHEETS.EMPLOYEE), additions);
  refreshTaskDescriptors(masters);
  repairBlankDueDates(masters);
}

function repairBlankDueDates(masters) {
  var byId = {};
  var source = masters || getMasterTasks();
  for (var i = 0; i < source.length; i++) byId[source[i].taskId] = source[i];
  var sheet = getSheet(SHEETS.EMPLOYEE);
  removeSheetFilter(sheet);
  var tasks = getEmployeeTasks();
  for (var t = 0; t < tasks.length; t++) {
    var task = tasks[t];
    if (task.due) continue;
    var master = byId[task.taskId];
    if (!master || !isActiveStatus(master.activeStatus)) continue;
    var due = initialDueDate(master);
    var nextDue = projectNextDue(due, master);
    rangeOf(sheet, task._row, EMP_COL.DUE, 1, 1).setValue(due);
    rangeOf(sheet, task._row, EMP_COL.NEXT_DUE, 1, 1).setValue(nextDue);
    if (isOpenStatus(task.status) && now().getTime() > due.getTime()) {
      rangeOf(sheet, task._row, EMP_COL.STATUS, 1, 1).setValue(TASK_STATUS.OVERDUE);
    }
  }
}

function assignMissingTaskIds() {
  var sheet = getSheet(SHEETS.MASTER);
  var rows = readObjects(sheet, LAYOUT.MASTER_HEADER);
  var ids = [];
  for (var i = 0; i < rows.length; i++) {
    var id = asText(rows[i]['Task ID']);
    if (id) ids.push(id);
  }
  for (var r = 0; r < rows.length; r++) {
    if (asText(rows[r]['Task ID']) || !asText(rows[r]['Task Name'])) continue;
    var assigned = nextSequentialId(ids, 'TSK-', 3);
    ids.push(assigned);
    rangeOf(sheet, rows[r]._row, MASTER_COL.TASK_ID, 1, 1).setValue(assigned);
  }
}

function fillFrequencyDays() {
  var sheet = getSheet(SHEETS.MASTER);
  var rows = readObjects(sheet, LAYOUT.MASTER_HEADER);
  for (var i = 0; i < rows.length; i++) {
    var type = asText(rows[i]['Frequency Type']);
    var days = rows[i]['Frequency Days'];
    if (isOneTimeTask({ frequencyType: type })) {
      if (days !== '' && days != null) rangeOf(sheet, rows[i]._row, MASTER_COL.FREQUENCY_DAYS, 1, 1).setValue('');
      continue;
    }
    if (FREQUENCY_DAYS[type] && (days === '' || days == null)) {
      rangeOf(sheet, rows[i]._row, MASTER_COL.FREQUENCY_DAYS, 1, 1).setValue(FREQUENCY_DAYS[type]);
    }
  }
}

function buildEmployeeValues(master, cycle, due, status) {
  var row = blankRow(EMP_HEADERS.length);
  var nextDue = projectNextDue(due, master);
  row[EMP_COL.TASK_ID - 1] = master.taskId;
  row[EMP_COL.TASK_NAME - 1] = master.taskName;
  row[EMP_COL.EMPLOYEE - 1] = master.employee;
  row[EMP_COL.FREQUENCY - 1] = master.frequencyType;
  row[EMP_COL.CYCLE - 1] = cycle;
  row[EMP_COL.DUE - 1] = due;
  row[EMP_COL.STATUS - 1] = status;
  row[EMP_COL.NEXT_DUE - 1] = nextDue;
  return row;
}

function refreshTaskDescriptors(masters) {
  var byId = {};
  for (var i = 0; i < masters.length; i++) byId[masters[i].taskId] = masters[i];
  var tasks = getEmployeeTasks();
  var sheet = getSheet(SHEETS.EMPLOYEE);
  for (var t = 0; t < tasks.length; t++) {
    var master = byId[tasks[t].taskId];
    if (!master) continue;
    if (tasks[t].taskName !== master.taskName) {
      rangeOf(sheet, tasks[t]._row, EMP_COL.TASK_NAME, 1, 1).setValue(master.taskName);
    }
    if (tasks[t].employee !== master.employee) {
      rangeOf(sheet, tasks[t]._row, EMP_COL.EMPLOYEE, 1, 1).setValue(master.employee);
    }
    if (tasks[t].frequency !== master.frequencyType) {
      rangeOf(sheet, tasks[t]._row, EMP_COL.FREQUENCY, 1, 1).setValue(master.frequencyType);
    }
  }
}

function checkPendingTasks() {
  var sheet = getSheet(SHEETS.EMPLOYEE);
  var tasks = getEmployeeTasks();
  if (!tasks.length) return { updated: 0 };
  var current = now();
  var start = tasks[0]._row;
  var end = tasks[0]._row;
  for (var i = 0; i < tasks.length; i++) {
    start = Math.min(start, tasks[i]._row);
    end = Math.max(end, tasks[i]._row);
  }
  var count = end - start + 1;
  var statuses = rangeOf(sheet, start, EMP_COL.STATUS, count, 1).getValues();
  var backgrounds = [];
  var fonts = [];
  var changed = 0;
  var byRow = {};
  for (var t = 0; t < tasks.length; t++) byRow[tasks[t]._row] = tasks[t];
  for (var row = start; row <= end; row++) {
    var task = byRow[row];
    var status = statuses[row - start][0];
    var background = COLOR.INPUT;
    var font = COLOR.INK;
    if (task && isOpenStatus(task.status) && task.due) {
      var desired = current.getTime() > task.due.getTime() ? TASK_STATUS.OVERDUE : TASK_STATUS.PENDING;
      if (desired !== task.status) {
        statuses[row - start][0] = desired;
        status = desired;
        changed++;
      }
    }
    var paint = statusColor(status);
    backgrounds.push([paint.bg]);
    fonts.push([paint.font]);
  }
  rangeOf(sheet, start, EMP_COL.STATUS, count, 1).setValues(statuses);
  rangeOf(sheet, start, EMP_COL.STATUS, count, 1).setBackgrounds(backgrounds);
  rangeOf(sheet, start, EMP_COL.STATUS, count, 1).setFontColors(fonts);
  return { updated: changed };
}

/**
 * Advances the employee row to the next cycle. Refuses when this cycle has
 * no completion record, and does nothing when the row has already moved on.
 */
function generateNextCycle(task, completionRecord) {
  var current = task || null;
  if (!current || !current.taskId) return { ok: false, reason: 'Task not found.' };
  var record = completionRecord || getCompletion(current.taskId, current.cycle);
  if (!record) return { ok: false, reason: 'No completion recorded for cycle ' + current.cycle + '.' };
  if (Number(current.cycle) !== Number(record.cycle)) {
    return { ok: false, reason: 'Cycle already advanced.' };
  }
  var master = getMasterById(current.taskId);
  if (!master) return { ok: false, reason: 'Task is missing from the Task Master.' };
  if (isOneTimeTask(master)) return closeOneTimeTask(current, record);
  var nextDue = toDate(record.nextDue) || calculateNextDueDate(
    record.completedAt || now(),
    frequencyDaysOf(master),
    dueClock(master).hour,
    dueClock(master).minute,
    getTimeZone()
  );
  var following = projectNextDue(nextDue, master);
  var row = buildEmployeeValues(master, Number(current.cycle) + 1, nextDue, TASK_STATUS.PENDING);
  if (now().getTime() > nextDue.getTime()) row[EMP_COL.STATUS - 1] = TASK_STATUS.OVERDUE;
  row[EMP_COL.NEXT_DUE - 1] = following;
  writeBlock(getSheet(SHEETS.EMPLOYEE), current._row, 1, [row]);
  rangeOf(getSheet(SHEETS.EMPLOYEE), current._row, EMP_COL.STATUS, 1, 1).clearNote();
  return { ok: true, cycle: Number(current.cycle) + 1, due: nextDue, nextDue: following };
}

function closeOneTimeTask(current, record) {
  var master = getMasterById(current.taskId);
  var sheet = getSheet(SHEETS.EMPLOYEE);
  var row = buildEmployeeValues(master, Number(current.cycle), current.due, TASK_STATUS.COMPLETED);
  row[EMP_COL.TICKET - 1] = asStoredText(record.ticketId || current.ticketId || '');
  row[EMP_COL.PROOF - 1] = asStoredText(record.proof || current.proof || '');
  row[EMP_COL.COMPLETED_BY - 1] = asStoredText(record.recordedBy || current.completedBy || current.employee);
  row[EMP_COL.COMPLETED_AT - 1] = toDate(record.completedAt) || now();
  row[EMP_COL.NEXT_DUE - 1] = '';
  writeBlock(sheet, current._row, 1, [row]);
  var cell = rangeOf(sheet, current._row, EMP_COL.STATUS, 1, 1);
  cell.clearNote();
  var paint = statusColor(TASK_STATUS.COMPLETED);
  cell.setBackground(paint.bg).setFontColor(paint.font);
  return { ok: true, closed: true, cycle: Number(current.cycle), due: current.due };
}

function repairIncompleteAdvances() {
  var tasks = getEmployeeTasks();
  var repaired = 0;
  for (var i = 0; i < tasks.length; i++) {
    var record = getCompletion(tasks[i].taskId, tasks[i].cycle);
    if (record && isOpenStatus(tasks[i].status) === false && tasks[i].status === TASK_STATUS.COMPLETED) {
      var result = generateNextCycle(tasks[i], record);
      if (result.ok) repaired++;
    } else if (record && Number(tasks[i].cycle) === Number(record.cycle)) {
      var advanced = generateNextCycle(tasks[i], record);
      if (advanced.ok) repaired++;
    }
  }
  return { repaired: repaired };
}

function updateEmployeeView(employeeName) {
  var sheet = getSheet(SHEETS.EMPLOYEE);
  var selected = employeeName || sheet.getRange(2, 2).getValue() || 'All';
  if (employeeName) sheet.getRange(2, 2).setValue(employeeName);
  var existing = sheet.getFilter();
  if (existing) existing.remove();
  var last = sheet.getLastRow();
  if (last >= LAYOUT.EMP_HEADER && last >= LAYOUT.EMP_DATA) {
    var filter = rangeOf(sheet, LAYOUT.EMP_HEADER, 1, last - LAYOUT.EMP_HEADER + 1, EMP_HEADERS.length).createFilter();
    if (selected && selected !== 'All') {
      var criteria = SpreadsheetApp.newFilterCriteria().whenTextEqualTo(String(selected)).build();
      filter.setColumnFilterCriteria(EMP_COL.EMPLOYEE, criteria);
    }
  }
  var openCount = 0;
  var tasks = getEmployeeTasks();
  for (var i = 0; i < tasks.length; i++) {
    var visible = selected === 'All' || tasks[i].employee === selected;
    if (visible && isOpenStatus(tasks[i].status)) openCount++;
  }
  rangeOf(sheet, 2, 4, 1, 1).setValue(openCount);
  rangeOf(sheet, 2, 4, 1, 1).setFontWeight('bold').setFontColor(COLOR.NAVY);
  rangeOf(sheet, 1, 1, 1, 1).setValue(organizationName() + '  ·  Employee Tasks');
  return { employee: selected, open: openCount };
}

function countEmployeeRows(taskId) {
  var tasks = getEmployeeTasks();
  var count = 0;
  for (var i = 0; i < tasks.length; i++) if (tasks[i].taskId === taskId) count++;
  return count;
}
