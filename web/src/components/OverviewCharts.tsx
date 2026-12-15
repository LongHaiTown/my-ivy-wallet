"use client";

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
import { formatCurrency, formatShortVnd } from "@/lib/format";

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
  const topCategories = categorySpending.slice(0, 7);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* 6-month Income vs Expense Bar Chart */}
      <div className="lg:col-span-2 rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              Xu hướng Thu – Chi (6 tháng gần nhất)
            </h2>
            <p className="text-xs text-slate-400">Đơn vị: VND</p>
          </div>
          <div className="flex items-center gap-4 text-xs">
            <span className="flex items-center gap-1.5 text-emerald-400">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" /> Thu nhập
            </span>
            <span className="flex items-center gap-1.5 text-rose-400">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-400" /> Chi tiêu
            </span>
          </div>
        </div>

        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthlyTrend} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="label" stroke="#94a3b8" fontSize={12} />
              <YAxis
                stroke="#94a3b8"
                fontSize={12}
                tickFormatter={(v) => formatShortVnd(Number(v))}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#0f172a",
                  borderColor: "#334155",
                  borderRadius: "12px",
                  color: "#f8fafc",
                }}
                formatter={(value, name) => [
                  formatCurrency(Number(value)),
                  name === "income" ? "Thu nhập" : "Chi tiêu",
                ]}
              />
              <Bar dataKey="income" fill="#34d399" radius={[6, 6, 0, 0]} maxBarSize={32} />
              <Bar dataKey="expense" fill="#fb7185" radius={[6, 6, 0, 0]} maxBarSize={32} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Category Spending Donut */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 flex flex-col">
        <div className="mb-3">
          <h2 className="text-base font-semibold text-slate-100">
            Chi tiêu theo danh mục
          </h2>
          <p className="text-xs text-slate-400">{monthLabel}</p>
        </div>

        {topCategories.length === 0 ? (
          <div className="flex-1 flex items-center justify-center text-sm text-slate-500">
            Chưa có chi tiêu trong tháng này
          </div>
        ) : (
          <>
            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={topCategories}
                    dataKey="amount"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={78}
                    paddingAngle={2}
                  >
                    {topCategories.map((entry) => (
                      <Cell key={entry.categoryId} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0f172a",
                      borderColor: "#334155",
                      borderRadius: "12px",
                      color: "#f8fafc",
                    }}
                    formatter={(value) => formatCurrency(Number(value))}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-2 space-y-2 overflow-y-auto max-h-36 pr-1">
              {topCategories.map((c) => (
                <div
                  key={c.categoryId}
                  className="flex items-center justify-between text-xs"
                >
                  <span className="flex items-center gap-2 text-slate-300 truncate">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: c.color }}
                    />
                    <span className="truncate">{c.name}</span>
                  </span>
                  <span className="font-medium text-slate-200 tabular-nums">
                    {formatCurrency(c.amount)}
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
