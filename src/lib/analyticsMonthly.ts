// Monthly cash-flow analytics: revenue/income earned (dividends + interest),
// realized proceeds, contributions invested, and expenses — bucketed by month.
// Powers the Analytics chart view and the income-vs-expenses comparison.

import { prisma } from './db';

export interface MonthBucket {
  key: string; // YYYY-MM
  label: string; // e.g. "Sep 25"
  dividends: number;
  interest: number;
  income: number; // dividends + interest = "revenue earned"
  redemptions: number; // proceeds from SELL / REDEEM
  contributions: number; // money invested (BUY / SIP / DEPOSIT)
  expenses: number;
  netCashflow: number; // income - expenses
}

export interface MonthlyAnalytics {
  months: MonthBucket[];
  totals: {
    months: number;
    income: number;
    dividends: number;
    interest: number;
    redemptions: number;
    contributions: number;
    expenses: number;
    avgIncome: number;
    avgExpense: number;
    netCashflow: number;
  };
}

const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function monthKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
function monthLabel(d: Date) {
  return `${MONTH_LABELS[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`;
}

/** Build an ordered list of the last `count` months (oldest first). */
function lastMonths(count: number): { key: string; label: string; date: Date }[] {
  const out: { key: string; label: string; date: Date }[] = [];
  const now = new Date();
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    out.push({ key: monthKey(d), label: monthLabel(d), date: d });
  }
  return out;
}

export async function computeMonthly(userId: string, months = 12): Promise<MonthlyAnalytics> {
  const since = new Date();
  since.setMonth(since.getMonth() - months);
  since.setDate(1);
  since.setHours(0, 0, 0, 0);

  const [transactions, expenses] = await Promise.all([
    prisma.transaction.findMany({ where: { userId, tradeDate: { gte: since } } }),
    prisma.expense.findMany({ where: { userId, spentAt: { gte: since } } }),
  ]);

  const buckets = new Map<string, MonthBucket>();
  for (const m of lastMonths(months)) {
    buckets.set(m.key, {
      key: m.key,
      label: m.label,
      dividends: 0,
      interest: 0,
      income: 0,
      redemptions: 0,
      contributions: 0,
      expenses: 0,
      netCashflow: 0,
    });
  }

  for (const t of transactions) {
    const b = buckets.get(monthKey(new Date(t.tradeDate)));
    if (!b) continue;
    const amt = Math.abs(t.amount);
    switch (t.type) {
      case 'DIVIDEND':
        b.dividends += amt;
        break;
      case 'INTEREST':
        b.interest += amt;
        break;
      case 'SELL':
      case 'REDEEM':
      case 'WITHDRAWAL':
        b.redemptions += amt;
        break;
      case 'BUY':
      case 'SIP':
      case 'DEPOSIT':
        b.contributions += amt;
        break;
    }
  }

  for (const e of expenses) {
    const b = buckets.get(monthKey(new Date(e.spentAt)));
    if (!b) continue;
    b.expenses += e.amount;
  }

  const list = [...buckets.values()];
  for (const b of list) {
    b.income = b.dividends + b.interest;
    b.netCashflow = b.income - b.expenses;
  }

  const sum = (f: (b: MonthBucket) => number) => list.reduce((s, b) => s + f(b), 0);
  const income = sum((b) => b.income);
  const expensesTotal = sum((b) => b.expenses);

  return {
    months: list,
    totals: {
      months: list.length,
      income,
      dividends: sum((b) => b.dividends),
      interest: sum((b) => b.interest),
      redemptions: sum((b) => b.redemptions),
      contributions: sum((b) => b.contributions),
      expenses: expensesTotal,
      avgIncome: list.length ? income / list.length : 0,
      avgExpense: list.length ? expensesTotal / list.length : 0,
      netCashflow: income - expensesTotal,
    },
  };
}

/** Average monthly spend over the last `n` calendar months — used for cash runway. */
export async function averageMonthlyExpense(userId: string, n = 3): Promise<number> {
  const since = new Date();
  since.setMonth(since.getMonth() - n);
  since.setDate(1);
  since.setHours(0, 0, 0, 0);
  const rows = await prisma.expense.findMany({ where: { userId, spentAt: { gte: since } } });
  if (!rows.length) return 0;
  const total = rows.reduce((s, e) => s + e.amount, 0);
  return total / n;
}
