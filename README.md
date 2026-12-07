# Group Expense Tracker — React + TypeScript

This version connects the React website to the `Expenses_Log_New` Google Sheets tab and supports **adding, editing, and deleting expense rows**.

## Features

- Read and display expense records from Google Sheets.
- Add, edit, and delete expense records from the website.
- Search and filter expenses.
- Read member names from the member-column headers and currencies from `Settings_FX!A2:A4`.
- Convert the original amount to USD using the current rate in `Settings_FX!B2:B4`.
- Split the USD amount equally among selected participants, distributing leftover cents fairly.
- Keep the integrity-check formula in the sheet so manual changes to individual shares remain checkable.
- Use a script lock around writes to reduce simultaneous-write conflicts.

## Important: protect the spreadsheet

This is still a **prototype integration**, not a production-secure financial system. It uses JSONP GET requests to communicate with Apps Script because the existing browser connection is JSONP-based. Write requests therefore place the entered write key and expense data in the request URL. The key is a basic guard against accidental/unwanted writes, **not strong authentication**; it can be inspected by someone using the browser and should not be treated as a secret once entered.

Do not use this version for sensitive financial records or share it publicly. For a real team deployment, replace this JSONP write mechanism with a backend that authenticates each team member (for example, a server/API using Google OAuth or Supabase Auth) and performs the Google Sheets operations server-side.

## 1. Update the Apps Script project

1. Open the Google Sheet.
2. Choose **Extensions → Apps Script**.
3. Add a **new script file** named `WebApi` (Apps Script will create `WebApi.gs`).
4. Copy the contents of `apps-script/WebApi.gs` in this project into that new file.
5. **Do not delete or replace your existing `onEdit`, `MINIMIZE_DEBTS`, or other spreadsheet automation code.** The API file is designed to coexist with those functions.
6. In `WebApi.gs`, replace `PASTE_YOUR_GOOGLE_SPREADSHEET_ID_HERE` with the spreadsheet ID from the Google Sheets URL (the text between `/d/` and `/edit`).
7. In Apps Script, open **Project Settings → Script Properties → Add script property**:
   - Property: `EXPENSE_WRITE_TOKEN`
   - Value: create a long, random phrase for this prototype, for example a randomly generated 30+ character string.
8. Save the Apps Script project.
9. Choose **Deploy → Manage deployments → Edit** on the existing Web App deployment, select **New version**, and deploy. If you do not have a deployment yet, choose **Deploy → New deployment → Web app**.
10. Keep the same deployment URL if editing the existing deployment. The website uses the URL ending in `/exec`.

The script expects these columns in `Expenses_Log_New`: `Date`, `Category`, `Description`, `Paid By`, `Amount`, `Currency`, `Base (USD)`, `Share Involved`, member columns, `Integrity Check`, and `Note`. It detects member columns between `Share Involved` and `Integrity Check`.

It reads currency conversion rates from `Settings_FX!A2:B4`, where column A contains currency codes and column B contains the USD conversion rate for one unit of that currency. For example, if 1 RWF = 0.0007 USD, the RWF rate should be `0.0007`.

## 2. Configure the React website

Create or update `.env` in the project root:

```env
VITE_APPS_SCRIPT_URL=https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec
```

Keep your existing Apps Script URL if it has not changed. Do not put the write token in `.env`; the website asks for it the first time you add, edit, or delete an expense and keeps it in the current browser tab's session storage.

Install and run:

```bash
npm install
npm run dev
```

Open the local URL printed by Vite, usually `http://localhost:5173`.

## 3. How the expense form works

- **Paid by** must match one of the member names in the sheet header.
- **Participants** determines whose individual share columns receive the split.
- The amount is converted to USD using the rate currently stored in `Settings_FX`.
- The USD amount is split equally among selected participants. Remaining cents are distributed one cent at a time.
- Editing an expense recalculates its USD base and resets its participant shares to an equal split. If you need a custom split, adjust the individual member share cells directly in Google Sheets after saving.
- Deleting an expense permanently deletes its spreadsheet row. The website asks for confirmation first.

## 4. Build for deployment

```bash
npm run build
```

The production site is generated in `dist/` and can be hosted on Vercel, Netlify, or another static host. The security warning above still applies: use a properly authenticated backend before deploying this as a real shared financial app.
