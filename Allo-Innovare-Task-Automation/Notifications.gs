/**
 * Allo Innovare — manager alerts.
 * Each task cycle produces at most one manager email. TEST mode stores that
 * email in Notification Log and does not call MailApp.
 */

function getNotifications() {
  var rows = readObjects(getSheet(SHEETS.NOTICE), LAYOUT.NOTICE_HEADER);
  var records = [];
  for (var i = 0; i < rows.length; i++) {
    var record = {
      _row: rows[i]._row,
      id: asText(rows[i]['Notification ID']),
      key: asText(rows[i]['Notification Key']),
      type: asText(rows[i]['Type']),
      taskId: asText(rows[i]['Task ID']),
      cycle: Number(rows[i]['Cycle Number'] || 0),
      recipient: asText(rows[i]['Recipient']),
      subject: asText(rows[i]['Subject']),
      body: asText(rows[i]['Body']),
      sentAt: toDate(rows[i]['Sent At']),
      mode: asText(rows[i]['Delivery Mode']),
      status: asText(rows[i]['Status'])
    };
    if (record.key || record.id) records.push(record);
  }
  return records;
}

function preventDuplicateNotifications(key) {
  var records = getNotifications();
  for (var i = 0; i < records.length; i++) {
    if (records[i].key !== key) continue;
    if (records[i].status === 'SENT' || records[i].status === 'SKIPPED_PLACEHOLDER') return true;
  }
  return false;
}

function sendManagerAlerts() {
  return withLock(function () {
    if (!notificationsEnabled()) {
      logInfo('sendManagerAlerts', 'Notifications are disabled in Configuration.');
      return { sent: 0, reason: 'disabled' };
    }
    var tasks = getEmployeeTasks();
    var delayMinutes = getConfigNumber('Manager Alert Delay', 15);
    var current = now();
    var existingReviews = reviewIndex();
    var sent = 0;
    var skippedPlaceholder = false;
    for (var i = 0; i < tasks.length; i++) {
      var task = tasks[i];
      if (!isOpenStatus(task.status) || !task.due) continue;
      var master = getMasterById(task.taskId);
      if (!master || !isActiveStatus(master.activeStatus)) continue;
      var alertAt = new Date(task.due.getTime() + delayMinutes * 60000);
      if (current.getTime() < alertAt.getTime()) continue;
      var key = notificationKey(task.taskId, task.cycle, NOTICE_TYPE.MANAGER);
      if (preventDuplicateNotifications(key)) continue;
      var displayStatus = current.getTime() > task.due.getTime() ? TASK_STATUS.OVERDUE : TASK_STATUS.PENDING;
      var email = buildManagerAlertEmail(task, displayStatus);
      var delivery = deliverNotification({
        key: key,
        type: NOTICE_TYPE.MANAGER,
        taskId: task.taskId,
        cycle: task.cycle,
        recipient: String(getConfig('Manager Email') || ''),
        subject: email.subject,
        body: email.body
      });
      if (delivery.status === 'SKIPPED_PLACEHOLDER') skippedPlaceholder = true;
      if (delivery.status === 'SENT' || delivery.status === 'SKIPPED_PLACEHOLDER') {
        ensureManagerReview(task, key, email.reason, current, existingReviews);
        if (delivery.status === 'SENT') sent++;
      }
    }
    if (skippedPlaceholder) {
      logWarn('sendManagerAlerts', 'Manager Email is blank or still a placeholder. Alerts were recorded as SKIPPED_PLACEHOLDER and were not sent. Replace the address in Configuration.');
    }
    return { sent: sent };
  });
}

function buildManagerAlertEmail(task, displayStatus) {
  var org = organizationName();
  var reason = task.frequency === 'Daily'
    ? 'Daily task still pending after the configured cutoff.'
    : 'Task still pending after the configured alert delay.';
  var body = [
    'Hello Manager,',
    '',
    'The following recurring task is still pending.',
    '',
    'Employee: ' + task.employee,
    'Task: ' + task.taskName,
    'Frequency: ' + task.frequency,
    'Due Date: ' + formatDateTime(task.due),
    'Status: ' + displayStatus,
    '',
    'Please review and acknowledge this issue.',
    '',
    'Regards,',
    org + ' Task Automation System'
  ].join('\n');
  return {
    subject: '[ALERT] Pending Task – ' + org,
    body: body,
    reason: reason
  };
}

function deliverNotification(notice) {
  var recipient = String(notice.recipient || '').trim();
  var mode = isTestMode() ? 'TEST' : 'LIVE';
  var status = 'SENT';
  if (!recipient || (mode === 'LIVE' && isPlaceholderEmail(recipient))) {
    status = 'SKIPPED_PLACEHOLDER';
  } else if (mode === 'LIVE') {
    try {
      sendMail(recipient, notice.subject, notice.body);
    } catch (error) {
      status = 'FAILED';
      logError('sendMail', error);
    }
  }
  var records = getNotifications();
  var ids = [];
  for (var i = 0; i < records.length; i++) ids.push(records[i].id);
  var row = blankRow(NOTICE_HEADERS.length);
  row[NOTICE_COL.ID - 1] = nextSequentialId(ids, 'NTF-', 5);
  row[NOTICE_COL.KEY - 1] = notice.key;
  row[NOTICE_COL.TYPE - 1] = notice.type;
  row[NOTICE_COL.TASK_ID - 1] = notice.taskId;
  row[NOTICE_COL.CYCLE - 1] = Number(notice.cycle);
  row[NOTICE_COL.RECIPIENT - 1] = recipient;
  row[NOTICE_COL.SUBJECT - 1] = asStoredText(notice.subject);
  row[NOTICE_COL.BODY - 1] = asStoredText(notice.body);
  row[NOTICE_COL.SENT_AT - 1] = now();
  row[NOTICE_COL.MODE - 1] = mode;
  row[NOTICE_COL.STATUS - 1] = status;
  appendRows(getSheet(SHEETS.NOTICE), [row]);
  return { status: status, mode: mode, id: row[NOTICE_COL.ID - 1] };
}

function sendMail(recipient, subject, body) {
  var options = { name: organizationName() + ' Task Automation' };
  MailApp.sendEmail(recipient, subject, body, options);
}

function countSentNotifications(type, taskId, cycle) {
  var records = getNotifications();
  var count = 0;
  for (var i = 0; i < records.length; i++) {
    if (records[i].status !== 'SENT') continue;
    if (type && records[i].type !== type) continue;
    if (taskId && records[i].taskId !== taskId) continue;
    if (cycle != null && Number(records[i].cycle) !== Number(cycle)) continue;
    count++;
  }
  return count;
}

function findNotification(taskId, cycle, type) {
  var key = notificationKey(taskId, cycle, type);
  var records = getNotifications();
  for (var i = 0; i < records.length; i++) {
    if (records[i].key === key && (records[i].status === 'SENT' || records[i].status === 'SKIPPED_PLACEHOLDER')) return records[i];
  }
  return null;
}
