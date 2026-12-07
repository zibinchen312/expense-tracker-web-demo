/**
 * Group Ledger API for the React expense tracker.
 * Sheet layout is detected from the header row. Expected fixed columns:
 * Date, Category, Description, Paid By, Amount, Currency, Base (USD),
 * Share Involved, member columns, Integrity Check, Note.
 * FX rates are read from Settings_FX!A2:B4 (USD value per 1 unit).
 */
const SPREADSHEET_ID = "1Taj5YBBCBXmwTIvYwYZQTz5OoobF-v0zZTScjAe0z2I";
const EXPENSES_SHEET_NAME = "Expenses_Log";
const FX_SHEET_NAME = "Settings_FX";

function doGet(e) {
  const params = (e && e.parameter) || {};
  const action = params.action || "getExpenses";
  const callback = params.callback;
  let payload;
  try {
    switch (action) {
      case "getExpenses":
        payload = {
          ok: true,
          sheet: EXPENSES_SHEET_NAME,
          expenses: getExpenses_(),
        };
        break;
      case "getConfig":
        payload = Object.assign({ ok: true }, getConfig_());
        break;
      case "addExpense":
      case "updateExpense":
      case "deleteExpense":
        verifyWriteToken_(params.token);
        payload = withScriptLock_(function () {
          if (action === "deleteExpense") return deleteExpense_(params.id);
          const input = parseExpenseInput_(params.data);
          if (action === "addExpense") return addExpense_(input);
          return updateExpense_(params.id, input);
        });
        break;
      default:
        throw new Error("Unsupported action: " + action);
    }
  } catch (error) {
    payload = {
      ok: false,
      error: error && error.message ? error.message : String(error),
    };
  }

  const json = JSON.stringify(payload);
  if (callback) {
    if (
      !/^window\.__expenseJsonpCallbacks\.expenseCallback_[A-Za-z0-9_]+$/.test(
        callback,
      )
    ) {
      return ContentService.createTextOutput(
        JSON.stringify({ ok: false, error: "Invalid callback." }),
      ).setMimeType(ContentService.MimeType.JSON);
    }
    return ContentService.createTextOutput(
      callback + "(" + json + ");",
    ).setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(json).setMimeType(
    ContentService.MimeType.JSON,
  );
}

function getSpreadsheet_() {
  if (SPREADSHEET_ID === "PASTE_YOUR_GOOGLE_SPREADSHEET_ID_HERE")
    throw new Error("Set SPREADSHEET_ID in Code.gs before deploying.");
  return SpreadsheetApp.openById(SPREADSHEET_ID);
}

function getSheetInfo_() {
  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName(EXPENSES_SHEET_NAME);
  if (!sheet) throw new Error("Sheet not found: " + EXPENSES_SHEET_NAME);
  const lastCol = sheet.getLastColumn();
  if (!lastCol) throw new Error("The expense sheet has no header row.");
  const headers = sheet
    .getRange(1, 1, 1, lastCol)
    .getDisplayValues()[0]
    .map((h) => String(h).trim());
  const index = {};
  headers.forEach((header, i) => {
    if (header) index[header.toLowerCase()] = i;
  });
  const required = [
    "date",
    "category",
    "description",
    "paid by",
    "amount",
    "currency",
    "base (usd)",
    "share involved",
  ];
  const missing = required.filter((h) => index[h] === undefined);
  if (missing.length)
    throw new Error("Missing expected column(s): " + missing.join(", "));
  const shareStart = index["share involved"] + 1;
  const integrityIndex =
    index["integrity check"] === undefined
      ? headers.findIndex(
          (h, i) => i >= shareStart && /integrity check/i.test(h),
        )
      : index["integrity check"];
  const noteIndex = index["note"] === undefined ? -1 : index["note"];
  const shareEnd =
    integrityIndex >= 0
      ? integrityIndex - 1
      : Math.min(shareStart + 8, lastCol - (noteIndex >= 0 ? 1 : 0));
  const memberIndices = [];
  for (let i = shareStart; i <= shareEnd; i++)
    if (headers[i]) memberIndices.push({ index: i, name: headers[i] });
  if (!memberIndices.length)
    throw new Error("No member columns were found after Share Involved.");
  return {
    ss,
    sheet,
    headers,
    index,
    lastCol,
    memberIndices,
    integrityIndex,
    noteIndex,
  };
}

function getExpenses_() {
  const info = getSheetInfo_();
  const lastRow = info.sheet.getLastRow();
  if (lastRow < 2) return [];
  const values = info.sheet
    .getRange(2, 1, lastRow - 1, info.lastCol)
    .getValues();
  return values
    .map((row, offset) => {
      const participants = splitMembers_(row[info.index["share involved"]]);
      return {
        id: String(offset + 2),
        date: formatDate_(row[info.index.date]),
        category: String(row[info.index.category] || "").trim(),
        description: String(row[info.index.description] || "").trim(),
        paidBy: String(row[info.index["paid by"]] || "").trim(),
        amount: numberOrNull_(row[info.index.amount]),
        currency: String(row[info.index.currency] || "").trim(),
        baseUsd: numberOrNull_(row[info.index["base (usd)"]]),
        participants: participants.join(", "),
        note:
          info.noteIndex < 0 ? "" : String(row[info.noteIndex] || "").trim(),
        integrityCheck:
          info.integrityIndex < 0
            ? null
            : numberOrNull_(row[info.integrityIndex]),
        memberShares: info.memberIndices.reduce(function (shares, member) {
          shares[member.name] = numberOrNull_(row[member.index]) || 0;
          return shares;
        }, {}),
      };
    })
    .filter(
      (expense) =>
        expense.date ||
        expense.description ||
        expense.paidBy ||
        expense.amount !== null ||
        expense.baseUsd !== null,
    )
    .reverse();
}

function getConfig_() {
  const info = getSheetInfo_();
  const lastRow = info.sheet.getLastRow();
  const fxSheet = info.ss.getSheetByName(FX_SHEET_NAME);
  if (!fxSheet) throw new Error("Sheet not found: " + FX_SHEET_NAME);
  const currencies = fxSheet
    .getRange("A2:A4")
    .getDisplayValues()
    .flat()
    .map((x) => String(x).trim())
    .filter(Boolean);
  const categories =
    fxSheet.getLastRow() >= 2
      ? fxSheet
          .getRange(2, 8, lastRow - 1, 1) // Row 2, Column 8 (H), through lastRow
          .getValues()
          .flat()
          .map((val) => String(val).trim())
          .filter(Boolean) // Removes any blank cells at the bottom of column H
      : [];
  return {
    members: info.memberIndices.map((x) => x.name),
    categories: categories,
    currencies: currencies,
  };
}

function parseExpenseInput_(raw) {
  if (!raw) throw new Error("Expense details are missing.");
  const input = JSON.parse(raw);
  const date = String(input.date || "").trim();
  const category = String(input.category || "").trim();
  const description = String(input.description || "").trim();
  const paidBy = String(input.paidBy || "").trim();
  const currency = String(input.currency || "").trim();
  const amount = Number(input.amount);
  const participants = Array.isArray(input.participants)
    ? input.participants.map((x) => String(x).trim()).filter(Boolean)
    : [];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date))
    throw new Error("Enter a valid expense date.");
  if (
    !category ||
    !description ||
    !paidBy ||
    !currency ||
    !Number.isFinite(amount) ||
    amount <= 0
  )
    throw new Error("Complete all required expense fields.");
  if (!participants.length) throw new Error("Select at least one participant.");
  return {
    date,
    category,
    description,
    paidBy,
    currency,
    amount,
    participants: Array.from(new Set(participants)),
    note: String(input.note || "").trim(),
  };
}

function addExpense_(input) {
  const info = getSheetInfo_();
  const row = Math.max(2, info.sheet.getLastRow() + 1);
  writeExpenseRow_(info, row, input);
  return { ok: true, id: String(row), message: "Expense added." };
}

function updateExpense_(id, input) {
  const info = getSheetInfo_();
  const row = validateRowId_(id, info.sheet.getLastRow());
  writeExpenseRow_(info, row, input);
  return { ok: true, id: String(row), message: "Expense updated." };
}

function deleteExpense_(id) {
  const info = getSheetInfo_();
  const row = validateRowId_(id, info.sheet.getLastRow());
  info.sheet.deleteRow(row);
  return { ok: true, message: "Expense deleted." };
}

function writeExpenseRow_(info, rowNumber, input) {
  const memberNames = info.memberIndices.map((x) => x.name);
  const invalid = input.participants.filter(
    (name) => memberNames.indexOf(name) === -1,
  );
  if (invalid.length)
    throw new Error("Unknown participant(s): " + invalid.join(", "));
  if (memberNames.indexOf(input.paidBy) === -1)
    throw new Error("The payer must match a member in the sheet header.");

  const fxSheet = info.ss.getSheetByName(FX_SHEET_NAME);
  if (!fxSheet) throw new Error("Sheet not found: " + FX_SHEET_NAME);
  const fxRows = fxSheet.getRange("A2:B4").getValues();
  let rate = null;
  fxRows.forEach((r) => {
    if (String(r[0]).trim() === input.currency) rate = Number(r[1]);
  });
  if (rate === null || !Number.isFinite(rate) || rate <= 0)
    throw new Error(
      "No valid exchange rate found for " +
        input.currency +
        " in Settings_FX!A2:B4.",
    );

  const baseUsd = Math.round(input.amount * rate * 100) / 100;
  const shares = splitCents_(
    Math.round(baseUsd * 100),
    input.participants.length,
  );
  const rowValues = new Array(info.lastCol).fill("");
  rowValues[info.index.date] = new Date(input.date + "T12:00:00");
  rowValues[info.index.category] = input.category;
  rowValues[info.index.description] = input.description;
  rowValues[info.index["paid by"]] = input.paidBy;
  rowValues[info.index.amount] = input.amount;
  rowValues[info.index.currency] = input.currency;
  rowValues[info.index["base (usd)"]] = baseUsd;
  rowValues[info.index["share involved"]] = input.participants.join(", ");
  info.memberIndices.forEach((member, i) => {
    const selectedIndex = input.participants.indexOf(member.name);
    rowValues[member.index] =
      selectedIndex >= 0 ? shares[selectedIndex] / 100 : 0;
  });
  if (info.noteIndex >= 0) rowValues[info.noteIndex] = input.note;
  info.sheet.getRange(rowNumber, 1, 1, info.lastCol).setValues([rowValues]);

  // Keep the integrity check live so manual share adjustments in Sheets remain visible.
  if (info.integrityIndex >= 0) {
    const shareCols = info.memberIndices.map((m) => columnLetter_(m.index + 1));
    const formula =
      "=" +
      columnLetter_(info.index["base (usd)"] + 1) +
      rowNumber +
      "-SUM(" +
      shareCols[0] +
      rowNumber +
      ":" +
      shareCols[shareCols.length - 1] +
      rowNumber +
      ")";
    info.sheet.getRange(rowNumber, info.integrityIndex + 1).setFormula(formula);
  }
  info.sheet
    .getRange(rowNumber, info.index.date + 1)
    .setNumberFormat("yyyy-mm-dd");
}

function splitCents_(totalCents, count) {
  const base = Math.floor(totalCents / count);
  const remainder = totalCents % count;
  return Array.from(
    { length: count },
    (_, i) => base + (i < remainder ? 1 : 0),
  );
}

function validateRowId_(id, lastRow) {
  const row = Number(id);
  if (!Number.isInteger(row) || row < 2 || row > lastRow)
    throw new Error(
      "This expense record could not be found. Refresh the table and try again.",
    );
  return row;
}

function verifyWriteToken_(token) {
  const expected = PropertiesService.getScriptProperties().getProperty(
    "EXPENSE_WRITE_TOKEN",
  );
  if (!expected)
    throw new Error(
      "Write access is not configured. Add EXPENSE_WRITE_TOKEN in Apps Script Project Settings → Script Properties.",
    );
  if (!token || token !== expected)
    throw new Error("The write key is incorrect. Please try again.");
}

function withScriptLock_(callback) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    return callback();
  } finally {
    lock.releaseLock();
  }
}

function splitMembers_(value) {
  if (value === null || value === undefined || value === "") return [];
  return String(value)
    .split(/[,\n;]+/)
    .map((x) => x.trim())
    .filter(Boolean);
}
function numberOrNull_(value) {
  if (value === "" || value === null || value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}
function formatDate_(value) {
  if (!value) return "";
  if (
    Object.prototype.toString.call(value) === "[object Date]" &&
    !isNaN(value.getTime())
  )
    return Utilities.formatDate(
      value,
      Session.getScriptTimeZone(),
      "yyyy-MM-dd",
    );
  return String(value);
}
function columnLetter_(column) {
  let letter = "";
  while (column > 0) {
    const rem = (column - 1) % 26;
    letter = String.fromCharCode(65 + rem) + letter;
    column = Math.floor((column - 1) / 26);
  }
  return letter;
}
