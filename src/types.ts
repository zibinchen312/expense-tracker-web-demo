export type Expense = {
  id: string;
  date: string;
  category: string;
  description: string;
  paidBy: string;
  amount: number | null;
  currency: string;
  baseUsd: number | null;
  participants: string;
  note: string;
  integrityCheck: number | null;
  memberShares: Record<string, number>;
};

export type ExpensesResponse = { ok: boolean; sheet: string; expenses: Expense[]; error?: string };
export type ExpenseConfig = { ok: boolean; members: string[]; categories: string[]; currencies: string[]; error?: string };
export type ExpenseInput = {
  date: string;
  category: string;
  description: string;
  paidBy: string;
  amount: number;
  currency: string;
  participants: string[];
  note: string;
};
export type MutationResponse = { ok: boolean; error?: string };
