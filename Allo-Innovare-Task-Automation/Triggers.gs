/**
 * Allo Innovare — schedules and the two automation passes.
 * setupTriggers removes this project's handlers before creating them, so
 * running setup more than once does not stack duplicate triggers.
 */

function pauseAutomationTriggers() {
  if (typeof ScriptApp === 'undefined' || !ScriptApp.getProjectTriggers) return;
  var existing = ScriptApp.getProjectTriggers();
  for (var i = 0; i < existing.length; i++) {
    if (TRIGGER_HANDLERS.indexOf(existing[i].getHandlerFunction()) !== -1) {
      ScriptApp.deleteTrigger(existing[i]);
    }
  }
}

function setupTriggers() {
  var existing = ScriptApp.getProjectTriggers();
  for (var i = 0; i < existing.length; i++) {
    if (TRIGGER_HANDLERS.indexOf(existing[i].getHandlerFunction()) !== -1) {
      ScriptApp.deleteTrigger(existing[i]);
    }
  }
  ScriptApp.newTrigger('runHourlyAutomation').timeBased().everyHours(1).create();
  ScriptApp.newTrigger('runDailyAutomation').timeBased().everyDays(1).atHour(6).create();
  ScriptApp.newTrigger('handleEdit').forSpreadsheet(getSpreadsheet()).onEdit().create();
  logInfo('setupTriggers', 'Installed hourly monitoring, the 06:00 reconciliation, and the edit handler.');
  return 'Triggers installed: hourly monitoring, daily 06:00 reconciliation, and edit handler.';
}

function runHourlyAutomation() {
  return withLock(function () {
    var steps = [
      ['processPendingSubmissions', processPendingSubmissions],
      ['repairIncompleteAdvances', repairIncompleteAdvances],
      ['checkPendingTasks', checkPendingTasks],
      ['sendManagerAlerts', sendManagerAlerts],
      ['checkManagerAcknowledgement', checkManagerAcknowledgement],
      ['sendLeadershipEscalation', sendLeadershipEscalation],
      ['updateManagerDashboard', updateManagerDashboard]
    ];
    return runSteps('runHourlyAutomation', steps);
  });
}

function runDailyAutomation() {
  return withLock(function () {
    var steps = [
      ['syncTasksFromMaster', syncTasksFromMaster],
      ['processPendingSubmissions', processPendingSubmissions],
      ['repairIncompleteAdvances', repairIncompleteAdvances],
      ['checkPendingTasks', checkPendingTasks],
      ['refreshEmployeeDropdown', setupDataValidation],
      ['sendManagerAlerts', sendManagerAlerts],
      ['checkManagerAcknowledgement', checkManagerAcknowledgement],
      ['sendLeadershipEscalation', sendLeadershipEscalation],
      ['updateManagerDashboard', updateManagerDashboard],
      ['runFullSystemAudit', runFullSystemAudit]
    ];
    var summary = runSteps('runDailyAutomation', steps);
    logInfo('runDailyAutomation', summary);
    return summary;
  });
}

function runSteps(name, steps) {
  var notes = [];
  for (var i = 0; i < steps.length; i++) {
    try {
      var value = steps[i][1]();
      notes.push(steps[i][0] + ' ok');
      if (value && value.summary) notes.push(value.summary);
    } catch (error) {
      logError(name + ':' + steps[i][0], error);
      notes.push(steps[i][0] + ' failed');
    }
  }
  return notes.join('; ');
}

function taskInAuditScope(taskId) {
  if (typeof ALLO_AUDIT_ONLY === 'undefined' || !ALLO_AUDIT_ONLY) return true;
  return ALLO_AUDIT_ONLY[String(taskId)] === true;
}

function runFullSystemAudit() {
  var issues = [];
  var masters = getMasterTasks();
  var seenIds = {};
  for (var i = 0; i < masters.length; i++) {
    if (!masters[i].taskId) {
      if (taskInAuditScope('')) issues.push('Task Master row ' + masters[i]._row + ' has no Task ID.');
      continue;
    }
    if (!taskInAuditScope(masters[i].taskId)) continue;
    if (seenIds[masters[i].taskId]) issues.push('Duplicate Task ID ' + masters[i].taskId + ' in Task Master.');
    seenIds[masters[i].taskId] = true;
  }
  var tasks = getEmployeeTasks();
  var employeeCount = {};
  for (var t = 0; t < tasks.length; t++) {
    employeeCount[tasks[t].taskId] = (employeeCount[tasks[t].taskId] || 0) + 1;
  }
  for (var id in seenIds) {
    if (!Object.prototype.hasOwnProperty.call(seenIds, id)) continue;
    var master = getMasterById(id);
    if (master && isActiveStatus(master.activeStatus) && employeeCount[id] !== 1) {
      issues.push('Active task ' + id + ' has ' + (employeeCount[id] || 0) + ' employee rows. Expected 1.');
    }
  }
  var completions = getCompletions();
  var completionKeys = {};
  for (var c = 0; c < completions.length; c++) {
    var completionKey = completions[c].taskId + '|' + completions[c].cycle;
    if (completionKeys[completionKey]) issues.push('Duplicate completion for ' + completionKey + '.');
    completionKeys[completionKey] = true;
  }
  var notices = getNotifications();
  var noticeKeys = {};
  for (var n = 0; n < notices.length; n++) {
    if (notices[n].status !== 'SENT' && notices[n].status !== 'SKIPPED_PLACEHOLDER') continue;
    if (noticeKeys[notices[n].key]) issues.push('Duplicate notification ' + notices[n].key + '.');
    noticeKeys[notices[n].key] = true;
  }
  var triggers = ScriptApp.getProjectTriggers();
  for (var h = 0; h < TRIGGER_HANDLERS.length; h++) {
    var count = 0;
    for (var g = 0; g < triggers.length; g++) {
      if (triggers[g].getHandlerFunction() === TRIGGER_HANDLERS[h]) count++;
    }
    if (count !== 1) issues.push('Trigger ' + TRIGGER_HANDLERS[h] + ' is installed ' + count + ' time(s). Expected 1.');
  }
  var requiredSettings = ['Manager Email', 'Leadership Email', 'Time Zone', 'Daily Task Cutoff Time', 'Manager Alert Delay', 'Manager Acknowledgement SLA', 'Leadership Escalation SLA', 'Notification Mode'];
  for (var s = 0; s < requiredSettings.length; s++) {
    var setting = getConfig(requiredSettings[s]);
    if (setting === '' || setting == null) issues.push('Configuration value missing: ' + requiredSettings[s] + '.');
  }
  if (!isTestMode() && isPlaceholderEmail(getConfig('Manager Email'))) {
    issues.push('Notification Mode is LIVE but Manager Email is still a placeholder.');
  }
  if (!isTestMode() && isPlaceholderEmail(getConfig('Leadership Email'))) {
    issues.push('Notification Mode is LIVE but Leadership Email is still a placeholder.');
  }
  var formatting = getSheet(SHEETS.EMPLOYEE).getConditionalFormatRules();
  if (!formatting || formatting.length < 3) issues.push('Employee Tasks is missing status conditional formatting.');
  if (getSheet(SHEETS.DASHBOARD).getCharts().length < 2) issues.push('Manager Dashboard is missing its charts.');
  var summary = 'Active tasks ' + masters.length + ', open employee rows ' + tasks.length + ', completions ' + completions.length + ', notifications ' + notices.length + '.';
  var text = issues.length
    ? 'Audit found ' + issues.length + ' issue(s):\n- ' + issues.join('\n- ')
    : 'Audit OK. ' + summary;
  logInfo('Audit', text);
  return text;
}
