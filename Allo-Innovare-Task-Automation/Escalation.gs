/**
 * Allo Innovare — manager acknowledgement and leadership escalation.
 * Acknowledging an alert never completes the employee task. Leadership email
 * is sent once per open cycle, and it is cancelled when the employee finishes
 * the cycle before the escalation SLA.
 */

function getManagerReviews() {
  var rows = readObjects(getSheet(SHEETS.REVIEW), LAYOUT.REVIEW_HEADER);
  var records = [];
  for (var i = 0; i < rows.length; i++) {
    var record = normalizeReview(rows[i]);
    if (record.alertId || record.taskId) records.push(record);
  }
  return records;
}

function normalizeReview(obj) {
  return {
    _row: obj._row,
    alertId: asText(obj['Alert ID']),
    taskId: asText(obj['Task ID']),
    employee: asText(obj['Employee']),
    taskName: asText(obj['Task Name']),
    alertDate: toDate(obj['Alert Date']),
    reason: asText(obj['Alert Reason']),
    reviewStatus: asText(obj['Manager Review Status']),
    acknowledgedAt: toDate(obj['Manager Acknowledgement Date']),
    comments: asText(obj['Manager Comments']),
    escalationStatus: asText(obj['Escalation Status']),
    cycle: Number(obj['Cycle Number'] || 0),
    notificationKey: asText(obj['Notification Key']),
    alertSentAt: toDate(obj['Manager Alert Sent At']),
    escalatedAt: toDate(obj['Leadership Escalated At']),
    acknowledgedBy: asText(obj['Acknowledged By']),
    cycleState: asText(obj['Cycle State'])
  };
}

function reviewIndex() {
  var index = {};
  var reviews = getManagerReviews();
  for (var i = 0; i < reviews.length; i++) {
    index[reviews[i].taskId + '|' + reviews[i].cycle] = reviews[i];
  }
  return index;
}

function findReview(taskId, cycle) {
  return reviewIndex()[String(taskId) + '|' + Number(cycle)] || null;
}

function ensureManagerReview(task, key, reason, alertAt, index) {
  var existing = index[task.taskId + '|' + task.cycle];
  if (existing) return existing;
  var ids = [];
  var reviews = getManagerReviews();
  for (var i = 0; i < reviews.length; i++) ids.push(reviews[i].alertId);
  var row = blankRow(REVIEW_HEADERS.length);
  row[REVIEW_COL.ALERT_ID - 1] = nextSequentialId(ids, 'ALT-', 5);
  row[REVIEW_COL.TASK_ID - 1] = task.taskId;
  row[REVIEW_COL.EMPLOYEE - 1] = task.employee;
  row[REVIEW_COL.TASK_NAME - 1] = task.taskName;
  row[REVIEW_COL.ALERT_DATE - 1] = alertAt;
  row[REVIEW_COL.REASON - 1] = asStoredText(reason);
  row[REVIEW_COL.REVIEW_STATUS - 1] = REVIEW_STATUS.PENDING;
  row[REVIEW_COL.ESCALATION - 1] = ESCALATION_STATUS.MONITORING;
  row[REVIEW_COL.CYCLE - 1] = task.cycle;
  row[REVIEW_COL.NOTICE_KEY - 1] = key;
  row[REVIEW_COL.ALERT_SENT_AT - 1] = alertAt;
  row[REVIEW_COL.CYCLE_STATE - 1] = 'Open';
  appendRows(getSheet(SHEETS.REVIEW), [row]);
  var created = findReview(task.taskId, task.cycle);
  if (created) index[task.taskId + '|' + task.cycle] = created;
  syncReviewToEmployee(task.taskId, task.cycle, REVIEW_STATUS.PENDING, '');
  return created;
}

function checkManagerAcknowledgement() {
  return withLock(function () {
    var hours = getConfigNumber('Manager Acknowledgement SLA', 4);
    var options = businessOptions();
    var current = now();
    var reviews = getManagerReviews();
    var flagged = 0;
    for (var i = 0; i < reviews.length; i++) {
      var review = reviews[i];
      if (review.cycleState === 'Closed') continue;
      if (review.escalationStatus === ESCALATION_STATUS.ESCALATED || review.escalationStatus === ESCALATION_STATUS.CANCELLED) continue;
      if (review.reviewStatus !== REVIEW_STATUS.PENDING || review.acknowledgedAt) continue;
      var task = resolveEmployeeTask(review.taskId);
      if (!task || Number(task.cycle) !== Number(review.cycle) || !isOpenStatus(task.status)) continue;
      var sentAt = review.alertSentAt || review.alertDate;
      if (!sentAt) continue;
      var deadline = addBusinessHours(sentAt, hours, options);
      if (current.getTime() < deadline.getTime()) continue;
      rangeOf(getSheet(SHEETS.REVIEW), review._row, REVIEW_COL.ESCALATION, 1, 1).setValue(ESCALATION_STATUS.REVIEW);
      flagged++;
    }
    return { flagged: flagged };
  });
}

function recordManagerAcknowledgement(taskId, cycle, input) {
  return withLock(function () {
    var review = findReview(taskId, cycle);
    if (!review) return { ok: false, errors: ['No manager review row exists for this cycle.'] };
    var requested = input && input.status ? input.status : review.reviewStatus;
    var allowed = [REVIEW_STATUS.ACKNOWLEDGED, REVIEW_STATUS.ACTION, REVIEW_STATUS.RESOLVED, REVIEW_STATUS.PENDING];
    if (allowed.indexOf(requested) === -1) return { ok: false, errors: ['Unknown manager review status.'] };
    var comments = input && input.comments != null ? asText(input.comments) : review.comments;
    var sheet = getSheet(SHEETS.REVIEW);
    rangeOf(sheet, review._row, REVIEW_COL.REVIEW_STATUS, 1, 1).setValue(requested);
    rangeOf(sheet, review._row, REVIEW_COL.COMMENTS, 1, 1).setValue(asStoredText(comments));
    var acknowledgedAt = review.acknowledgedAt;
    var acknowledgedBy = review.acknowledgedBy;
    if (requested !== REVIEW_STATUS.PENDING) {
      acknowledgedAt = review.acknowledgedAt || (input && input.acknowledgedAt ? toDate(input.acknowledgedAt) : now());
      acknowledgedBy = review.acknowledgedBy || (input && input.acknowledgedBy) || currentUserEmail() || 'Manager';
      rangeOf(sheet, review._row, REVIEW_COL.ACK_AT, 1, 1).setValue(acknowledgedAt);
      rangeOf(sheet, review._row, REVIEW_COL.ACK_BY, 1, 1).setValue(acknowledgedBy);
    }
    syncReviewToEmployee(taskId, cycle, requested, comments);
    try {
      updateManagerDashboard();
    } catch (error) {
      logError('updateManagerDashboard', error);
    }
    return { ok: true, status: requested, acknowledgedAt: acknowledgedAt, acknowledgedBy: acknowledgedBy, comments: comments };
  });
}

function processManagerReviewSheet() {
  var reviews = getManagerReviews();
  var recorded = 0;
  for (var i = 0; i < reviews.length; i++) {
    var review = reviews[i];
    if (review.reviewStatus === REVIEW_STATUS.PENDING || review.acknowledgedAt) continue;
    recordManagerAcknowledgement(review.taskId, review.cycle, { status: review.reviewStatus, comments: review.comments });
    recorded++;
  }
  toast(recorded + ' manager acknowledgement(s) recorded. Employee tasks were not marked completed.');
  return { recorded: recorded };
}

function handleManagerReviewEdit(event) {
  var range = event.range;
  if (range.getRow() < LAYOUT.REVIEW_DATA) return;
  var column = range.getColumn();
  if (column !== REVIEW_COL.REVIEW_STATUS && column !== REVIEW_COL.COMMENTS) return;
  var sheet = range.getSheet();
  var first = range.getRow();
  var last = range.getRow() + range.getNumRows() - 1;
  for (var row = first; row <= last; row++) {
    var taskId = asText(rangeOf(sheet, row, REVIEW_COL.TASK_ID, 1, 1).getValue());
    var cycle = Number(rangeOf(sheet, row, REVIEW_COL.CYCLE, 1, 1).getValue() || 0);
    var status = asText(rangeOf(sheet, row, REVIEW_COL.REVIEW_STATUS, 1, 1).getValue());
    var comments = asText(rangeOf(sheet, row, REVIEW_COL.COMMENTS, 1, 1).getValue());
    if (!taskId || !cycle || status === REVIEW_STATUS.PENDING) continue;
    var existing = findReview(taskId, cycle);
    if (existing && existing.acknowledgedAt && column === REVIEW_COL.COMMENTS) {
      syncReviewToEmployee(taskId, cycle, status, comments);
      continue;
    }
    recordManagerAcknowledgement(taskId, cycle, { status: status, comments: comments });
  }
}

function syncReviewToEmployee(taskId, cycle, status, comments) {
  var task = resolveEmployeeTask(taskId);
  if (!task || Number(task.cycle) !== Number(cycle)) return;
  var sheet = getSheet(SHEETS.EMPLOYEE);
  rangeOf(sheet, task._row, EMP_COL.MGR_REVIEW, 1, 1).setValue(status);
  rangeOf(sheet, task._row, EMP_COL.MGR_COMMENTS, 1, 1).setValue(asStoredText(comments));
}

function cancelPendingEscalation(taskId, cycle) {
  var review = findReview(taskId, cycle);
  if (!review) return { ok: true, absent: true };
  var sheet = getSheet(SHEETS.REVIEW);
  if (review.escalationStatus !== ESCALATION_STATUS.ESCALATED) {
    rangeOf(sheet, review._row, REVIEW_COL.ESCALATION, 1, 1).setValue(ESCALATION_STATUS.CANCELLED);
  }
  rangeOf(sheet, review._row, REVIEW_COL.CYCLE_STATE, 1, 1).setValue('Closed');
  return { ok: true, cancelled: review.escalationStatus !== ESCALATION_STATUS.ESCALATED };
}

function sendLeadershipEscalation() {
  return withLock(function () {
    if (!notificationsEnabled()) {
      logInfo('sendLeadershipEscalation', 'Notifications are disabled in Configuration.');
      return { sent: 0, reason: 'disabled' };
    }
    var slaHours = getConfigNumber('Leadership Escalation SLA', 24);
    var current = now();
    var tasks = getEmployeeTasks();
    var sent = 0;
    var skippedPlaceholder = false;
    for (var i = 0; i < tasks.length; i++) {
      var task = tasks[i];
      if (!isOpenStatus(task.status) || !task.due) continue;
      var master = getMasterById(task.taskId);
      if (!master || !isActiveStatus(master.activeStatus)) continue;
      var escalateAt = new Date(task.due.getTime() + slaHours * 3600000);
      if (current.getTime() < escalateAt.getTime()) continue;
      var review = findReview(task.taskId, task.cycle);
      if (review && (review.escalationStatus === ESCALATION_STATUS.CANCELLED || review.cycleState === 'Closed')) continue;
      var key = notificationKey(task.taskId, task.cycle, NOTICE_TYPE.LEADERSHIP);
      if (preventDuplicateNotifications(key)) continue;
      var email = buildLeadershipEmail(task, review, current);
      var delivery = deliverNotification({
        key: key,
        type: NOTICE_TYPE.LEADERSHIP,
        taskId: task.taskId,
        cycle: task.cycle,
        recipient: String(getConfig('Leadership Email') || ''),
        subject: email.subject,
        body: email.body
      });
      if (delivery.status === 'SKIPPED_PLACEHOLDER') skippedPlaceholder = true;
      if (delivery.status === 'SENT' || delivery.status === 'SKIPPED_PLACEHOLDER') {
        markEscalated(task, review, key, current);
        if (delivery.status === 'SENT') sent++;
      }
    }
    if (skippedPlaceholder) {
      logWarn('sendLeadershipEscalation', 'Leadership Email is blank or still a placeholder. Escalations were recorded as SKIPPED_PLACEHOLDER and were not sent.');
    }
    return { sent: sent };
  });
}

function markEscalated(task, review, key, when) {
  var sheet = getSheet(SHEETS.REVIEW);
  if (!review) {
    var index = reviewIndex();
    ensureManagerReview(task, key, 'Escalated because the cycle remained open past the leadership SLA.', when, index);
    review = findReview(task.taskId, task.cycle);
  }
  if (!review) return;
  rangeOf(sheet, review._row, REVIEW_COL.ESCALATION, 1, 1).setValue(ESCALATION_STATUS.ESCALATED);
  rangeOf(sheet, review._row, REVIEW_COL.ESCALATED_AT, 1, 1).setValue(when);
  if (!review.notificationKey) rangeOf(sheet, review._row, REVIEW_COL.NOTICE_KEY, 1, 1).setValue(key);
}

function buildLeadershipEmail(task, review, current) {
  var org = organizationName();
  var managerAlert = findNotification(task.taskId, task.cycle, NOTICE_TYPE.MANAGER);
  var alertDate = managerAlert && managerAlert.sentAt
    ? formatDateTime(managerAlert.sentAt)
    : (review && review.alertSentAt ? formatDateTime(review.alertSentAt) : 'Not sent');
  var ackStatus = review && review.reviewStatus ? review.reviewStatus : 'No manager review row';
  if (review && review.acknowledgedAt) ackStatus += ' at ' + formatDateTime(review.acknowledgedAt);
  var displayStatus = task.due && current.getTime() > task.due.getTime() && isOpenStatus(task.status)
    ? TASK_STATUS.OVERDUE
    : task.status;
  var body = [
    'Hello Leadership,',
    '',
    'An operational task remains unresolved beyond the escalation SLA.',
    '',
    'Employee: ' + task.employee,
    'Task: ' + task.taskName,
    'Task ID: ' + task.taskId,
    'Original Due Date: ' + formatDateTime(task.due),
    'Current Status: ' + displayStatus,
    'Hours Overdue: ' + hoursBetween(task.due, current),
    'Manager Alert Date: ' + alertDate,
    'Manager Acknowledgement Status: ' + ackStatus,
    'Previous Escalation History: ' + escalationHistory(task.taskId, task.cycle),
    '',
    'Please intervene.',
    '',
    'Regards,',
    org + ' Task Automation System'
  ].join('\n');
  return {
    subject: '[ESCALATION] Unresolved Operational Task – ' + org,
    body: body
  };
}

function escalationHistory(taskId, currentCycle) {
  var records = getNotifications();
  var lines = [];
  for (var i = 0; i < records.length; i++) {
    var record = records[i];
    if (record.taskId !== taskId || record.status !== 'SENT') continue;
    if (Number(record.cycle) === Number(currentCycle) && record.type === NOTICE_TYPE.LEADERSHIP) continue;
    lines.push('Cycle ' + record.cycle + ' ' + record.type + ' on ' + formatDateTime(record.sentAt));
  }
  return lines.length ? lines.join('; ') : 'None';
}

function acknowledgementDeadline(alertSentAt) {
  return addBusinessHours(alertSentAt, getConfigNumber('Manager Acknowledgement SLA', 4), businessOptions());
}
