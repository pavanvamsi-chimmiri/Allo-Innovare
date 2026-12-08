/**
 * Allo Innovare — spreadsheet menu.
 * onOpen is a simple trigger, so it only builds the menu. Work that needs
 * authorization lives in the functions the menu calls.
 */

function onOpen() {
  var ui = SpreadsheetApp.getUi();
  ui.createMenu('Allo Innovare')
    .addItem('Submit completions', 'submitCompletionsFromSheet')
    .addItem('Refresh my task list', 'refreshEmployeeViewMenu')
    .addItem('Refresh manager dashboard', 'updateManagerDashboard')
    .addSeparator()
    .addItem('Record manager acknowledgements', 'processManagerReviewSheet')
    .addSeparator()
    .addSubMenu(ui.createMenu('Demonstration')
      .addItem('Restore today\'s demo data', 'demoRestoreToday')
      .addItem('Show daily completion and next cycle', 'demoShowDailyCompletion')
      .addItem('Show 7-day recurrence', 'demoShowWeeklyRecurrence')
      .addItem('Show same-day manager alert (test mode)', 'demoShowSameDayManagerAlert')
      .addItem('Show leadership escalation (test mode)', 'demoShowLeadershipEscalation')
      .addItem('Run all 8 assignment tests', 'runAllAssignmentTests'))
    .addSubMenu(ui.createMenu('Automation')
      .addItem('Run hourly automation now', 'runHourlyAutomation')
      .addItem('Run daily reconciliation', 'runDailyAutomation')
      .addItem('Run full system audit', 'showSystemAudit')
      .addItem('Install or repair triggers', 'setupTriggers'))
    .addSeparator()
    .addItem('Run full spreadsheet setup', 'setupSpreadsheet')
    .addToUi();
}

function refreshEmployeeViewMenu() {
  var selected = getSheet(SHEETS.EMPLOYEE).getRange(2, 2).getValue();
  var result = updateEmployeeView(selected || 'All');
  toast(result.employee + ': ' + result.open + ' open task(s).');
  return result;
}

function showSystemAudit() {
  var report = runFullSystemAudit();
  var text = String(report || '');
  toast(text.indexOf('Audit OK') === 0 ? 'Audit OK' : 'Audit found issues. See System Log.');
  return text;
}
