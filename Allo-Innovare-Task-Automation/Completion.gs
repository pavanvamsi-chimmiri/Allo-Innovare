/**
 * Allo Innovare — single-point completion.
 * Employees edit Employee Tasks. This module validates that edit, appends one
 * immutable completion row, and advances the same employee row to the next cycle.
 */

function getCompletions() {
  var rows = readObjects(getSheet(SHEETS.COMPLETION), LAYOUT.COMP_HEADER);
  var records = [];
  for (var i = 0; i < rows.length; i++) {
    var record = normalizeCompletion(rows[i]);
    if (record.taskId) records.push(record);
  }
  return records;
}

function normalizeCompletion(obj) {
  return {
    _row: obj._row,
    completionId: asText(obj['Completion ID']),
    taskId: asText(obj['Task ID']),
    taskName: asText(obj['Task Name']),
    employee: asText(obj['Employee']),
    cycle: Number(obj['Cycle Number'] || 0),
    completedAt: toDate(obj['Completion Date & Time']),
    ticketId: asText(obj['Ticket ID']),
    proof: asText(obj['Proof / Update']),
    previousDue: toDate(obj['Previous Due Date']),
    nextDue: toDate(obj['Next Due Date']),
    status: asText(obj['Completion Status']),
    recordedBy: asText(obj['Recorded By'])
  };
}

function getCompletion(taskId, cycle) {
  var records = getCompletions();
  for (var i = 0; i < records.length; i++) {
    if (records[i].taskId === String(taskId) && Number(records[i].cycle) === Number(cycle)) return records[i];
  }
  return null;
}

function hasCompletion(taskId, cycle) {
  return !!getCompletion(taskId, cycle);
}

function validateCompletion(task, input) {
  var errors = [];
  if (!task) return { ok: false, errors: ['Task not found on Employee Tasks.'] };
  if (!task.taskId) errors.push('Task ID is missing.');
  if (!task.employee) errors.push('Assigned employee is missing.');
  if (!task.cycle || task.cycle < 1) errors.push('Current cycle is invalid.');
  if (!task.due) errors.push('Due date is missing.');
  var master = task.master || getMasterById(task.taskId);
  if (!master) errors.push('This task is not in the Task Master.');
  else if (!isActiveStatus(master.activeStatus)) errors.push('This task is inactive in the Task Master.');
  var oneTime = !!(master && isOneTimeTask(master));
  var days = master ? frequencyDaysOf(master) : 0;
  if (master && !oneTime && !(days > 0)) errors.push('Frequency days are not configured on the Task Master.');
  if (task.taskId && task.cycle && hasCompletion(task.taskId, task.cycle)) {
    errors.push('Cycle ' + task.cycle + ' already has a completion record.');
  }
  var ticket = asText(input ? input.ticketId : '');
  var proof = asText(input ? input.proof : '');
  var requiresTicket = !!(master && master.requiresTicket);
  if (!oneTime && requiresTicket && !ticket) {
    errors.push('Ticket ID is required for this task.');
  } else if (!oneTime && !requiresTicket && !proof) {
    errors.push('Enter a work summary or WhatsApp update reference. This task does not use a ticket ID.');
  }
  if (ticket.length > 100) errors.push('Ticket ID must be 100 characters or fewer.');
  if (proof.length > 1000) errors.push('The update must be 1000 characters or fewer.');
  return { ok: errors.length === 0, errors: errors, requiresTicket: requiresTicket, master: master, oneTime: oneTime };
}

function writeCompletionLog(entry) {
  if (!entry || !entry.taskId || !entry.cycle) return { ok: false, errors: ['Completion entry is incomplete.'] };
  if (hasCompletion(entry.taskId, entry.cycle)) {
    return { ok: false, duplicate: true, errors: ['A completion already exists for ' + entry.taskId + ' cycle ' + entry.cycle + '.'] };
  }
  var records = getCompletions();
  var ids = [];
  for (var i = 0; i < records.length; i++) ids.push(records[i].completionId);
  var completionId = entry.completionId || nextSequentialId(ids, 'CMP-', 5);
  var row = blankRow(COMP_HEADERS.length);
  row[COMP_COL.COMPLETION_ID - 1] = completionId;
  row[COMP_COL.TASK_ID - 1] = entry.taskId;
  row[COMP_COL.TASK_NAME - 1] = asStoredText(entry.taskName);
  row[COMP_COL.EMPLOYEE - 1] = asStoredText(entry.employee);
  row[COMP_COL.CYCLE - 1] = Number(entry.cycle);
  row[COMP_COL.COMPLETED_AT - 1] = toDate(entry.completedAt) || now();
  row[COMP_COL.TICKET - 1] = asStoredText(entry.ticketId);
  row[COMP_COL.PROOF - 1] = asStoredText(entry.proof);
  row[COMP_COL.PREVIOUS_DUE - 1] = toDate(entry.previousDue) || '';
  row[COMP_COL.NEXT_DUE - 1] = toDate(entry.nextDue) || '';
  row[COMP_COL.STATUS - 1] = 'Completed';
  row[COMP_COL.RECORDED_BY - 1] = asStoredText(entry.recordedBy || entry.completedBy || '');
  appendRows(getSheet(SHEETS.COMPLETION), [row]);
  return { ok: true, completionId: completionId };
}

function processTaskCompletion(taskIdOrRow, input) {
  return withLock(function () {
    var task = resolveEmployeeTask(taskIdOrRow);
    if (!task) return { ok: false, errors: ['Task not found on Employee Tasks.'] };
    if (input && input.expectedCycle != null && Number(input.expectedCycle) !== Number(task.cycle)) {
      return { ok: true, skipped: true, reason: 'Cycle already advanced.' };
    }
    var explicit = input || {};
    var marked = task.status === TASK_STATUS.COMPLETED || explicit.force === true;
    if (!marked) return { ok: false, skipped: true, errors: ['Task is not marked Completed.'] };

    var payload = {
      ticketId: explicit.ticketId != null ? explicit.ticketId : task.ticketId,
      proof: explicit.proof != null ? explicit.proof : task.proof
    };
    var validation = validateCompletion(task, payload);
    if (!validation.ok) {
      revertFailedCompletion(task, validation.errors, explicit.quiet === true);
      return validation;
    }

    var master = validation.master;
    var clock = dueClock(master);
    var completedAt = explicit.completedAt ? toDate(explicit.completedAt) : now();
    var completedBy = explicit.completedBy || currentUserEmail() || task.employee;
    var nextDue = validation.oneTime ? '' : calculateNextDueDate(completedAt, frequencyDaysOf(master), clock.hour, clock.minute, getTimeZone());
    var entry = {
      taskId: task.taskId,
      taskName: task.taskName,
      employee: task.employee,
      cycle: task.cycle,
      completedAt: completedAt,
      ticketId: asText(payload.ticketId),
      proof: asText(payload.proof),
      previousDue: task.due,
      nextDue: nextDue,
      status: 'Completed',
      recordedBy: completedBy
    };
    var written = writeCompletionLog(entry);
    if (!written.ok) {
      revertFailedCompletion(task, written.errors || ['Duplicate completion.'], explicit.quiet === true);
      return written;
    }
    entry.completionId = written.completionId;
    cancelPendingEscalation(task.taskId, task.cycle);
    var advanced = generateNextCycle(task, entry);
    if (!advanced.ok) {
      logError('generateNextCycle', advanced.reason || 'The cycle was logged but could not advance.');
      return { ok: false, errors: [advanced.reason || 'The completion was logged but the next cycle could not be prepared.'], completionId: written.completionId };
    }
    try {
      updateEmployeeView();
    } catch (viewError) {
      logError('updateEmployeeView', viewError);
    }
    try {
      updateManagerDashboard();
    } catch (dashboardError) {
      logError('updateManagerDashboard', dashboardError);
    }
    var message = advanced.closed
      ? task.taskName + ' is Completed on Employee Tasks.'
      : task.taskName + ' cycle ' + task.cycle + ' recorded as ' + written.completionId + '. Next due ' + formatDateTime(advanced.due) + '.';
    toast(message);
    logInfo('processTaskCompletion', message);
    return {
      ok: true,
      completionId: written.completionId,
      nextDue: advanced.due,
      nextCycle: advanced.cycle,
      ticketId: entry.ticketId,
      proof: entry.proof
    };
  });
}

function revertFailedCompletion(task, errors, quiet) {
  var sheet = getSheet(SHEETS.EMPLOYEE);
  var desired = task.due && now().getTime() > task.due.getTime() ? TASK_STATUS.OVERDUE : TASK_STATUS.PENDING;
  var cell = rangeOf(sheet, task._row, EMP_COL.STATUS, 1, 1);
  cell.setValue(desired);
  if (quiet) cell.clearNote();
  else cell.setNote(errors.join('\n'));
  var paint = statusColor(desired);
  cell.setBackground(paint.bg).setFontColor(paint.font);
  if (!quiet) toast(errors[0]);
  logWarn('validateCompletion', task.taskId + ': ' + errors.join(' '));
}

function processPendingSubmissions() {
  var tasks = getEmployeeTasks();
  var results = [];
  for (var i = 0; i < tasks.length; i++) {
    if (tasks[i].status !== TASK_STATUS.COMPLETED) continue;
    results.push(processTaskCompletion(tasks[i].taskId, { expectedCycle: tasks[i].cycle }));
  }
  return results;
}

function submitCompletionsFromSheet() {
  var results = processPendingSubmissions();
  var recorded = 0;
  var failed = 0;
  for (var i = 0; i < results.length; i++) {
    if (results[i] && results[i].ok && !results[i].skipped) recorded++;
    else if (results[i] && results[i].ok === false && !results[i].skipped) failed++;
  }
  var summary = recorded + ' completion(s) recorded.';
  if (failed) summary += ' ' + failed + ' row(s) need a correction. See the note on Task Status.';
  toast(summary);
  return summary;
}

function handleEdit(event) {
  try {
    if (!event || !event.range) return;
    var sheet = event.range.getSheet();
    var name = sheet.getName();
    if (name === SHEETS.EMPLOYEE) return handleEmployeeSheetEdit(event);
    if (name === SHEETS.REVIEW) return handleManagerReviewEdit(event);
    if (name === SHEETS.CONFIG) {
      clearConfigCache();
      logInfo('configuration', 'Configuration was edited. The next automation run uses the new values.');
    }
    if (name === SHEETS.MASTER) return handleMasterEdit(event);
  } catch (error) {
    logError('handleEdit', error);
  }
}

function handleEmployeeSheetEdit(event) {
  var range = event.range;
  var sheet = range.getSheet();
  if (range.getRow() === 2 && range.getColumn() === 2) {
    updateEmployeeView(sheet.getRange(2, 2).getValue());
    return;
  }
  if (range.getRow() + range.getNumRows() - 1 < LAYOUT.EMP_DATA) return;
  var first = Math.max(range.getRow(), LAYOUT.EMP_DATA);
  var last = range.getRow() + range.getNumRows() - 1;
  for (var row = first; row <= last; row++) {
    var status = rangeOf(sheet, row, EMP_COL.STATUS, 1, 1).getValue();
    if (status === TASK_STATUS.COMPLETED) processTaskCompletion(row);
  }
}

function completeOneTimeMasterRows(masterRows) {
  syncTasksFromMaster();
  for (var i = 0; i < masterRows.length; i++) {
    var taskId = asText(rangeOf(getSheet(SHEETS.MASTER), masterRows[i], MASTER_COL.TASK_ID, 1, 1).getValue());
    if (!taskId) continue;
    var master = getMasterById(taskId);
    if (!master || !isOneTimeTask(master) || !isActiveStatus(master.activeStatus)) continue;
    var task = resolveEmployeeTask(taskId);
    if (!task) continue;
    if (task.status === TASK_STATUS.COMPLETED && getCompletion(taskId, task.cycle)) continue;
    processTaskCompletion(taskId, { force: true });
  }
}

function handleMasterEdit(event) {
  var range = event.range;
  var sheet = range.getSheet();
  var firstRow = Math.max(range.getRow(), LAYOUT.MASTER_DATA);
  var lastRow = range.getRow() + range.getNumRows() - 1;
  if (lastRow < LAYOUT.MASTER_DATA) return;
  var firstCol = range.getColumn();
  var lastCol = firstCol + range.getNumColumns() - 1;
  var oneTimeRows = [];
  if (firstCol <= MASTER_COL.FREQUENCY_TYPE && lastCol >= MASTER_COL.FREQUENCY_TYPE) {
    for (var row = firstRow; row <= lastRow; row++) {
      var type = asText(rangeOf(sheet, row, MASTER_COL.FREQUENCY_TYPE, 1, 1).getValue());
      if (isOneTimeTask({ frequencyType: type })) {
        rangeOf(sheet, row, MASTER_COL.FREQUENCY_DAYS, 1, 1).setValue('');
        oneTimeRows.push(row);
      } else if (FREQUENCY_DAYS[type]) {
        rangeOf(sheet, row, MASTER_COL.FREQUENCY_DAYS, 1, 1).setValue(FREQUENCY_DAYS[type]);
      }
    }
    if (oneTimeRows.length) completeOneTimeMasterRows(oneTimeRows);
  }
  if (range.getColumn() === MASTER_COL.TASK_ID) {
    var value = asText(range.getValue());
    var rows = getMasterTasks();
    var copies = 0;
    for (var i = 0; i < rows.length; i++) if (rows[i].taskId === value) copies++;
    if (value && copies > 1) {
      range.setValue('');
      range.setNote('Task ID ' + value + ' already exists. Leave the cell blank and automation will assign the next ID, or enter a new ID.');
      toast('Duplicate Task ID was cleared.');
    }
  }
}
