
import { useMemo } from "react";
import type { Expense } from "../types";

type Props = { expenses: Expense[] };
type CategoryTotal = {
  category: string;
  amount: number;
  percentage: number;
  color: string;
};

const COLORS = [
  "#22A06B", "#86C99A", "#4F7CAC", "#E5A84B",
  "#9B7EBD", "#D97777", "#5FA8A8", "#D18B5B",
  "#718096", "#B6A0D2", "#A3B86C", "#D58AA6",
];

const money = (value: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
  }).format(value);

const polar = (
  cx: number,
  cy: number,
  radius: number,
  angle: number
) => ({
  x: cx + radius * Math.cos(angle),
  y: cy + radius * Math.sin(angle),
});

function slicePath(
  cx: number,
  cy: number,
  radius: number,
  start: number,
  end: number
) {
  if (end - start >= Math.PI * 2 - 0.000001) {
    return `M ${cx} ${cy - radius}
      A ${radius} ${radius} 0 1 1 ${cx} ${cy + radius}
      A ${radius} ${radius} 0 1 1 ${cx} ${cy - radius} Z`;
  }

  const first = polar(cx, cy, radius, start);
  const last = polar(cx, cy, radius, end);
  const largeArc = end - start > Math.PI ? 1 : 0;

  return `M ${cx} ${cy}
    L ${first.x} ${first.y}
    A ${radius} ${radius} 0 ${largeArc} 1 ${last.x} ${last.y} Z`;
}

function PieChart({ categories }: { categories: CategoryTotal[] }) {
  const total = categories.reduce(
    (sum, item) => sum + item.amount,
    0
  );

  if (total <= 0) {
    return (
      <div className="category-chart-empty">
        There is no spending data to display yet.
      </div>
    );
  }

  const cx = 250;
  const cy = 220;
  const radius = 178;
  let angle = -Math.PI / 2;

  const labelFont =
    categories.length > 7 ? 10 :
    categories.length > 5 ? 11 : 12;

  return (
    <div className="category-chart-wrap">
      <svg
        className="category-pie-chart"
        viewBox="0 0 500 440"
        role="img"
        aria-label="Pie chart showing spending by category"
      >
        {categories.map((item) => {
          const start = angle;
          const end =
            angle + (item.amount / total) * Math.PI * 2;
          const middle = (start + end) / 2;
          angle = end;

          const label = polar(
            cx,
            cy,
            radius * 0.64,
            middle
          );

          const showLabel = item.percentage >= 5;

          return (
            <g key={item.category}>
              <path
                d={slicePath(cx, cy, radius, start, end)}
                fill={item.color}
                stroke="#ffffff"
                strokeWidth="2"
              />

              {showLabel && (
                <>
                  <text
                    x={label.x}
                    y={label.y - 7}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    className="pie-slice-label"
                    style={{ fontSize: labelFont }}
                  >
                    {item.percentage.toFixed(1)}%
                  </text>

                  <text
                    x={label.x}
                    y={label.y + 9}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    className="pie-slice-label pie-slice-amount"
                    style={{ fontSize: labelFont - 1 }}
                  >
                    {money(item.amount)}
                  </text>
                </>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export default function CategorySummary({ expenses }: Props) {
  const categories = useMemo(() => {
    const totals = new Map<string, number>();

    expenses.forEach((expense) => {
      const category = expense.category.trim();
      const normalized = category.toLowerCase();

      // Exclude repayments and currency exchanges.
      if (
        normalized === "settlements" ||
        normalized === "currency exchange"
      ) {
        return;
      }

      const amount = Number(expense.baseUsd ?? 0);

      if (!Number.isFinite(amount)) return;

      const label = category || "Uncategorized";

      totals.set(
        label,
        (totals.get(label) ?? 0) + amount
      );
    });

    const grandTotal = [...totals.values()].reduce(
      (sum, amount) => sum + amount,
      0
    );

    return [...totals.entries()]
      .map(([category, amount], index) => ({
        category,
        amount: Math.round(
          (amount + Number.EPSILON) * 100
        ) / 100,
        percentage:
          grandTotal > 0
            ? (amount / grandTotal) * 100
            : 0,
        color: COLORS[index % COLORS.length],
      }))
      .sort((a, b) => b.amount - a.amount);
  }, [expenses]);

  const totalSpending = categories.reduce(
    (sum, item) => sum + item.amount,
    0
  );

  return (
    <div className="category-summary-page">
      <section className="page-heading">
        <div>
          <div className="eyebrow">SPENDING BREAKDOWN</div>
          <h1>Category Summary</h1>
          <p>
            See how the group's spending is distributed
            across expense categories.
          </p>
        </div>
      </section>

      <section className="category-total-card">
        <div>
          <span className="category-total-label">
            Total Spending
          </span>
          <strong>{money(totalSpending)}</strong>
          <small>Based on recorded expenses in USD</small>
        </div>

        <div className="category-total-count">
          <strong>{categories.length}</strong>
          <span>Categories</span>
        </div>
      </section>

      <section className="category-summary-grid">
        <div className="table-card category-table-card">
          <div className="table-heading">
            <div>
              <h2>Spending by category</h2>
              <p>Sorted from highest to lowest spending</p>
            </div>
          </div>

          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Category</th>
                  <th>Total (USD)</th>
                  <th>Share</th>
                </tr>
              </thead>

              <tbody>
                {categories.map((item) => (
                  <tr key={item.category}>
                    <td>
                      <span
                        className="category-color-dot"
                        style={{ backgroundColor: item.color }}
                      />
                      {item.category}
                    </td>
                    <td className="amount-cell">
                      {money(item.amount)}
                    </td>
                    <td className="amount-cell">
                      {item.percentage.toFixed(1)}%
                    </td>
                  </tr>
                ))}

                {categories.length === 0 && (
                  <tr>
                    <td colSpan={3} className="empty">
                      No spending records found.
                    </td>
                  </tr>
                )}
              </tbody>

              {categories.length > 0 && (
                <tfoot>
                  <tr>
                    <th>Total</th>
                    <th className="amount-cell">
                      {money(totalSpending)}
                    </th>
                    <th className="amount-cell">100%</th>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>

          <div className="table-footer">
            <span>Amounts converted to USD</span>
            <span>{expenses.length} expense records checked</span>
          </div>
        </div>

        <div className="table-card category-chart-card">
          <div className="table-heading">
            <div>
              <h2>Spending distribution</h2>
              <p>Each slice shows its percentage and amount</p>
            </div>
          </div>

          <PieChart categories={categories} />

          <div className="category-chart-legend">
            {categories.map((item) => (
              <div
                className="category-legend-item"
                key={item.category}
              >
                <span
                  className="category-color-dot"
                  style={{ backgroundColor: item.color }}
                />
                <span>{item.category}</span>
                <strong>
                  {item.percentage.toFixed(1)}%
                </strong>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
