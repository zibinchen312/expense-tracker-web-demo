import type { Expense, ExpensesResponse, ExpenseConfig, ExpenseInput, MutationResponse } from "./types";

const endpoint = import.meta.env.VITE_APPS_SCRIPT_URL?.trim();

declare global {
  interface Window {
    __expenseJsonpCallbacks?: Record<string, (payload: any) => void>;
  }
}

function jsonp<T>(action: string, params: Record<string, string> = {}): Promise<T> {
  if (!endpoint) return Promise.reject(new Error("Apps Script URL is not configured. Add VITE_APPS_SCRIPT_URL to your .env file."));
  return new Promise((resolve, reject) => {
    const callbackName = `expenseCallback_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const callbacks = (window.__expenseJsonpCallbacks ??= {});
    let script: HTMLScriptElement | undefined;
    const timeout = window.setTimeout(() => { cleanup(); reject(new Error("The request timed out. Check your Apps Script deployment URL and access settings.")); }, 20000);
    const cleanup = () => { delete callbacks[callbackName]; script?.remove(); window.clearTimeout(timeout); };
    callbacks[callbackName] = (payload) => {
      cleanup();
      if (!payload?.ok) reject(new Error(payload?.error || "Apps Script returned an error."));
      else resolve(payload as T);
    };
    const url = new URL(endpoint);
    url.searchParams.set("action", action);
    url.searchParams.set("callback", `window.__expenseJsonpCallbacks.${callbackName}`);
    Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, value));
    script = document.createElement("script");
    script.src = url.toString();
    script.onerror = () => { cleanup(); reject(new Error("Could not reach Apps Script. Check the deployed Web App URL and permissions.")); };
    document.body.appendChild(script);
  });
}

export async function getExpenses(): Promise<Expense[]> {
  const payload = await jsonp<ExpensesResponse>("getExpenses");
  return payload.expenses ?? [];
}

export async function getExpenseConfig(): Promise<ExpenseConfig> {
  return jsonp<ExpenseConfig>("getConfig");
}

function writeToken(): string {
  let token = sessionStorage.getItem("expenseTrackerWriteToken");
  if (!token) {
    token = window.prompt("Enter the write key configured in Apps Script (Script Properties → EXPENSE_WRITE_TOKEN):")?.trim() || "";
    if (token) sessionStorage.setItem("expenseTrackerWriteToken", token);
  }
  if (!token) throw new Error("A write key is required to change spreadsheet records.");
  return token;
}

export async function saveExpense(input: ExpenseInput, id?: string): Promise<void> {
  const action = id ? "updateExpense" : "addExpense";
  const payload = await jsonp<MutationResponse>(action, { token: writeToken(), data: JSON.stringify(input), ...(id ? { id } : {}) });
  if (!payload.ok) {
    if (payload.error?.toLowerCase().includes("write key is incorrect")) sessionStorage.removeItem("expenseTrackerWriteToken");
    throw new Error(payload.error || "Could not save expense.");
  }
}

export async function deleteExpense(id: string): Promise<void> {
  const payload = await jsonp<MutationResponse>("deleteExpense", { token: writeToken(), id });
  if (!payload.ok) {
    if (payload.error?.toLowerCase().includes("write key is incorrect")) sessionStorage.removeItem("expenseTrackerWriteToken");
    throw new Error(payload.error || "Could not delete expense.");
  }
}
