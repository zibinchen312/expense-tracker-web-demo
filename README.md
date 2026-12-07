# Expense Tracker — React + TypeScript

This version connects the React website to the `Expenses_Log` Google Sheets tab and supports **adding, editing, and deleting expense rows**.

## Features

- Read and display expense records from Google Sheets.
- Add, edit, and delete expense records from the website.
- Search and filter expenses.
- Read member names from the member-column headers and currencies from `Settings_FX!A2:A4`.
- Convert the original amount to USD using the current rate in `Settings_FX!B2:B4`.
- Split the USD amount equally among selected participants, distributing leftover cents fairly.
- Keep the integrity-check formula in the sheet so manual changes to individual shares remain checkable.

## Important: protect the spreadsheet

This is still a **prototype integration**, not a production-secure financial system. It uses JSONP GET requests to communicate with Apps Script because the existing browser connection is JSONP-based. Write requests therefore place the entered write key and expense data in the request URL. The key is a basic guard against accidental/unwanted writes, **not strong authentication**; it can be inspected by someone using the browser and should not be treated as a secret once entered.

Do not use this version for sensitive financial records or share it publicly. For a real team deployment, replace this JSONP write mechanism with a backend that authenticates each team member (for example, a server/API using Google OAuth or Supabase Auth) and performs the Google Sheets operations server-side.
