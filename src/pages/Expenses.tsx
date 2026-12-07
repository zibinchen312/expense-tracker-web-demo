import { useMemo, useState } from "react";
import type { FormEvent } from "react";
import { AlertCircle, CalendarDays, ChevronDown, FileSpreadsheet, LoaderCircle, Plus, Search, X, Pencil, Trash2, CircleDollarSign } from "lucide-react";
import type { Expense, ExpenseConfig, ExpenseInput } from "../types";

type Props = {
  expenses: Expense[];
  config: ExpenseConfig;
  loading: boolean;
  error: string;
  notice: string;
  lastUpdated: Date | null;
  onRefresh: () => void;
  onSave: (input: ExpenseInput, editingId?: string) => Promise<void>;
  onDelete: (expense: Expense) => Promise<void>;
  onDismissNotice: () => void;
};

const money = (value: number | null, currency = "USD") => {
  if (value === null || Number.isNaN(value)) return "—";
  try { return new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 2 }).format(value); }
  catch { return `${value.toFixed(2)} ${currency}`; }
};
const today = () => new Date().toLocaleDateString("en-CA");
const emptyForm = (): ExpenseInput => ({ date: today(), category: "Food & Dining", description: "", paidBy: "", amount: 0, currency: "RWF", participants: [], note: "" });

export default function Expenses({ expenses, config, loading, error, notice, lastUpdated, onRefresh, onSave, onDelete, onDismissNotice }: Props) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All categories");
  const [currency, setCurrency] = useState("All currencies");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>();
  const [form, setForm] = useState<ExpenseInput>(emptyForm());
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const categories = useMemo(() => ["All categories", ...Array.from(new Set([...config.categories, ...expenses.map(e => e.category)].filter(Boolean))).sort()], [config.categories, expenses]);
  const currencies = useMemo(() => ["All currencies", ...Array.from(new Set([...config.currencies, ...expenses.map(e => e.currency)].filter(Boolean))).sort()], [config.currencies, expenses]);
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return expenses.filter((expense) => {
      const matchesQuery = !needle || [expense.description, expense.category, expense.paidBy, expense.participants, expense.note].join(" ").toLowerCase().includes(needle);
      return matchesQuery && (category === "All categories" || expense.category === category) && (currency === "All currencies" || expense.currency === currency);
    });
  }, [expenses, query, category, currency]);

  const totalUsd = expenses.reduce((sum, e) => sum + (e.baseUsd ?? 0), 0);
  const issueCount = expenses.filter((e) => e.integrityCheck !== null && Math.abs(e.integrityCheck) > 0.01).length;

  const openAdd = () => {
    const initial = emptyForm();
    if (config.members.length) { initial.paidBy = config.members[0]; initial.participants = [...config.members]; }
    if (config.categories.length) initial.category = config.categories[0];
    if (config.currencies.length) initial.currency = config.currencies.includes("RWF") ? "RWF" : config.currencies[0];
    setEditingId(undefined); setForm(initial); setFormError(""); setModalOpen(true);
  };
  const openEdit = (expense: Expense) => {
    setEditingId(expense.id);
    setForm({ date: expense.date, category: expense.category, description: expense.description, paidBy: expense.paidBy, amount: expense.amount ?? 0, currency: expense.currency || "USD", participants: expense.participants.split(",").map(x => x.trim()).filter(Boolean), note: expense.note });
    setFormError(""); setModalOpen(true);
  };
  const updateForm = <K extends keyof ExpenseInput,>(key: K, value: ExpenseInput[K]) => setForm(prev => ({ ...prev, [key]: value }));
  const toggleParticipant = (member: string) => setForm(prev => ({ ...prev, participants: prev.participants.includes(member) ? prev.participants.filter(x => x !== member) : [...prev.participants, member] }));
  const handleSave = async (event: FormEvent) => {
    event.preventDefault(); setSaving(true); setFormError("");
    try {
      if (!form.date || !form.description.trim() || !form.paidBy || !(form.amount > 0) || !form.currency || form.participants.length === 0) throw new Error("Complete all required fields and select at least one participant.");
      await onSave({ ...form, description: form.description.trim(), note: form.note.trim() }, editingId);
      setModalOpen(false);
    } catch (err) { setFormError(err instanceof Error ? err.message : "Unable to save expense."); }
    finally { setSaving(false); }
  };
  const handleDelete = async (expense: Expense) => {
    if (!window.confirm(`Delete “${expense.description || "this expense"}”? This will permanently remove its row from the spreadsheet.`)) return;
    try { await onDelete(expense); }
    catch { /* The shared error is displayed by App. */ }
  };

return (
    <>
      <section className="page-heading">
        <div>
          <div className="eyebrow">TEAM FINANCES</div>
          <h1>Expenses</h1>
          <p>View and keep track of the group's shared expenses.</p>
        </div>
        <div className="updated">
          <CalendarDays size={15} />
          {lastUpdated
            ? `Updated ${lastUpdated.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
            : "Not yet updated"}
        </div>
      </section>

      <section className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon green">
            <CircleDollarSign size={19} />
          </div>
          <div className="stat-label">Total recorded spending</div>
          <div className="stat-value">{money(totalUsd)}</div>
          <div className="stat-foot">Converted to USD · all loaded records</div>
        </div>

        <div className="stat-card">
          <div className="stat-icon blue">
            <FileSpreadsheet size={19} />
          </div>
          <div className="stat-label">Expense records</div>
          <div className="stat-value">{expenses.length.toLocaleString()}</div>
          <div className="stat-foot">Transactions returned by Google Sheets</div>
        </div>

        <div className="stat-card">
          <div className="stat-icon amber">
            <AlertCircle size={19} />
          </div>
          <div className="stat-label">Allocation checks</div>
          <div className="stat-value">{issueCount}</div>
          <div className="stat-foot">Records with a non-zero integrity check</div>
        </div>
      </section>

      {notice && (
        <div className="success-banner">
          {notice}
          <button onClick={onDismissNotice} aria-label="Dismiss">
            <X size={16} />
          </button>
        </div>
      )}

      {error && (
        <div className="error-panel">
          <AlertCircle size={19} />
          <div>
            <strong>Something went wrong</strong>
            <p>{error}</p>
            <span>Check the Apps Script deployment, write key, and URL in your .env file.</span>
          </div>
          <button onClick={onRefresh}>Try again</button>
        </div>
      )}

      <section className="table-card">
        <div className="table-heading">
          <div>
            <h2>All expenses</h2>
            <p>Expense records from your Google Sheets workbook</p>
          </div>
          <div className="heading-actions">
            <div className="record-count">{filtered.length} records</div>
            <button className="primary-button" onClick={openAdd}>
              <Plus size={17} /> Add expense
            </button>
          </div>
        </div>

        <div className="toolbar">
          <label className="search-box">
            <Search size={17} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search description, payer, member…"
            />
          </label>

          <label className="select-wrap">
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              {categories.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
            <ChevronDown size={15} />
          </label>

          <label className="select-wrap">
            <select value={currency} onChange={(e) => setCurrency(e.target.value)}>
              {currencies.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
            <ChevronDown size={15} />
          </label>
        </div>

        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Category</th>
                <th>Description</th>
                <th>Paid by</th>
                <th>Participants</th>
                <th>Original amount</th>
                <th>Base (USD)</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && expenses.length === 0 ? (
                <tr>
                  <td colSpan={8} className="empty">
                    <LoaderCircle className="spin" size={20} />
                    Loading expenses from Google Sheets…
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="empty">
                    {error ? "No data available." : "No expenses match your filters."}
                  </td>
                </tr>
              ) : (
                filtered.map((expense) => (
                  <tr key={expense.id}>
                    <td className="date-cell">{expense.date || "—"}</td>
                    <td>
                      <span className="category-pill">{expense.category || "Uncategorized"}</span>
                    </td>
                    <td className="description-cell">
                      {expense.description || "—"}
                      {expense.note && <small>{expense.note}</small>}
                    </td>
                    <td>
                      <span className="person-avatar">{expense.paidBy.slice(0, 1) || "?"}</span>
                      {expense.paidBy || "—"}
                    </td>
                    <td className="participants-cell">{expense.participants || "—"}</td>
                    <td className="amount-cell">
                      {expense.amount === null
                        ? "—"
                        : `${money(expense.amount, expense.currency || "USD")} ${expense.currency || ""}`}
                    </td>
                    <td className="usd-cell">{money(expense.baseUsd)}</td>
                    <td>
                      <div className="row-actions">
                        <button
                          className="icon-button"
                          title="Edit expense"
                          onClick={() => openEdit(expense)}
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          className="icon-button danger"
                          title="Delete expense"
                          onClick={() => void handleDelete(expense)}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="table-footer">
          <span>
            Showing {filtered.length} of {expenses.length} expenses
          </span>
          <span>Source: Expenses_Log</span>
        </div>
      </section>

      <footer className="footer-note">
        <span>●</span> Your spreadsheet remains the source of truth. Expense changes are written directly to Google Sheets.
      </footer>

      {modalOpen && (
        <div
          className="modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !saving) setModalOpen(false);
          }}
        >
          <section
            className="expense-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="expense-modal-title"
          >
            <div className="modal-header">
              <div>
                <div className="eyebrow">EXPENSE DETAILS</div>
                <h2 id="expense-modal-title">{editingId ? "Edit expense" : "Add an expense"}</h2>
                <p>Enter the transaction and choose who shares its cost.</p>
              </div>
              <button className="icon-button" onClick={() => setModalOpen(false)} disabled={saving}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSave} className="expense-form">
              <div className="form-grid">
                <label>
                  Date
                  <input
                    type="date"
                    value={form.date}
                    onChange={(e) => updateForm("date", e.target.value)}
                    required
                  />
                </label>

                <label>
                  Category
                  <select
                    value={form.category}
                    onChange={(e) => updateForm("category", e.target.value)}
                    required
                  >
                    {(config.categories.length
                      ? config.categories
                      : [
                          "Food & Dining",
                          "Retail & Lifestyle",
                          "Transportation",
                          "Housing & Utilities",
                          "Health",
                          "Miscellaneous",
                        ]
                    ).map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>

                <label className="form-span">
                  Description
                  <input
                    value={form.description}
                    onChange={(e) => updateForm("description", e.target.value)}
                    placeholder="e.g. Groceries at Simba"
                    required
                  />
                </label>

                <label>
                  Paid by
                  <select
                    value={form.paidBy}
                    onChange={(e) => updateForm("paidBy", e.target.value)}
                    required
                  >
                    <option value="">Select payer</option>
                    {config.members.map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>

                <label>
                  Amount
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={form.amount || ""}
                    onChange={(e) => updateForm("amount", Number(e.target.value))}
                    placeholder="0.00"
                    required
                  />
                </label>

                <label>
                  Currency
                  <select
                    value={form.currency}
                    onChange={(e) => updateForm("currency", e.target.value)}
                    required
                  >
                    {config.currencies.map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>

                <label className="form-span">
                  Note
                  <input
                    value={form.note}
                    onChange={(e) => updateForm("note", e.target.value)}
                    placeholder="Optional details"
                  />
                </label>
              </div>

              <div className="participants-picker">
                <div className="participants-title">
                  <strong>Who shares this expense?</strong>
                  <span>{form.participants.length} selected</span>
                </div>
                <p>
                  The amount will be split equally among selected participants. Saving an edit resets this expense to an equal split; custom shares can be adjusted in Google Sheets afterward.
                </p>
                <div className="member-options">
                  {config.members.map((member) => (
                    <label key={member} className="member-option">
                      <input
                        type="checkbox"
                        checked={form.participants.includes(member)}
                        onChange={() => toggleParticipant(member)}
                      />
                      <span>{member}</span>
                    </label>
                  ))}
                </div>
              </div>

              {formError && (
                <div className="form-error">
                  <AlertCircle size={16} />
                  {formError}
                </div>
              )}

              <div className="modal-actions">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => setModalOpen(false)}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button type="submit" className="primary-button" disabled={saving}>
                  {saving ? <LoaderCircle className="spin" size={16} /> : <Plus size={16} />}{" "}
                  {saving ? "Saving…" : editingId ? "Save changes" : "Add expense"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}