import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import type { CategorySpendPoint, MonthlyPoint } from "@/lib/finance";
import {
  formatCurrency,
  formatDisplayAmount,
  formatShortAmount,
  HIDDEN_AMOUNT_MASK,
} from "@/lib/format";
import { useSettings } from "@/lib/settings";
import { IvyColorBadge } from "@/components/IvyIcon";

interface Props {
  monthlyTrend: MonthlyPoint[];
  categorySpending: CategorySpendPoint[];
  monthLabel: string;
}

export function OverviewCharts({
  monthlyTrend,
  categorySpending,
  monthLabel,
}: Props) {
  const {
    settings: { defaultCurrency, hideBalance, hideIncome },
  } = useSettings();
  const topCategories = categorySpending.slice(0, 7);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* 6-month Income vs Expense Bar Chart */}
      <div className="lg:col-span-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-base font-bold text-[var(--text-primary)]">
              Xu hướng Thu – Chi (6 tháng gần nhất)
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Đơn vị: {defaultCurrency}
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs font-medium">
            {!hideIncome && (
              <span className="flex items-center gap-1.5 text-[#12B880]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#12B880]" /> Thu nhập
              </span>
            )}
            <span className="flex items-center gap-1.5 text-[#F53D3D]">
              <span className="h-2.5 w-2.5 rounded-full bg-[#F53D3D]" /> Chi tiêu
            </span>
          </div>
        </div>

        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={monthlyTrend}
              margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
              <XAxis dataKey="label" stroke="var(--text-muted)" fontSize={12} />
              <YAxis
                stroke="var(--text-muted)"
                fontSize={12}
                tickFormatter={(v) =>
                  hideBalance
                    ? "•••"
                    : formatShortAmount(Number(v), defaultCurrency)
                }
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "var(--tooltip-bg)",
                  borderColor: "var(--tooltip-border)",
                  borderRadius: "14px",
                  color: "var(--text-primary)",
                }}
                formatter={(value, name) => [
                  hideBalance
                    ? HIDDEN_AMOUNT_MASK
                    : formatCurrency(Number(value), defaultCurrency),
                  name === "income" ? "Thu nhập" : "Chi tiêu",
                ]}
              />
              {!hideIncome && (
                <Bar
                  dataKey="income"
                  fill="#12B880"
                  radius={[8, 8, 0, 0]}
                  maxBarSize={32}
                />
              )}
              <Bar
                dataKey="expense"
                fill="#F53D3D"
                radius={[8, 8, 0, 0]}
                maxBarSize={32}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Category Spending Donut */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 flex flex-col">
        <div className="mb-3">
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            Chi tiêu theo danh mục
          </h2>
          <p className="text-xs text-[var(--text-muted)]">{monthLabel}</p>
        </div>

        {topCategories.length === 0 ? (
          <div className="flex-1 flex items-center justify-center text-sm text-[var(--text-muted)]">
            Chưa có chi tiêu trong tháng này
          </div>
        ) : (
          <>
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={topCategories}
                    dataKey="amount"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={44}
                    outerRadius={74}
                    paddingAngle={2}
                  >
                    {topCategories.map((entry) => (
                      <Cell key={entry.categoryId} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--tooltip-bg)",
                      borderColor: "var(--tooltip-border)",
                      borderRadius: "14px",
                      color: "var(--text-primary)",
                    }}
                    formatter={(value) =>
                      hideBalance
                        ? HIDDEN_AMOUNT_MASK
                        : formatCurrency(Number(value), defaultCurrency)
                    }
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-2 space-y-2 overflow-y-auto max-h-40 pr-1">
              {topCategories.map((c) => (
                <div
                  key={c.categoryId}
                  className="flex items-center justify-between gap-2 text-xs"
                >
                  <span className="flex items-center gap-2 text-[var(--text-secondary)] truncate">
                    <IvyColorBadge
                      colorHex={c.color}
                      icon={c.icon}
                      size="sm"
                      fallback="category"
                    />
                    <span className="truncate font-medium">{c.name}</span>
                  </span>
                  <span className="font-semibold text-[var(--text-primary)] tabular-nums shrink-0">
                    {formatDisplayAmount(c.amount, defaultCurrency, hideBalance)}
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
