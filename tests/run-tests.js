const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.resolve(__dirname, '..');
const project = path.join(root, 'Allo-Innovare-Task-Automation');
const files = [
  'tests/mock-gas.js',
  'Allo-Innovare-Task-Automation/Config.gs',
  'Allo-Innovare-Task-Automation/Setup.gs',
  'Allo-Innovare-Task-Automation/TaskEngine.gs',
  'Allo-Innovare-Task-Automation/Completion.gs',
  'Allo-Innovare-Task-Automation/Notifications.gs',
  'Allo-Innovare-Task-Automation/Escalation.gs',
  'Allo-Innovare-Task-Automation/Dashboard.gs',
  'Allo-Innovare-Task-Automation/Triggers.gs',
  'Allo-Innovare-Task-Automation/Testing.gs',
  'Allo-Innovare-Task-Automation/Code.gs'
];

const required = [
  'setupSpreadsheet', 'createSheets', 'initializeHeaders', 'insertDummyData',
  'setupDataValidation', 'setupConditionalFormatting', 'setupDashboard', 'setupTriggers',
  'processTaskCompletion', 'validateCompletion', 'generateNextCycle', 'updateEmployeeView',
  'updateManagerDashboard', 'checkPendingTasks', 'sendManagerAlerts', 'checkManagerAcknowledgement',
  'sendLeadershipEscalation', 'preventDuplicateNotifications', 'writeCompletionLog',
  'getEmployeeTasks', 'getManagerDashboardData', 'runDailyAutomation', 'runFullSystemAudit'
];

function scanTopLevelBindings(source, file) {
  const problems = [];
  source.split(/\r?\n/).forEach(function (line, index) {
    if (/^(const|let|class)\s+/.test(line)) problems.push(file + ':' + (index + 1) + ' uses file-scoped ' + line.split(/\s+/)[0]);
  });
  return problems;
}

const bindingProblems = [];
files.forEach(function (file) {
  if (!file.endsWith('.gs')) return;
  bindingProblems.push.apply(bindingProblems, scanTopLevelBindings(fs.readFileSync(path.join(root, file), 'utf8'), file));
});
if (bindingProblems.length) {
  console.error(bindingProblems.join('\n'));
  process.exit(1);
}

const context = vm.createContext({ console: console });
files.forEach(function (file) {
  const source = fs.readFileSync(path.join(root, file), 'utf8');
  try {
    vm.runInContext(source, context, { filename: file });
  } catch (error) {
    console.error('Failed to load ' + file);
    console.error(error && error.stack ? error.stack : error);
    process.exit(1);
  }
});

const missing = required.filter(function (name) { return typeof context[name] !== 'function'; });
if (missing.length) {
  console.error('Missing functions: ' + missing.join(', '));
  process.exit(1);
}

try {
  context.onOpen();
  const setupMessage = context.setupSpreadsheet();
  console.log(setupMessage);
  const results = context.runAllAssignmentTests();
  console.log('\nAssignment test results\n');
  let failed = 0;
  results.forEach(function (result) {
    if (!result.pass) failed++;
    console.log((result.pass ? 'PASS' : 'FAIL') + '  ' + result.id + '  ' + result.scenario);
    console.log('  Expected: ' + result.expected);
    console.log('  Actual:   ' + result.actual);
    if (result.remarks) console.log('  Remarks:  ' + result.remarks);
  });
  if (failed) {
    console.error('\n' + failed + ' test(s) failed.\n');
    ['Employee Tasks', 'Completion Log', 'Manager Review', 'Notification Log', 'Configuration', 'Test Results', 'System Log'].forEach(function (name) {
      console.error('\n' + context.DUMP_SHEET(name));
    });
    const logs = context.TEST_LOGGER();
    console.error('\nRecent log lines:\n' + logs.slice(-40).join('\n'));
    process.exit(1);
  }
  const serial = context.toDate(46357.7083333333);
  if (context.formatMinute(serial) !== '2026-12-01 17:00') {
    console.error('Sheets serial parsed as ' + context.formatMinute(serial));
    process.exit(1);
  }
  if (context.zonedTimestamp(serial).indexOf('+05:30') === -1) {
    console.error('Clock stamp was ' + context.zonedTimestamp(serial));
    process.exit(1);
  }
  console.log('\n' + results.length + ' assignment tests passed.');
  console.log(context.testOneTimeStaysCompleted());
  const outbox = context.TEST_MAIL_OUTBOX();
  if (outbox.length) {
    console.error('TEST mode called MailApp ' + outbox.length + ' time(s).');
    process.exit(1);
  }
} catch (error) {
  console.error(error && error.stack ? error.stack : error);
  try {
    console.error(context.DUMP_SHEET('System Log'));
  } catch (dumpError) {
    console.error(dumpError);
  }
  process.exit(1);
}
