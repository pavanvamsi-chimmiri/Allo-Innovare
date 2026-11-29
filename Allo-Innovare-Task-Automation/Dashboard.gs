/**
 * Allo Innovare — manager dashboard.
 * Figures are calculated from Employee Tasks, Completion Log, and Manager Review
 * so the manager does not open each employee row to see the operating picture.
 */

function setupDashboard() {
  updateManagerDashboard();
}

function getManagerDashboardData() {
  var tasks = getEmployeeTasks();
  var masters = getMasterTasks();
  var activeIds = {};
  for (var m = 0; m < masters.length; m++) {
    if (isActiveStatus(masters[m].activeStatus)) activeIds[masters[m].taskId] = masters[m];
  }
  var completions = getCompletions();
  var reviews = getManagerReviews();
  var reviewByCycle = {};
  for (var r = 0; r < reviews.length; r++) {
    reviewByCycle[reviews[r].taskId + '|' + reviews[r].cycle] = reviews[r];
  }
  var pending = 0;
  var overdue = 0;
  var totalActive = 0;
  var byName = {};
  function bucket(name) {
    if (!byName[name]) byName[name] = { employee: name, pending: 0, overdue: 0, open: 0, awaitingReview: 0 };
    return byName[name];
  }
  for (var a = 0; a < masters.length; a++) {
    if (isActiveStatus(masters[a].activeStatus) && masters[a].employee) bucket(masters[a].employee);
  }
  var current = now();
  var taskRows = [];
  var awaiting = 0;
  var unacknowledged = 0;
  var escalations = 0;
  var reviewFlags = 0;
  for (var i = 0; i < tasks.length; i++) {
    var task = tasks[i];
    if (!activeIds[task.taskId]) continue;
    totalActive++;
    var review = reviewByCycle[task.taskId + '|' + task.cycle] || null;
    if (isOpenStatus(task.status)) {
      var rowBucket = bucket(task.employee || 'Unassigned');
      rowBucket.open++;
      if (task.status === TASK_STATUS.PENDING) {
        pending++;
        rowBucket.pending++;
      }
      if (task.status === TASK_STATUS.OVERDUE) {
        overdue++;
        rowBucket.overdue++;
      }
      if (review && review.escalationStatus !== ESCALATION_STATUS.CANCELLED && review.cycleState !== 'Closed') {
        if (!review.acknowledgedAt && review.reviewStatus === REVIEW_STATUS.PENDING) unacknowledged++;
        if (review.reviewStatus === REVIEW_STATUS.PENDING || review.reviewStatus === REVIEW_STATUS.ACTION) {
          awaiting++;
          rowBucket.awaitingReview++;
        }
        if (review.escalationStatus === ESCALATION_STATUS.ESCALATED) escalations++;
        if (review.escalationStatus === ESCALATION_STATUS.REVIEW) reviewFlags++;
      }
    }
    var overdueMs = 0;
    if (isOpenStatus(task.status) && task.due && current.getTime() > task.due.getTime()) {
      overdueMs = current.getTime() - task.due.getTime();
    }
    taskRows.push({
      employee: task.employee,
      task: task.taskName,
      frequency: task.frequency,
      due: task.due,
      status: task.status,
      overdueDuration: overdueMs > 0 ? formatDuration(overdueMs) : '—',
      acknowledgement: review ? (review.reviewStatus || 'No alert') : 'No alert',
      escalation: review ? (review.escalationStatus || ESCALATION_STATUS.NONE) : ESCALATION_STATUS.NONE
    });
  }
  var completed = completions.length;
  var denominator = completed + pending + overdue;
  var completionPct = denominator === 0 ? 0 : Math.round((completed / denominator) * 1000) / 10;
  var names = Object.keys(byName).sort();
  var byEmployee = [];
  for (var n = 0; n < names.length; n++) byEmployee.push(byName[names[n]]);
  return {
    totalActive: totalActive,
    completed: completed,
    pending: pending,
    overdue: overdue,
    completionPct: completionPct,
    awaitingReview: awaiting,
    unacknowledgedAlerts: unacknowledged,
    leadershipEscalations: escalations,
    escalationReviewFlags: reviewFlags,
    byEmployee: byEmployee,
    tasks: taskRows,
    refreshedAt: current,
    mode: isTestMode() ? 'TEST' : 'LIVE',
    timeZone: getTimeZone()
  };
}

function updateManagerDashboard() {
  if (typeof ALLO_SKIP_DASHBOARD_PAINT !== 'undefined' && ALLO_SKIP_DASHBOARD_PAINT) {
    return getManagerDashboardData();
  }
  return withLock(function () {
    var data = getManagerDashboardData();
    var sheet = getSheet(SHEETS.DASHBOARD);
    paintDashboardChrome(sheet, data);
    var kpiValues = [data.totalActive, data.completed, data.pending, data.overdue, data.completionPct + '%'];
    writeBlock(sheet, 6, 1, [kpiValues]);
    styleKpiValue(sheet, 1, COLOR.NAVY, COLOR.CARD);
    styleKpiValue(sheet, 2, COLOR.GREEN, COLOR.GREEN_BG);
    styleKpiValue(sheet, 3, COLOR.YELLOW, COLOR.YELLOW_BG);
    styleKpiValue(sheet, 4, COLOR.RED, COLOR.RED_BG);
    styleKpiValue(sheet, 5, COLOR.TEAL, COLOR.CARD);
    writeBlock(sheet, 10, 1, [[data.awaitingReview, data.unacknowledgedAlerts, data.leadershipEscalations, data.escalationReviewFlags]]);
    styleKpiValue(sheet, 1, COLOR.BLUE, COLOR.BLUE_BG, 10);
    styleKpiValue(sheet, 2, COLOR.BLUE, COLOR.BLUE_BG, 10);
    styleKpiValue(sheet, 3, COLOR.DARK_RED, COLOR.DARK_RED_BG, 10);
    styleKpiValue(sheet, 4, COLOR.DARK_RED, COLOR.DARK_RED_BG, 10);

    var clearRows = Math.max(90, 20 + data.byEmployee.length + data.tasks.length);
    rangeOf(sheet, 14, 1, clearRows, 8).clearContent();
    var employeeRows = [];
    for (var i = 0; i < data.byEmployee.length; i++) {
      var person = data.byEmployee[i];
      employeeRows.push([person.employee, person.pending, person.overdue, person.open, person.awaitingReview]);
    }
    if (employeeRows.length) writeBlock(sheet, 14, 1, employeeRows);

    var titleRow = Math.max(23, 15 + employeeRows.length);
    rangeOf(sheet, titleRow, 1, 1, 8).breakApart();
    rangeOf(sheet, titleRow, 1, 1, 8).merge();
    rangeOf(sheet, titleRow, 1, 1, 1).setValue('TASK DETAIL');
    rangeOf(sheet, titleRow, 1, 1, 8).setBackground(COLOR.PAPER).setFontColor(COLOR.NAVY).setFontWeight('bold');
    var headerRow = titleRow + 1;
    writeBlock(sheet, headerRow, 1, [['Employee', 'Task', 'Frequency', 'Due Date', 'Current Status', 'Overdue Duration', 'Manager Acknowledgement', 'Escalation Status']]);
    rangeOf(sheet, headerRow, 1, 1, 8).setBackground(COLOR.NAVY).setFontColor(COLOR.WHITE).setFontWeight('bold');
    var detail = [];
    for (var t = 0; t < data.tasks.length; t++) {
      var item = data.tasks[t];
      detail.push([
        item.employee,
        item.task,
        item.frequency,
        item.due ? formatDateTime(item.due) : '',
        item.status,
        item.overdueDuration,
        item.acknowledgement,
        item.escalation
      ]);
    }
    if (detail.length) {
      writeBlock(sheet, headerRow + 1, 1, detail);
      for (var d = 0; d < detail.length; d++) {
        var paint = statusColor(detail[d][4]);
        rangeOf(sheet, headerRow + 1 + d, 5, 1, 1).setBackground(paint.bg).setFontColor(paint.font).setFontWeight('bold');
        var escalationPaint = statusColor(detail[d][7]);
        if (detail[d][7] === ESCALATION_STATUS.ESCALATED || detail[d][7] === ESCALATION_STATUS.REVIEW) {
          rangeOf(sheet, headerRow + 1 + d, 8, 1, 1).setBackground(escalationPaint.bg).setFontColor(escalationPaint.font).setFontWeight('bold');
        }
      }
    }
    writeChartSources(sheet, data);
    rebuildCharts(sheet, data);
    return data;
  });
}

function paintDashboardChrome(sheet, data) {
  sheet.setTabColor(COLOR.NAVY);
  rangeOf(sheet, 1, 1, 1, 8).breakApart();
  rangeOf(sheet, 1, 1, 1, 8).merge();
  rangeOf(sheet, 1, 1, 1, 1).setValue(organizationName() + '  ·  Manager Dashboard');
  styleBanner(rangeOf(sheet, 1, 1, 1, 8));
  sheet.setRowHeight(1, 40);
  rangeOf(sheet, 2, 1, 1, 1).setValue(organizationName());
  rangeOf(sheet, 2, 2, 1, 1).setValue('Refreshed');
  rangeOf(sheet, 2, 3, 1, 1).setValue(formatDateTime(data.refreshedAt));
  rangeOf(sheet, 2, 4, 1, 1).setValue('Time zone');
  rangeOf(sheet, 2, 5, 1, 1).setValue(data.timeZone);
  rangeOf(sheet, 2, 6, 1, 1).setValue('Notification mode');
  rangeOf(sheet, 2, 7, 1, 1).setValue(data.mode);
  rangeOf(sheet, 2, 7, 1, 1).setFontWeight('bold');
  if (data.mode === 'TEST') {
    rangeOf(sheet, 2, 7, 1, 2).setBackground(COLOR.AMBER_BG).setFontColor('#8A6A12');
    rangeOf(sheet, 2, 8, 1, 1).setValue('Emails are recorded, not sent');
  } else {
    rangeOf(sheet, 2, 7, 1, 2).setBackground(COLOR.GREEN_BG).setFontColor(COLOR.GREEN);
    rangeOf(sheet, 2, 8, 1, 1).setValue('Live email is enabled');
  }
  sheet.setRowHeight(2, 24);

  sectionLabel(sheet, 4, 'OPERATIONS SNAPSHOT');
  writeBlock(sheet, 5, 1, [['Total Active Tasks', 'Completed Tasks', 'Pending Tasks', 'Overdue Tasks', 'Completion Percentage']]);
  rangeOf(sheet, 5, 1, 1, 5).setFontColor(COLOR.MUTED).setFontWeight('bold').setBackground(COLOR.WHITE);
  sheet.setRowHeight(6, 36);
  rangeOf(sheet, 7, 1, 1, 8).breakApart();
  rangeOf(sheet, 7, 1, 1, 8).merge();
  rangeOf(sheet, 7, 1, 1, 1).setValue('Completed counts every cycle in the Completion Log. Pending and Overdue are the open cycles on Employee Tasks. Completion percentage is completed ÷ (completed + pending + overdue).');
  rangeOf(sheet, 7, 1, 1, 8).setFontColor(COLOR.MUTED).setFontSize(9).setWrap(true);
  sheet.setRowHeight(7, 28);

  sectionLabel(sheet, 8, 'ATTENTION');
  writeBlock(sheet, 9, 1, [['Tasks Awaiting Manager Review', 'Unacknowledged Alerts', 'Leadership Escalations', 'Escalation Review Flags']]);
  rangeOf(sheet, 9, 1, 1, 4).setFontColor(COLOR.MUTED).setFontWeight('bold').setWrap(true).setBackground(COLOR.WHITE);
  sheet.setRowHeight(9, 32);
  sheet.setRowHeight(10, 36);

  sectionLabel(sheet, 12, 'EMPLOYEE WORKLOAD');
  writeBlock(sheet, 13, 1, [['Employee', 'Pending', 'Overdue', 'Open Tasks', 'Awaiting Review']]);
  rangeOf(sheet, 13, 1, 1, 5).setBackground(COLOR.NAVY).setFontColor(COLOR.WHITE).setFontWeight('bold');

  var sla = 'Manager alert ' + getConfigNumber('Manager Alert Delay', 15) +
    ' min after due  ·  Acknowledgement SLA ' + getConfigNumber('Manager Acknowledgement SLA', 4) +
    ' business hours  ·  Leadership escalation ' + getConfigNumber('Leadership Escalation SLA', 24) +
    ' elapsed hours after due  ·  Version ' + ALLO_VERSION;
  rangeOf(sheet, 11, 1, 1, 8).breakApart();
  rangeOf(sheet, 11, 1, 1, 8).merge();
  rangeOf(sheet, 11, 1, 1, 1).setValue(sla);
  rangeOf(sheet, 11, 1, 1, 8).setFontColor(COLOR.MUTED).setFontSize(9);
  try {
    sheet.hideColumns(16, 3);
  } catch (error) {
    Logger.log(error);
  }
}

function sectionLabel(sheet, row, text) {
  rangeOf(sheet, row, 1, 1, 8).breakApart();
  rangeOf(sheet, row, 1, 1, 8).merge();
  rangeOf(sheet, row, 1, 1, 1).setValue(text);
  rangeOf(sheet, row, 1, 1, 8).setBackground(COLOR.PAPER).setFontColor(COLOR.NAVY).setFontWeight('bold').setFontSize(11);
  sheet.setRowHeight(row, 22);
}

function styleKpiValue(sheet, column, font, background, row) {
  var cell = rangeOf(sheet, row || 6, column, 1, 1);
  cell.setFontSize(20).setFontWeight('bold').setFontColor(font).setBackground(background).setHorizontalAlignment('center').setVerticalAlignment('middle');
}

function writeChartSources(sheet, data) {
  var status = [
    ['Status', 'Tasks'],
    [TASK_STATUS.PENDING, data.pending],
    [TASK_STATUS.OVERDUE, data.overdue],
    ['Completed cycles', data.completed]
  ];
  writeBlock(sheet, 4, 16, status);
  var people = [['Employee', 'Pending', 'Overdue']];
  for (var i = 0; i < data.byEmployee.length; i++) {
    people.push([data.byEmployee[i].employee, data.byEmployee[i].pending, data.byEmployee[i].overdue]);
  }
  if (people.length === 1) people.push(['None', 0, 0]);
  writeBlock(sheet, 10, 16, people);
}

function rebuildCharts(sheet, data) {
  var existing = sheet.getCharts();
  for (var i = 0; i < existing.length; i++) sheet.removeChart(existing[i]);
  var statusChart = sheet.newChart()
    .setChartType(Charts.ChartType.PIE)
    .addRange(rangeOf(sheet, 4, 16, 4, 2))
    .setNumHeaders(1)
    .setPosition(4, 6, 0, 0)
    .setOption('title', 'Work mix')
    .setOption('pieHole', 0.45)
    .setOption('colors', ['#E0B44F', '#C0392B', '#1E7F4F'])
    .setOption('backgroundColor', '#FFFFFF')
    .setOption('legend', { position: 'right' })
    .setOption('titleTextStyle', { color: '#0B3A5B', fontSize: 14, bold: true })
    .setOption('width', 360)
    .setOption('height', 220)
    .build();
  var peopleRows = Math.max(data.byEmployee.length + 1, 2);
  var employeeChart = sheet.newChart()
    .setChartType(Charts.ChartType.COLUMN)
    .addRange(rangeOf(sheet, 10, 16, peopleRows, 3))
    .setNumHeaders(1)
    .setPosition(8, 6, 0, 0)
    .setOption('title', 'Pending and overdue by employee')
    .setOption('colors', ['#E0B44F', '#C0392B'])
    .setOption('backgroundColor', '#FFFFFF')
    .setOption('legend', { position: 'top' })
    .setOption('titleTextStyle', { color: '#0B3A5B', fontSize: 14, bold: true })
    .setOption('width', 420)
    .setOption('height', 240)
    .build();
  sheet.insertChart(statusChart);
  sheet.insertChart(employeeChart);
}
