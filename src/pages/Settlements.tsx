import { useMemo } from "react";
import { ArrowDownLeft, ArrowUpRight, CheckCircle2, CircleDollarSign, HandCoins, Users } from "lucide-react";
import type { Expense } from "../types";

type Props = {
  expenses: Expense[];
  members: string[];
};

type MemberBalance = {
  name: string;
  totalPaid: number;
  totalShareOwed: number;
  settlementSent: number;
  settlementReceived: number;
  netBalance: number;
};

type Transfer = {
  from: string;
  to: string;
  amount: number;
};

const cents = (value: number) => Math.round((value + Number.EPSILON) * 100);
const dollars = (value: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value);

function simplifyDebts(balances: MemberBalance[]): Transfer[] {
  const debtors = balances
    .filter((person) => cents(person.netBalance) < 0)
    .map((person) => ({ name: person.name, remaining: -cents(person.netBalance) }));
  const creditors = balances
    .filter((person) => cents(person.netBalance) > 0)
    .map((person) => ({ name: person.name, remaining: cents(person.netBalance) }));

  const transfers: Transfer[] = [];
  let debtorIndex = 0;
  let creditorIndex = 0;

  while (debtorIndex < debtors.length && creditorIndex < creditors.length) {
    const debtor = debtors[debtorIndex];
    const creditor = creditors[creditorIndex];
    const amountCents = Math.min(debtor.remaining, creditor.remaining);

    if (amountCents > 0) {
      transfers.push({ from: debtor.name, to: creditor.name, amount: amountCents / 100 });
      debtor.remaining -= amountCents;
      creditor.remaining -= amountCents;
    }
    if (debtor.remaining === 0) debtorIndex += 1;
    if (creditor.remaining === 0) creditorIndex += 1;
  }
  return transfers;
}

function getSettlementRecipients(expense: Expense, members: string[]) {
  const participants = expense.participants
    .split(",")
    .map((name) => name.trim())
    .filter((name) => members.includes(name));

  // Prefer the saved member-share allocation because it preserves the exact cents
  // assigned to each recipient in the spreadsheet.
  const allocations = participants
    .map((name) => ({ name, amountCents: cents(expense.memberShares?.[name] ?? 0) }))
    .filter((item) => item.amountCents > 0);

  if (allocations.length > 0) return allocations;

  // Fallback for older settlement rows that do not have member-share values.
  if (participants.length === 0) return [];
  const totalCents = cents(expense.baseUsd ?? 0);
  const base = Math.floor(totalCents / participants.length);
  const remainder = totalCents % participants.length;
  return participants.map((name, index) => ({
    name,
    amountCents: base + (index < remainder ? 1 : 0),
  }));
}

export default function Settlements({ expenses, members }: Props) {
  const balances = useMemo(() => {
    const totals = new Map<string, {
      totalPaidCents: number;
      totalShareCents: number;
      settlementSentCents: number;
      settlementReceivedCents: number;
    }>();

    members.forEach((name) => totals.set(name, {
      totalPaidCents: 0,
      totalShareCents: 0,
      settlementSentCents: 0,
      settlementReceivedCents: 0,
    }));

    expenses.forEach((expense) => {
      const category = expense.category.trim().toLowerCase();
      if (category === "currency exchange") return;

      if (category === "settlements") {
        // For a settlement row, Paid By is the sender and participants are recipients.
        const sender = totals.get(expense.paidBy);
        const amountCents = cents(expense.baseUsd ?? 0);
        if (sender) sender.settlementSentCents += amountCents;

        getSettlementRecipients(expense, members).forEach(({ name, amountCents: receivedCents }) => {
          const recipient = totals.get(name);
          if (recipient) recipient.settlementReceivedCents += receivedCents;
        });
        return;
      }

      // Regular shared expenses affect spending and each member's share owed.
      const payer = totals.get(expense.paidBy);
      if (payer) payer.totalPaidCents += cents(expense.baseUsd ?? 0);

      members.forEach((name) => {
        const member = totals.get(name);
        if (member) member.totalShareCents += cents(expense.memberShares?.[name] ?? 0);
      });
    });

    return members.map((name) => {
      const member = totals.get(name)!;
      const totalPaid = member.totalPaidCents / 100;
      const totalShareOwed = member.totalShareCents / 100;
      const settlementSent = member.settlementSentCents / 100;
      const settlementReceived = member.settlementReceivedCents / 100;
      // A repayment reduces the sender's debt and reduces the recipient's
      // outstanding credit. Therefore, add payments sent and subtract payments received.
      const netBalanceCents = member.totalPaidCents - member.totalShareCents
        + member.settlementSentCents - member.settlementReceivedCents;

      return {
        name,
        totalPaid,
        totalShareOwed,
        settlementSent,
        settlementReceived,
        netBalance: netBalanceCents / 100,
      };
    });
  }, [expenses, members]);

  const transfers = useMemo(() => simplifyDebts(balances), [balances]);
  const totalOwed = balances.reduce((sum, person) => sum + Math.max(0, -person.netBalance), 0);
  const totalToReceive = balances.reduce((sum, person) => sum + Math.max(0, person.netBalance), 0);
  const totalSettlementsSent = balances.reduce((sum, person) => sum + person.settlementSent, 0);
  const totalGroupSpending = balances.reduce((sum, person) => sum + person.totalPaid, 0);
  const imbalance = Math.round((totalToReceive - totalOwed) * 100) / 100;

  return (
    <div className="settlements-page">
      <section className="page-heading settlement-heading">
        <div>
          <div className="eyebrow">TEAM FINANCES</div>
          <h1>Settlements</h1>
          <p>See who owes money, record repayments, and track the remaining balances.</p>
        </div>
        <div className="settlement-heading-tag"><HandCoins size={17} /> Includes recorded repayments</div>
      </section>

      <section className="stats-grid settlement-stats">
        <div className="stat-card">
          <div className="stat-icon green"><CircleDollarSign size={19} /></div>
          <div className="stat-label">Total Group Spending</div>
          <div className="stat-value">{dollars(totalGroupSpending)}</div>
          <div className="stat-foot">Total shared expenses (excludes settlements)</div>
        </div>
        <div className="stat-card">
          <div className="stat-icon green"><HandCoins size={19} /></div>
          <div className="stat-label">Total Outstanding</div>
          <div className="stat-value">{dollars(totalToReceive)}</div>
          <div className="stat-foot">Remaining balances owed to members</div>
        </div>
        <div className="stat-card">
          <div className="stat-icon blue"><Users size={19} /></div>
          <div className="stat-label">Recorded Reimbursements</div>
          <div className="stat-value">{dollars(totalSettlementsSent)}</div>
          <div className="stat-foot">Payments already recorded as Settlements</div>
        </div>
      </section>

      {Math.abs(imbalance) > 0.01 && (
        <div className="settlement-warning">
          <strong>Balances do not currently net to zero.</strong>
          <span>The difference is {dollars(Math.abs(imbalance))}. Check missing or incorrect member shares and settlement recipients in the spreadsheet.</span>
        </div>
      )}

      <section className="table-card settlement-card">
        <div className="table-heading">
          <div><h2>Member balances</h2><p>Remaining = paid − share owed + repayments sent − repayments received</p></div>
          <div className="record-count">{balances.length} members</div>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Member</th>
                <th>Total paid</th>
                <th>Total share owed</th>
                <th>Settlement sent</th>
                <th>Settlement received</th>
                <th>Remaining balance</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {balances.map((person) => (
                <tr key={person.name}>
                  <td><span className="person-avatar">{person.name.slice(0, 1).toUpperCase()}</span>{person.name}</td>
                  <td className="amount-cell">{dollars(person.totalPaid)}</td>
                  <td className="amount-cell">{dollars(person.totalShareOwed)}</td>
                  <td className="amount-cell">{dollars(person.settlementSent)}</td>
                  <td className="amount-cell">{dollars(person.settlementReceived)}</td>
                  <td className={`settlement-net ${person.netBalance > 0.009 ? "positive" : person.netBalance < -0.009 ? "negative" : ""}`}>
                    {person.netBalance > 0 ? "+" : ""}{dollars(person.netBalance)}
                  </td>
                  <td>
                    {person.netBalance > 0.009
                      ? <span className="settlement-status receive"><ArrowDownLeft size={13} /> Receives</span>
                      : person.netBalance < -0.009
                        ? <span className="settlement-status pay"><ArrowUpRight size={13} /> Owes</span>
                        : <span className="settlement-status settled"><CheckCircle2 size={13} /> Settled</span>}
                  </td>
                </tr>
              ))}
              {balances.length === 0 && <tr><td colSpan={7} className="empty">No members were returned by the spreadsheet.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="table-footer"><span>All amounts converted to USD</span><span>Source: Expenses_Log</span></div>
      </section>

      <section className="table-card transfer-card">
        <div className="table-heading">
          <div><h2>Suggested transfers</h2><p>Suggestions are recalculated after recorded repayments are applied.</p></div>
          <div className="record-count">{transfers.length} transfers</div>
        </div>
        {transfers.length ? (
          <div className="transfer-list">
            {transfers.map((transfer, index) => (
              <div className="transfer-row" key={`${transfer.from}-${transfer.to}-${index}`}>
                <div className="transfer-person"><span className="person-avatar">{transfer.from.slice(0, 1).toUpperCase()}</span><div><strong>{transfer.from}</strong><small>Pays</small></div></div>
                <div className="transfer-arrow"><span></span><ArrowUpRight size={17}/></div>
                <div className="transfer-person"><span className="person-avatar receiver">{transfer.to.slice(0, 1).toUpperCase()}</span><div><strong>{transfer.to}</strong><small>Receives</small></div></div>
                <strong className="transfer-amount">{dollars(transfer.amount)}</strong>
              </div>
            ))}
          </div>
        ) : (
          <div className="settlement-empty"><CheckCircle2 size={23}/><strong>Everyone is settled up</strong><span>There are no outstanding transfers based on the current expense and repayment records.</span></div>
        )}
        <div className="settlement-note">To record a repayment, add an expense with category Settlements, set Paid By to the person sending money, and select the recipient(s) as participants. Settlement rows do not count as new shared spending.</div>
      </section>
    </div>
  );
}
