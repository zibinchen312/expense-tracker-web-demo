
import { useCallback, useEffect, useState } from "react";
import {
  ChartPie,
  CircleDollarSign,
  FileSpreadsheet,
  LoaderCircle,
  RefreshCw,
  Wallet,
} from "lucide-react";

import {
  deleteExpense,
  getExpenseConfig,
  getExpenses,
  saveExpense,
} from "./api";

import type {
  Expense,
  ExpenseConfig,
  ExpenseInput,
} from "./types";

import Expenses from "./pages/Expenses";
import Settlements from "./pages/Settlements";
import CategorySummary from "./pages/CategorySummary";

type Page = "expenses" | "settlements" | "category-summary";

function App() {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [activePage, setActivePage] = useState<Page>("expenses");

  const [config, setConfig] = useState<ExpenseConfig>({
    ok: true,
    members: [],
    categories: [],
    currencies: [],
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const loadExpenses = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [data, settings] = await Promise.all([
        getExpenses(),
        getExpenseConfig(),
      ]);

      setExpenses(data);
      setConfig(settings);
      setLastUpdated(new Date());
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while loading expenses."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadExpenses();
  }, [loadExpenses]);

  const handleSave = async (
    input: ExpenseInput,
    editingId?: string
  ) => {
    setSaving(true);
    setError("");
    setNotice("");

    try {
      await saveExpense(input, editingId);

      setNotice(
        editingId
          ? "Expense updated successfully."
          : "Expense added successfully."
      );

      await loadExpenses();
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to save expense.";

      setError(message);
      throw err;
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (expense: Expense) => {
    setSaving(true);
    setError("");
    setNotice("");

    try {
      await deleteExpense(expense.id);
      setNotice("Expense deleted.");
      await loadExpenses();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Unable to delete expense.";
      setError(message);
      throw err;
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">
            <Wallet size={21} />
          </div>
          <div>
            <strong>Expense Tracker</strong>
            <span>Shared expenses</span>
          </div>
        </div>

        <div className="workspace-label">WORKSPACE</div>

        <nav className="nav-list" aria-label="Main navigation">
          <button
            className={`nav-item ${
              activePage === "expenses" ? "active" : ""
            }`}
            onClick={() => setActivePage("expenses")}
          >
            <FileSpreadsheet size={18} />
            Expenses
            <span className="nav-count">{expenses.length}</span>
          </button>

          <button
            className={`nav-item ${
              activePage === "settlements" ? "active" : ""
            }`}
            onClick={() => setActivePage("settlements")}
          >
            <CircleDollarSign size={18} />
            Settlements
          </button>

          <button
            className={`nav-item ${
              activePage === "category-summary" ? "active" : ""
            }`}
            onClick={() => setActivePage("category-summary")}
          >
            <ChartPie size={18} />
            Category Summary
          </button>

          <button
            className="nav-item disabled"
            title="Planned for a later version"
          >
            <FileSpreadsheet size={18} />
            Dashboard
            <span className="soon">Soon</span>
          </button>
        </nav>

        <div className="sidebar-bottom">
          <div className="connection-indicator">
            <span
              className={
                error
                  ? "dot red"
                  : loading || saving
                    ? "dot amber"
                    : "dot green"
              }
            />
            {error
              ? "Connection issue"
              : loading
                ? "Connecting…"
                : saving
                  ? "Saving…"
                  : "Google Sheets API"}
          </div>
          <p>Shared expense management</p>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div className="breadcrumb">
            Workspace <span>/</span>{" "}
            <strong>
              {activePage === "expenses"
                ? "Expenses"
                : activePage === "settlements"
                  ? "Settlements"
                  : "Category Summary"}
            </strong>
          </div>

          <button
            className="refresh-button"
            onClick={() => void loadExpenses()}
            disabled={loading || saving}
          >
            {loading ? (
              <LoaderCircle className="spin" size={16} />
            ) : (
              <RefreshCw size={16} />
            )}
            Refresh data
          </button>
        </header>

        {activePage === "expenses" ? (
          <Expenses
            expenses={expenses}
            config={config}
            loading={loading}
            error={error}
            notice={notice}
            lastUpdated={lastUpdated}
            onRefresh={() => void loadExpenses()}
            onSave={handleSave}
            onDelete={handleDelete}
            onDismissNotice={() => setNotice("")}
          />
        ) : activePage === "settlements" ? (
          <Settlements
            expenses={expenses}
            members={config.members}
          />
        ) : (
          <CategorySummary expenses={expenses} />
        )}
      </main>
    </div>
  );
}

export default App;
