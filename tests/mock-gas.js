/**
 * In-memory Google Apps Script services for local execution of the .gs project.
 * This is a test double, not part of the Apps Script deployment.
 */

var _mailOutbox = [];
var _triggers = [];
var _nextTriggerId = 1;
var _activeEmail = 'employee.a@example.com';
var _effectiveEmail = 'owner@example.com';
var LOGGER_LINES = [];

function cellHasValue(value) {
  return !(value === '' || value == null);
}

function cloneCellValue(value) {
  if (value == null) return '';
  if (Object.prototype.toString.call(value) === '[object Date]') return new Date(value.getTime());
  return value;
}

function makeUser(email) {
  return {
    getEmail: function () {
      return email;
    }
  };
}

function makeProtection(sheet, description) {
  var protection = {
    _description: description || '',
    _warning: false,
    _editors: [],
    _domain: false,
    setDescription: function (value) { this._description = value; return this; },
    getDescription: function () { return this._description; },
    setWarningOnly: function (value) { this._warning = !!value; return this; },
    addEditor: function (user) { this._editors.push(user); return this; },
    removeEditors: function (users) {
      var emails = {};
      for (var i = 0; i < users.length; i++) emails[users[i].getEmail()] = true;
      this._editors = this._editors.filter(function (user) { return !emails[user.getEmail()]; });
      return this;
    },
    getEditors: function () { return this._editors.slice(); },
    canDomainEdit: function () { return this._domain; },
    setDomainEdit: function (value) { this._domain = !!value; return this; },
    remove: function () {
      sheet._protections = sheet._protections.filter(function (item) { return item !== protection; });
    }
  };
  sheet._protections.push(protection);
  return protection;
}

function makeRange(sheet, row, column, numRows, numColumns) {
  var range = {
    getRow: function () { return row; },
    getColumn: function () { return column; },
    getNumRows: function () { return numRows; },
    getNumColumns: function () { return numColumns; },
    getSheet: function () { return sheet; },
    getA1Notation: function () { return columnToLetter(column) + row; },
    getValue: function () { return cloneCellValue(readCell(sheet, row, column).v); },
    getValues: function () {
      var values = [];
      for (var r = 0; r < numRows; r++) {
        var line = [];
        for (var c = 0; c < numColumns; c++) line.push(cloneCellValue(readCell(sheet, row + r, column + c).v));
        values.push(line);
      }
      return values;
    },
    setValue: function (value) {
      for (var r = 0; r < numRows; r++) {
        for (var c = 0; c < numColumns; c++) writeCell(sheet, row + r, column + c, value);
      }
      return range;
    },
    setValues: function (matrix) {
      if (matrix.length !== numRows || (matrix[0] && matrix[0].length !== numColumns)) {
        throw new Error('setValues size ' + matrix.length + 'x' + (matrix[0] ? matrix[0].length : 0) + ' does not match ' + numRows + 'x' + numColumns + ' at ' + sheet.getName() + '!' + range.getA1Notation());
      }
      for (var r = 0; r < numRows; r++) {
        for (var c = 0; c < numColumns; c++) writeCell(sheet, row + r, column + c, matrix[r][c]);
      }
      return range;
    },
    getNote: function () { return readCell(sheet, row, column).note || ''; },
    setNote: function (note) {
      for (var r = 0; r < numRows; r++) {
        for (var c = 0; c < numColumns; c++) ensureCell(sheet, row + r, column + c).note = String(note || '');
      }
      return range;
    },
    clearNote: function () { return range.setNote(''); },
    clearContent: function () {
      for (var r = 0; r < numRows; r++) {
        for (var c = 0; c < numColumns; c++) {
          var cell = sheet._cells[(row + r) + ':' + (column + c)];
          if (cell) cell.v = '';
        }
      }
      return range;
    },
    clear: function () { return range.clearContent().clearNote(); },
    setBackground: function () { return range; },
    setBackgrounds: function () { return range; },
    setFontColor: function () { return range; },
    setFontColors: function () { return range; },
    setFontWeight: function () { return range; },
    setFontSize: function () { return range; },
    setFontFamily: function () { return range; },
    setNumberFormat: function () { return range; },
    setNumberFormats: function () { return range; },
    setHorizontalAlignment: function () { return range; },
    setVerticalAlignment: function () { return range; },
    setWrap: function () { return range; },
    setBorder: function () { return range; },
    setDataValidation: function (validation) { range._validation = validation; return range; },
    clearDataValidations: function () { range._validation = null; return range; },
    setFormula: function () { return range; },
    setFormulas: function () { return range; },
    merge: function () { return range; },
    breakApart: function () { return range; },
    protect: function () { return makeProtection(sheet, ''); },
    createFilter: function () {
      if (sheet._filter) throw new Error('A filter already exists on ' + sheet.getName());
      var filter = {
        _criteria: {},
        setColumnFilterCriteria: function (col, criteria) { this._criteria[col] = criteria; return this; },
        getColumnFilterCriteria: function (col) { return this._criteria[col] || null; },
        remove: function () { sheet._filter = null; }
      };
      sheet._filter = filter;
      return filter;
    }
  };
  return range;
}

function readCell(sheet, row, column) {
  return sheet._cells[row + ':' + column] || { v: '' };
}

function ensureCell(sheet, row, column) {
  var key = row + ':' + column;
  if (!sheet._cells[key]) sheet._cells[key] = { v: '' };
  return sheet._cells[key];
}

function writeCell(sheet, row, column, value) {
  ensureCell(sheet, row, column).v = cloneCellValue(value);
}

function columnToLetter(column) {
  var letters = '';
  var current = column;
  while (current > 0) {
    var remainder = (current - 1) % 26;
    letters = String.fromCharCode(65 + remainder) + letters;
    current = Math.floor((current - 1) / 26);
  }
  return letters;
}

function parseA1(notation) {
  var parts = String(notation).split(':');
  var start = parseCell(parts[0]);
  if (parts.length === 1) return { r: start.r, c: start.c, numRows: 1, numCols: 1 };
  var end = parseCell(parts[1]);
  return { r: start.r, c: start.c, numRows: end.r - start.r + 1, numCols: end.c - start.c + 1 };
}

function parseCell(cell) {
  var match = /^([A-Z]+)(\d+)$/.exec(String(cell).toUpperCase());
  if (!match) throw new Error('Bad A1 notation: ' + cell);
  var column = 0;
  for (var i = 0; i < match[1].length; i++) column = column * 26 + (match[1].charCodeAt(i) - 64);
  return { r: Number(match[2]), c: column };
}

function makeSheet(spreadsheet, name) {
  var sheet = {
    _name: name,
    _cells: {},
    _protections: [],
    _rules: [],
    _charts: [],
    _filter: null,
    _hiddenColumns: [],
    getName: function () { return sheet._name; },
    getParent: function () { return spreadsheet; },
    getSheetId: function () { return name.length; },
    getLastRow: function () {
      var max = 0;
      Object.keys(sheet._cells).forEach(function (key) {
        var row = Number(key.split(':')[0]);
        if (cellHasValue(sheet._cells[key].v) && row > max) max = row;
      });
      return max;
    },
    getLastColumn: function () {
      var max = 0;
      Object.keys(sheet._cells).forEach(function (key) {
        var column = Number(key.split(':')[1]);
        if (cellHasValue(sheet._cells[key].v) && column > max) max = column;
      });
      return max;
    },
    getMaxRows: function () { return 1000; },
    getMaxColumns: function () { return 26; },
    getRange: function (rowOrA1, column, numRows, numColumns) {
      if (typeof rowOrA1 === 'string') {
        var parsed = parseA1(rowOrA1);
        return makeRange(sheet, parsed.r, parsed.c, parsed.numRows, parsed.numCols);
      }
      if (numRows == null) return makeRange(sheet, rowOrA1, column, 1, 1);
      return makeRange(sheet, rowOrA1, column, numRows, numColumns);
    },
    appendRow: function (values) {
      sheet.getRange(sheet.getLastRow() + 1, 1, 1, values.length).setValues([values]);
    },
    setFrozenRows: function () { return sheet; },
    setFrozenColumns: function () { return sheet; },
    setColumnWidth: function () { return sheet; },
    setColumnWidths: function () { return sheet; },
    setRowHeight: function () { return sheet; },
    setTabColor: function () { return sheet; },
    hideColumns: function (start, count) { sheet._hiddenColumns.push([start, count]); return sheet; },
    getProtections: function () { return sheet._protections.slice(); },
    setConditionalFormatRules: function (rules) { sheet._rules = (rules || []).slice(); },
    getConditionalFormatRules: function () { return sheet._rules.slice(); },
    getFilter: function () { return sheet._filter; },
    getCharts: function () { return sheet._charts.slice(); },
    insertChart: function (chart) { sheet._charts.push(chart); return chart; },
    removeChart: function (chart) {
      sheet._charts = sheet._charts.filter(function (item) { return item !== chart; });
    },
    newChart: function () {
      var spec = { options: {}, ranges: [] };
      var builder = {
        setChartType: function (type) { spec.type = type; return builder; },
        addRange: function (range) { spec.ranges.push(range); return builder; },
        setNumHeaders: function (count) { spec.headers = count; return builder; },
        setPosition: function (row, column, x, y) { spec.position = [row, column, x, y]; return builder; },
        setOption: function (key, value) { spec.options[key] = value; return builder; },
        build: function () { return spec; }
      };
      return builder;
    },
    clear: function () { sheet._cells = {}; return sheet; }
  };
  return sheet;
}

function makeSpreadsheet() {
  var spreadsheet = {
    _name: 'Untitled spreadsheet',
    _timezone: 'Etc/UTC',
    _sheets: [],
    _toasts: [],
    getName: function () { return spreadsheet._name; },
    setName: function (name) { spreadsheet._name = name; return spreadsheet; },
    getId: function () { return 'mock-spreadsheet-id'; },
    getUrl: function () { return 'https://docs.google.com/spreadsheets/d/mock-spreadsheet-id/edit'; },
    getSpreadsheetTimeZone: function () { return spreadsheet._timezone; },
    setSpreadsheetTimeZone: function (zone) { spreadsheet._timezone = zone; return spreadsheet; },
    getSheets: function () { return spreadsheet._sheets.slice(); },
    getNumSheets: function () { return spreadsheet._sheets.length; },
    getSheetByName: function (name) {
      for (var i = 0; i < spreadsheet._sheets.length; i++) {
        if (spreadsheet._sheets[i].getName() === name) return spreadsheet._sheets[i];
      }
      return null;
    },
    insertSheet: function (name) {
      var sheet = makeSheet(spreadsheet, name);
      spreadsheet._sheets.push(sheet);
      spreadsheet._active = sheet;
      return sheet;
    },
    deleteSheet: function (sheet) {
      if (spreadsheet._sheets.length <= 1) throw new Error('Cannot delete the last sheet.');
      spreadsheet._sheets = spreadsheet._sheets.filter(function (item) { return item !== sheet; });
      spreadsheet._active = spreadsheet._sheets[0];
    },
    setActiveSheet: function (sheet) { spreadsheet._active = sheet; return sheet; },
    getActiveSheet: function () { return spreadsheet._active || spreadsheet._sheets[0]; },
    moveActiveSheet: function (position) {
      var sheet = spreadsheet._active;
      var index = spreadsheet._sheets.indexOf(sheet);
      if (index < 0) return;
      spreadsheet._sheets.splice(index, 1);
      spreadsheet._sheets.splice(position - 1, 0, sheet);
    },
    toast: function (body, title, timeout) {
      spreadsheet._toasts.push({ body: body, title: title, timeout: timeout });
    }
  };
  spreadsheet.insertSheet('Sheet1');
  return spreadsheet;
}

var _spreadsheet = makeSpreadsheet();

function builderWith(methods) {
  var spec = {};
  var builder = {};
  Object.keys(methods).forEach(function (name) {
    builder[name] = function () {
      methods[name].apply(spec, arguments);
      return builder;
    };
  });
  builder.build = function () { return spec; };
  return builder;
}

var SpreadsheetApp = {
  BorderStyle: { SOLID: 'SOLID' },
  ProtectionType: { RANGE: 'RANGE', SHEET: 'SHEET' },
  getActiveSpreadsheet: function () { return _spreadsheet; },
  getActive: function () { return _spreadsheet; },
  flush: function () {},
  getUi: function () {
    function menu(name) {
      var created = {
        addItem: function () { return created; },
        addSeparator: function () { return created; },
        addSubMenu: function () { return created; },
        addToUi: function () { return created; }
      };
      created._name = name;
      return created;
    }
    return {
      createMenu: menu,
      alert: function (message) { _spreadsheet._toasts.push({ body: String(message), title: 'alert' }); }
    };
  },
  newDataValidation: function () {
    return builderWith({
      requireValueInList: function (list) { this.list = list.slice(); },
      setAllowInvalid: function (value) { this.allowInvalid = value; },
      setHelpText: function (text) { this.help = text; }
    });
  },
  newFilterCriteria: function () {
    return builderWith({
      whenTextEqualTo: function (value) { this.type = 'textEqual'; this.value = value; }
    });
  },
  newConditionalFormatRule: function () {
    return builderWith({
      whenTextEqualTo: function (text) { this.text = text; this.when = 'textEqual'; },
      setBackground: function (color) { this.background = color; },
      setFontColor: function (color) { this.fontColor = color; },
      setBold: function (value) { this.bold = value; },
      setRanges: function (ranges) { this.ranges = ranges; }
    });
  }
};

var Charts = {
  ChartType: { PIE: 'PIE', COLUMN: 'COLUMN', BAR: 'BAR' }
};

var LockService = {
  getScriptLock: function () {
    return {
      waitLock: function () { return true; },
      tryLock: function () { return true; },
      releaseLock: function () {},
      hasLock: function () { return true; }
    };
  }
};

var Session = {
  getActiveUser: function () { return makeUser(_activeEmail); },
  getEffectiveUser: function () { return makeUser(_effectiveEmail); },
  getScriptTimeZone: function () { return _spreadsheet.getSpreadsheetTimeZone() || 'Asia/Kolkata'; }
};

var ScriptApp = {
  getProjectTriggers: function () {
    return _triggers.map(function (spec) {
      return {
        _id: spec.id,
        _spec: spec,
        getHandlerFunction: function () { return spec.handler; }
      };
    });
  },
  deleteTrigger: function (trigger) {
    _triggers = _triggers.filter(function (spec) { return spec.id !== trigger._id; });
  },
  newTrigger: function (handler) {
    var spec = { id: _nextTriggerId++, handler: handler };
    return {
      timeBased: function () {
        spec.source = 'CLOCK';
        var builder = {
          everyHours: function (hours) { spec.everyHours = hours; return builder; },
          everyDays: function (days) { spec.everyDays = days; return builder; },
          atHour: function (hour) { spec.atHour = hour; return builder; },
          after: function (ms) { spec.after = ms; return builder; },
          create: function () { _triggers.push(spec); return { _id: spec.id, _spec: spec, getHandlerFunction: function () { return spec.handler; } }; }
        };
        return builder;
      },
      forSpreadsheet: function () {
        spec.source = 'SPREADSHEET';
        return {
          onEdit: function () {
            return {
              create: function () {
                _triggers.push(spec);
                return { _id: spec.id, _spec: spec, getHandlerFunction: function () { return spec.handler; } };
              }
            };
          }
        };
      }
    };
  }
};

var MailApp = {
  sendEmail: function (recipient, subject, body, options) {
    if (recipient && typeof recipient === 'object') _mailOutbox.push(recipient);
    else _mailOutbox.push({ to: recipient, subject: subject, body: body, options: options || null });
  },
  getRemainingDailyQuota: function () { return 100; }
};

var Logger = {
  log: function (message) { LOGGER_LINES.push(String(message)); }
};

function formatDate(date, timeZone, pattern) {
  var value = date instanceof Date ? date : new Date(date);
  var parts = {};
  new Intl.DateTimeFormat('en-US', {
    timeZone: timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    weekday: 'short'
  }).formatToParts(value).forEach(function (part) {
    parts[part.type] = part.value;
  });
  var hour = parts.hour === '24' ? '00' : parts.hour;
  var monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var tokens = {
    yyyy: parts.year,
    MMM: monthNames[Number(parts.month) - 1],
    MM: parts.month,
    dd: parts.day,
    HH: hour,
    mm: parts.minute,
    ss: parts.second,
    EEE: parts.weekday
  };
  return String(pattern).replace(/yyyy|MMM|MM|dd|HH|mm|ss|EEE/g, function (token) {
    return tokens[token];
  });
}

var Utilities = {
  formatDate: formatDate,
  getUuid: function () { return 'uuid-' + Math.random().toString(16).slice(2); },
  sleep: function () {}
};

function TEST_MAIL_OUTBOX() { return _mailOutbox; }
function TEST_SET_USER(email) { _activeEmail = email; }
function TEST_LOGGER() { return LOGGER_LINES; }

function DUMP_SHEET(name) {
  var sheet = _spreadsheet.getSheetByName(name);
  if (!sheet) return 'Missing sheet ' + name;
  var lastRow = Math.max(sheet.getLastRow(), 1);
  var lastColumn = Math.max(sheet.getLastColumn(), 1);
  var values = sheet.getRange(1, 1, lastRow, lastColumn).getValues();
  var lines = [name];
  for (var r = 0; r < values.length; r++) {
    lines.push((r + 1) + ' | ' + values[r].map(function (value) {
      if (value instanceof Date) return value.toISOString();
      return String(value);
    }).join(' | '));
  }
  return lines.join('\n');
}
