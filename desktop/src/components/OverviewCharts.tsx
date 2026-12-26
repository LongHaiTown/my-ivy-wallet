import { useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  ReferenceLine,
} from "recharts";
import {
  BarChart3,
  TrendingUp,
  PieChart as PieChartIcon,
} from "lucide-react";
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
import { cn } from "@/lib/utils";

type TrendChartMode = "bar" | "area";

interface TrendChartCardProps {
  monthlyTrend: MonthlyPoint[];
  selectedMonthKey: string;
  onSelectMonthKey: (monthKey: string) => void;
}

export function TrendChartCard({
  monthlyTrend,
  selectedMonthKey,
  onSelectMonthKey,
}: TrendChartCardProps) {
  const {
    settings: { defaultCurrency, hideBalance, hideIncome },
  } = useSettings();
  const { lang, t } = useI18n();
  const [mode, setMode] = useState<TrendChartMode>("bar");

  const effectiveMode: TrendChartMode = hideIncome ? "bar" : mode;

  return (
    <Card className="ivy-card-elevated">
      <CardHeader className="flex-row flex-wrap items-start justify-between gap-3 pb-4">
        <div className="space-y-1">
          <CardTitle>{t("charts.trendTitle")}</CardTitle>
          <CardDescription>
            {t("charts.currencyUnit", { currency: defaultCurrency })} •{" "}
            {t("charts.clickBarHint")}
          </CardDescription>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {effectiveMode === "bar" ? (
            <div className="hidden sm:flex items-center gap-3 text-xs font-medium">
              {!hideIncome && (
                <span className="flex items-center gap-1.5 text-income">
                  <span className="size-2.5 rounded-full bg-income" />
                  {t("charts.income")}
                </span>
              )}
              <span className="flex items-center gap-1.5 text-expense">
                <span className="size-2.5 rounded-full bg-expense" />
                {t("charts.expense")}
              </span>
            </div>
          ) : (
            <div className="hidden sm:flex items-center gap-1.5 text-xs font-medium text-primary">
              <span className="size-2.5 rounded-full bg-primary" />
              {t("charts.netTrend")}
            </div>
          )}

          {!hideIncome && (
            <div className="inline-flex items-center rounded-xl border border-border bg-secondary/70 p-0.5">
              <button
                type="button"
                onClick={() => setMode("bar")}
                className={cn(
                  "inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer",
                  effectiveMode === "bar"
                    ? "bg-card text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <BarChart3 className="size-3.5" />
                <span>{t("charts.modeBar")}</span>
              </button>
              <button
                type="button"
                onClick={() => setMode("area")}
                className={cn(
                  "inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer",
                  effectiveMode === "area"
                    ? "bg-card text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <TrendingUp className="size-3.5" />
                <span>{t("charts.modeArea")}</span>
              </button>
            </div>
          )}
        </div>
      </CardHeader>

      <CardContent>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            {effectiveMode === "bar" ? (
              <BarChart
                data={monthlyTrend}
                margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="ivyIncomeBarGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--income)" stopOpacity={1} />
                    <stop offset="100%" stopColor="var(--income)" stopOpacity={0.72} />
                  </linearGradient>
                  <linearGradient id="ivyExpenseBarGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--expense)" stopOpacity={1} />
                    <stop offset="100%" stopColor="var(--expense)" stopOpacity={0.72} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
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
                    fill="url(#ivyIncomeBarGrad)"
                    radius={[8, 8, 2, 2]}
                    maxBarSize={30}
                    className="cursor-pointer"
                    onClick={(_data, idx) => {
                      const entry = monthlyTrend[idx];
                      if (entry) onSelectMonthKey(entry.monthKey);
                    }}
                  >
                    {monthlyTrend.map((entry) => (
                      <Cell
                        key={entry.monthKey}
                        fill="url(#ivyIncomeBarGrad)"
                        fillOpacity={
                          entry.monthKey === selectedMonthKey ? 1 : 0.48
                        }
                      />
                    ))}
                  </Bar>
                )}
                <Bar
                  dataKey="expense"
                  fill="url(#ivyExpenseBarGrad)"
                  radius={[8, 8, 2, 2]}
                  maxBarSize={30}
                  className="cursor-pointer"
                  onClick={(_data, idx) => {
                    const entry = monthlyTrend[idx];
                    if (entry) onSelectMonthKey(entry.monthKey);
                  }}
                >
                  {monthlyTrend.map((entry) => (
                    <Cell
                      key={entry.monthKey}
                      fill="url(#ivyExpenseBarGrad)"
                      fillOpacity={
                        entry.monthKey === selectedMonthKey ? 1 : 0.48
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            ) : (
              <AreaChart
                data={monthlyTrend}
                margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                onClick={(state) => {
                  const idx =
                    typeof state?.activeTooltipIndex === "number"
                      ? state.activeTooltipIndex
                      : -1;
                  const entry = monthlyTrend[idx];
                  if (entry) onSelectMonthKey(entry.monthKey);
                }}
              >
                <defs>
                  <linearGradient id="ivyNetAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--primary)" stopOpacity={0.38} />
                    <stop offset="95%" stopColor="var(--primary)" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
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
                <ReferenceLine y={0} stroke="var(--border-strong)" strokeDasharray="3 3" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--popover)",
                    borderColor: "var(--border)",
                    borderRadius: "14px",
                    color: "var(--popover-foreground)",
                    fontSize: "12px",
                  }}
                  formatter={(value) => [
                    hideBalance
                      ? HIDDEN_AMOUNT_MASK
                      : formatCurrency(Number(value), defaultCurrency, lang),
                    t("charts.netTrend"),
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="net"
                  stroke="var(--primary)"
                  strokeWidth={2.5}
                  fill="url(#ivyNetAreaGrad)"
                  dot={{ r: 4, fill: "var(--card)", stroke: "var(--primary)", strokeWidth: 2 }}
                  activeDot={{ r: 6, fill: "var(--primary)", stroke: "var(--card)", strokeWidth: 2 }}
                  className="cursor-pointer"
                />
              </AreaChart>
            )}
          </ResponsiveContainer>
        </div>

        {/* Clickable Period Quick Pills below chart */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-border/70 pt-3">
          {monthlyTrend.map((entry) => {
            const active = entry.monthKey === selectedMonthKey;
            return (
              <button
                key={entry.monthKey}
                type="button"
                onClick={() => onSelectMonthKey(entry.monthKey)}
                className={cn(
                  "rounded-full px-2.5 py-1 text-[11px] font-semibold font-mono transition-colors cursor-pointer",
                  active
                    ? "bg-primary/15 text-primary border border-primary/35"
                    : "border border-transparent bg-secondary/70 text-muted-foreground hover:text-foreground hover:bg-secondary"
                )}
              >
                {entry.label}
              </button>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

interface CategoryDonutCardProps {
  categorySpending: CategorySpendPoint[];
  monthLabel: string;
  onSelectCategory?: (categoryId: string) => void;
}

export function CategoryDonutCard({
  categorySpending,
  monthLabel,
  onSelectCategory,
}: CategoryDonutCardProps) {
  const {
    settings: { defaultCurrency, hideBalance },
  } = useSettings();
  const { lang, t } = useI18n();
  const topCategories = categorySpending.slice(0, 7);
  const totalSpending = categorySpending.reduce((sum, c) => sum + c.amount, 0);

  return (
    <Card className="ivy-card-elevated flex flex-col">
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
                    innerRadius={48}
                    outerRadius={74}
                    paddingAngle={2.5}
                    stroke="var(--card)"
                    strokeWidth={2}
                  >
                    {topCategories.map((entry) => (
                      <Cell
                        key={entry.categoryId}
                        fill={entry.color}
                        className={onSelectCategory ? "cursor-pointer" : undefined}
                        onClick={() => onSelectCategory?.(entry.categoryId)}
                      />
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

            <div className="mt-2 space-y-1.5 overflow-y-auto max-h-56 pr-1">
              {topCategories.map((c) => {
                const share =
                  totalSpending > 0
                    ? Math.round((c.amount / totalSpending) * 100)
                    : 0;
                const rowContent = (
                  <>
                    <span className="flex items-center gap-2 min-w-0">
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
                    <span className="flex items-center gap-2 shrink-0">
                      <span className="rounded-md bg-secondary px-1.5 py-0.5 font-mono text-[10px] font-semibold text-muted-foreground tabular-nums">
                        {share}%
                      </span>
                      <span className="font-mono font-semibold text-foreground tabular-nums">
                        {formatDisplayAmount(
                          c.amount,
                          defaultCurrency,
                          hideBalance,
                          lang
                        )}
                      </span>
                    </span>
                  </>
                );

                if (onSelectCategory) {
                  return (
                    <button
                      key={c.categoryId}
                      type="button"
                      onClick={() => onSelectCategory(c.categoryId)}
                      className="flex w-full items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-xs transition-colors hover:bg-secondary/80 cursor-pointer text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {rowContent}
                    </button>
                  );
                }

                return (
                  <div
                    key={c.categoryId}
                    className="flex items-center justify-between gap-2 px-2 py-1 text-xs"
                  >
                    {rowContent}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
