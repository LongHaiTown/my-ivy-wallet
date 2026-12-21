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
import { PieChart as PieChartIcon } from "lucide-react";
import type { CategorySpendPoint, MonthlyPoint } from "@/lib/finance";
import {
  formatCurrency,
  formatDisplayAmount,
  formatShortAmount,
  HIDDEN_AMOUNT_MASK,
} from "@/lib/format";
import { useSettings } from "@/lib/settings";
import { useI18n } from "@/lib/i18n";
import { IvyColorBadge } from "@/components/IvyIcon";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/layout/EmptyState";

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
  const { lang, t } = useI18n();
  const topCategories = categorySpending.slice(0, 7);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* 6-month Income vs Expense Bar Chart */}
      <Card className="lg:col-span-2">
        <CardHeader className="flex-row items-center justify-between gap-4 pb-4">
          <div className="space-y-1">
            <CardTitle>{t("charts.trendTitle")}</CardTitle>
            <CardDescription>
              {t("charts.currencyUnit", { currency: defaultCurrency })}
            </CardDescription>
          </div>
          <div className="flex items-center gap-4 text-xs font-medium shrink-0">
            {!hideIncome && (
              <span className="flex items-center gap-1.5 text-income">
                <span className="size-2.5 rounded-full bg-income" />{" "}
                {t("charts.income")}
              </span>
            )}
            <span className="flex items-center gap-1.5 text-expense">
              <span className="size-2.5 rounded-full bg-expense" />{" "}
              {t("charts.expense")}
            </span>
          </div>
        </CardHeader>

        <CardContent>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={monthlyTrend}
                margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="var(--chart-grid)"
                />
                <XAxis
                  dataKey="label"
                  stroke="var(--muted-foreground)"
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  stroke="var(--muted-foreground)"
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) =>
                    hideBalance
                      ? "•••"
                      : formatShortAmount(Number(v), defaultCurrency, lang)
                  }
                />
                <Tooltip
                  cursor={{ fill: "var(--muted)", opacity: 0.45 }}
                  contentStyle={{
                    backgroundColor: "var(--popover)",
                    borderColor: "var(--border)",
                    borderRadius: "14px",
                    color: "var(--popover-foreground)",
                    fontSize: "12px",
                  }}
                  formatter={(value, name) => [
                    hideBalance
                      ? HIDDEN_AMOUNT_MASK
                      : formatCurrency(Number(value), defaultCurrency, lang),
                    name === "income"
                      ? t("charts.income")
                      : t("charts.expense"),
                  ]}
                />
                {!hideIncome && (
                  <Bar
                    dataKey="income"
                    fill="var(--income)"
                    radius={[8, 8, 0, 0]}
                    maxBarSize={32}
                  />
                )}
                <Bar
                  dataKey="expense"
                  fill="var(--expense)"
                  radius={[8, 8, 0, 0]}
                  maxBarSize={32}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* Category Spending Donut */}
      <Card className="flex flex-col">
        <CardHeader className="pb-3">
          <CardTitle>{t("charts.categoryTitle")}</CardTitle>
          <CardDescription>{monthLabel}</CardDescription>
        </CardHeader>

        <CardContent className="flex flex-1 flex-col">
          {topCategories.length === 0 ? (
            <EmptyState
              icon={PieChartIcon}
              title={t("charts.noExpenseTitle")}
              description={t("charts.noExpenseDesc", { period: monthLabel })}
              className="flex-1 py-8"
            />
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
                        backgroundColor: "var(--popover)",
                        borderColor: "var(--border)",
                        borderRadius: "14px",
                        color: "var(--popover-foreground)",
                        fontSize: "12px",
                      }}
                      formatter={(value) =>
                        hideBalance
                          ? HIDDEN_AMOUNT_MASK
                          : formatCurrency(Number(value), defaultCurrency, lang)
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
                    <span className="flex items-center gap-2 text-muted-foreground truncate">
                      <IvyColorBadge
                        colorHex={c.color}
                        icon={c.icon}
                        size="sm"
                        fallback="category"
                      />
                      <span className="truncate font-medium text-foreground">
                        {c.name}
                      </span>
                    </span>
                    <span className="font-mono font-semibold text-foreground tabular-nums shrink-0">
                      {formatDisplayAmount(
                        c.amount,
                        defaultCurrency,
                        hideBalance,
                        lang
                      )}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
