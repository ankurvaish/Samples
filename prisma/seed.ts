import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

// All login accounts created by this seed. Test users share the demo user's
// password style so they are easy to remember.
const TEST_USERS = [
  { email: 'alice@portfolio.app', name: 'Alice (Growth)', appetite: 'GROWTH' },
  { email: 'bob@portfolio.app', name: 'Bob (Conservative)', appetite: 'CONSERVATIVE' },
  { email: 'priya@portfolio.app', name: 'Priya (Aggressive)', appetite: 'AGGRESSIVE' },
];
const SEED_EMAILS = ['demo@portfolio.app', ...TEST_USERS.map((u) => u.email)];

async function main() {
  const email = 'demo@portfolio.app';
  const passwordHash = await bcrypt.hash('demo1234', 10);

  // Reset all seed users idempotently (cascades holdings, txns, expenses, etc.)
  for (const e of SEED_EMAILS) {
    const u = await prisma.user.findUnique({ where: { email: e } });
    if (u) await prisma.user.delete({ where: { id: u.id } });
  }
  // Instruments/prices/MFs are global (not user-scoped), so clear them too to
  // keep the seed re-runnable without unique-constraint (ISIN) collisions.
  await prisma.price.deleteMany({});
  await prisma.mutualFund.deleteMany({});
  await prisma.instrument.deleteMany({});

  const user = await prisma.user.create({
    data: { email, name: 'Demo Investor', passwordHash, baseCurrency: 'INR' },
  });

  await prisma.riskProfile.create({
    data: {
      userId: user.id,
      appetite: 'GROWTH',
      horizon: 'LONG',
      maxSinglePosition: 10,
      maxSectorExposure: 30,
      liquidityNeedMonths: 6,
      targetAllocation: JSON.stringify({ Equity: 70, Debt: 20, Cash: 7, Gold: 3 }),
      marketAssumptions: JSON.stringify({ equityReturn: 12, debtReturn: 7, inflation: 6 }),
    },
  });

  // Data sources
  const ds = await prisma.dataSource.create({
    data: { userId: user.id, name: 'Manual / CSV', type: 'CSV', adapter: 'generic_csv', status: 'active' },
  });
  const brokerAcc = await prisma.account.create({
    data: { userId: user.id, name: 'Zerodha', kind: 'BROKER', institution: 'Zerodha', dataSourceId: ds.id },
  });
  const mfAcc = await prisma.account.create({
    data: { userId: user.id, name: 'MF Folios', kind: 'MF', institution: 'CAMS/KFintech' },
  });
  const bankAcc = await prisma.account.create({
    data: { userId: user.id, name: 'HDFC Savings', kind: 'BANK', institution: 'HDFC Bank' },
  });

  // --- Instruments: equities ---
  type Eq = { symbol: string; name: string; isin: string; sector: string; cap: string; qty: number; avg: number; ltp: number };
  const equities: Eq[] = [
    { symbol: 'RELIANCE', name: 'Reliance Industries', isin: 'INE002A01018', sector: 'Energy', cap: 'LARGE', qty: 40, avg: 2350, ltp: 2920 },
    { symbol: 'HDFCBANK', name: 'HDFC Bank', isin: 'INE040A01034', sector: 'Financials', cap: 'LARGE', qty: 60, avg: 1480, ltp: 1690 },
    { symbol: 'INFY', name: 'Infosys', isin: 'INE009A01021', sector: 'IT', cap: 'LARGE', qty: 50, avg: 1620, ltp: 1520 },
    { symbol: 'TCS', name: 'Tata Consultancy Services', isin: 'INE467B01029', sector: 'IT', cap: 'LARGE', qty: 18, avg: 3600, ltp: 3850 },
    { symbol: 'ICICIBANK', name: 'ICICI Bank', isin: 'INE090A01021', sector: 'Financials', cap: 'LARGE', qty: 70, avg: 920, ltp: 1180 },
    { symbol: 'TATAMOTORS', name: 'Tata Motors', isin: 'INE155A01022', sector: 'Auto', cap: 'LARGE', qty: 80, avg: 640, ltp: 980 },
    { symbol: 'DIXON', name: 'Dixon Technologies', isin: 'INE935N01020', sector: 'Consumer Durables', cap: 'MID', qty: 8, avg: 9800, ltp: 12500 },
    { symbol: 'IEX', name: 'Indian Energy Exchange', isin: 'INE022Q01020', sector: 'Financials', cap: 'SMALL', qty: 300, avg: 180, ltp: 152 },
  ];

  // instrument reference maps so test users can reuse the same instruments
  const equityRef: Record<string, { id: string; ltp: number }> = {};
  const mfRef: Record<string, { id: string; nav: number }> = {};

  for (const e of equities) {
    const inst = await prisma.instrument.create({
      data: {
        type: 'EQUITY', symbol: e.symbol, isin: e.isin, name: e.name, exchange: 'NSE',
        sector: e.sector, marketCap: e.cap, benchmark: 'NIFTY50',
      },
    });
    await prisma.price.create({ data: { instrumentId: inst.id, asOf: new Date(), price: e.ltp, source: 'import' } });
    await prisma.holding.create({
      data: { userId: user.id, accountId: brokerAcc.id, instrumentId: inst.id, quantity: e.qty, avgCost: e.avg, currentPrice: e.ltp },
    });
    equityRef[e.symbol] = { id: inst.id, ltp: e.ltp };
  }

  // --- Mutual funds with underlying holdings (for overlap) ---
  const nifty50Top = [
    { name: 'Reliance Industries', isin: 'INE002A01018', weight: 9 },
    { name: 'HDFC Bank', isin: 'INE040A01034', weight: 8 },
    { name: 'ICICI Bank', isin: 'INE090A01021', weight: 7 },
    { name: 'Infosys', isin: 'INE009A01021', weight: 6 },
    { name: 'TCS', isin: 'INE467B01029', weight: 4 },
    { name: 'Larsen & Toubro', isin: 'INE018A01030', weight: 4 },
  ];
  const flexiTop = [
    { name: 'ICICI Bank', isin: 'INE090A01021', weight: 8 },
    { name: 'HDFC Bank', isin: 'INE040A01034', weight: 7 },
    { name: 'Infosys', isin: 'INE009A01021', weight: 6 },
    { name: 'Bharti Airtel', isin: 'INE397D01024', weight: 5 },
    { name: 'Reliance Industries', isin: 'INE002A01018', weight: 5 },
    { name: 'Axis Bank', isin: 'INE238A01034', weight: 4 },
  ];

  const mfs = [
    {
      name: 'UTI Nifty 50 Index Fund - Direct - Growth', amc: 'UTI', category: 'EQUITY', sub: 'Index', cap: 'LARGE',
      qty: 4200, avg: 110, nav: 142, holdings: nifty50Top, exit: [],
    },
    {
      name: 'Parag Parikh Flexi Cap Fund - Direct - Growth', amc: 'PPFAS', category: 'EQUITY', sub: 'Flexi Cap', cap: 'MULTI',
      qty: 3500, avg: 52, nav: 78, holdings: flexiTop, exit: [{ uptoDays: 365, percent: 1 }],
    },
    {
      name: 'Mirae Asset Large & Midcap - Direct - Growth', amc: 'Mirae', category: 'EQUITY', sub: 'Large & Mid Cap', cap: 'MID',
      qty: 1800, avg: 95, nav: 138, holdings: flexiTop.slice(0, 4), exit: [{ uptoDays: 365, percent: 1 }],
    },
    {
      name: 'HDFC Liquid Fund - Direct - Growth', amc: 'HDFC', category: 'LIQUID', sub: 'Liquid', cap: 'NA',
      qty: 90, avg: 4500, nav: 4720, holdings: [], exit: [],
    },
    {
      name: 'SBI Corporate Bond Fund - Direct - Growth', amc: 'SBI', category: 'DEBT', sub: 'Corporate Bond', cap: 'NA',
      qty: 6000, avg: 13.2, nav: 14.6, holdings: [], exit: [],
    },
  ];

  for (const m of mfs) {
    const inst = await prisma.instrument.create({
      data: { type: 'MUTUAL_FUND', name: m.name, sector: 'Fund (look-through)', marketCap: m.cap, currency: 'INR', benchmark: m.category === 'EQUITY' ? 'NIFTY500' : 'CRISIL' },
    });
    await prisma.mutualFund.create({
      data: {
        instrumentId: inst.id, amc: m.amc, category: m.category, subCategory: m.sub, plan: 'DIRECT', option: 'GROWTH',
        exitLoadRules: JSON.stringify(m.exit),
        portfolioHoldings: JSON.stringify(m.holdings),
        riskGrade: m.category === 'EQUITY' ? 'HIGH' : m.category === 'LIQUID' ? 'LOW' : 'MODERATE',
      },
    });
    await prisma.price.create({ data: { instrumentId: inst.id, asOf: new Date(), price: m.nav, source: 'import' } });
    await prisma.holding.create({
      data: { userId: user.id, accountId: mfAcc.id, instrumentId: inst.id, quantity: m.qty, avgCost: m.avg, currentPrice: m.nav, isLiquid: m.category === 'LIQUID' },
    });
    mfRef[m.name] = { id: inst.id, nav: m.nav };
  }

  // --- Cash ---
  const cashInst = await prisma.instrument.create({
    data: { type: 'CASH', name: 'HDFC Savings Account', sector: 'Cash', marketCap: 'NA' },
  });
  await prisma.holding.create({
    data: { userId: user.id, accountId: bankAcc.id, instrumentId: cashInst.id, quantity: 1, avgCost: 350000, currentPrice: 350000, isLiquid: true },
  });

  // --- Liabilities ---
  await prisma.liability.createMany({
    data: [
      { userId: user.id, name: 'Home Loan', kind: 'HOME_LOAN', principal: 5000000, outstanding: 3850000, interestRate: 8.6, emiAmount: 43500, emiDay: 5, lender: 'SBI', tenureMonths: 240 },
      { userId: user.id, name: 'Car Loan', kind: 'CAR_LOAN', principal: 900000, outstanding: 420000, interestRate: 9.5, emiAmount: 18200, emiDay: 10, lender: 'HDFC', tenureMonths: 60 },
      { userId: user.id, name: 'Credit Card (revolving)', kind: 'CREDIT_CARD', principal: 120000, outstanding: 85000, interestRate: 38, emiAmount: 8000, lender: 'Amex' },
    ],
  });

  // --- Goals ---
  const yearsOut = (y: number) => new Date(Date.now() + y * 365 * 24 * 3600 * 1000);
  await prisma.goal.createMany({
    data: [
      { userId: user.id, name: 'Retirement', kind: 'RETIREMENT', targetAmount: 50000000, targetDate: yearsOut(22), currentAmount: 2500000, monthlyContribution: 35000, expectedReturn: 12, priority: 1 },
      { userId: user.id, name: "Child's Education", kind: 'EDUCATION', targetAmount: 8000000, targetDate: yearsOut(12), currentAmount: 900000, monthlyContribution: 18000, expectedReturn: 11, priority: 1 },
      { userId: user.id, name: 'Emergency Fund', kind: 'EMERGENCY', targetAmount: 600000, targetDate: yearsOut(1), currentAmount: 350000, monthlyContribution: 15000, expectedReturn: 6, priority: 2 },
    ],
  });

  // --- Transactions for XIRR (approximate purchase history) ---
  const txns = [
    { type: 'BUY', name: 'Reliance Industries', date: yearsOut(-2.5), amount: -94000 },
    { type: 'BUY', name: 'HDFC Bank', date: yearsOut(-2.2), amount: -88800 },
    { type: 'BUY', name: 'Infosys', date: yearsOut(-1.8), amount: -81000 },
    { type: 'SIP', name: 'Parag Parikh Flexi Cap', date: yearsOut(-2.0), amount: -182000 },
    { type: 'SIP', name: 'UTI Nifty 50 Index Fund', date: yearsOut(-3.0), amount: -462000 },
    { type: 'BUY', name: 'ICICI Bank', date: yearsOut(-1.5), amount: -64400 },
    { type: 'BUY', name: 'Tata Motors', date: yearsOut(-1.2), amount: -51200 },
    { type: 'DEPOSIT', name: 'HDFC Liquid Fund', date: yearsOut(-1.0), amount: -405000 },
  ];
  for (const t of txns) {
    await prisma.transaction.create({
      data: {
        userId: user.id, type: t.type, tradeDate: t.date, amount: t.amount,
        externalId: `seed:${t.type}:${t.name}:${t.amount}`,
      },
    });
  }

  // --- Monthly income (dividends + interest) over the last 12 months ---
  const monthStart = (monthsAgo: number) => {
    const d = new Date();
    d.setMonth(d.getMonth() - monthsAgo, 12);
    d.setHours(0, 0, 0, 0);
    return d;
  };
  for (let m = 11; m >= 0; m--) {
    // Dividends land roughly quarterly; interest from liquid/debt funds monthly.
    if (m % 3 === 0) {
      const amt = 4200 + Math.round(Math.random() * 2600);
      await prisma.transaction.create({
        data: { userId: user.id, type: 'DIVIDEND', tradeDate: monthStart(m), amount: amt, notes: 'Equity dividends', externalId: `seed:DIV:${m}` },
      });
    }
    const interest = 1400 + Math.round(Math.random() * 900);
    await prisma.transaction.create({
      data: { userId: user.id, type: 'INTEREST', tradeDate: monthStart(m), amount: interest, notes: 'Liquid/debt fund accrual', externalId: `seed:INT:${m}` },
    });
  }

  // --- Expenses over the last 6 months (recurring + variable) ---
  const expenseTemplate: { category: string; description: string; amount: number; recurring: boolean }[] = [
    { category: 'HOUSING', description: 'Rent / maintenance', amount: 28000, recurring: true },
    { category: 'UTILITIES', description: 'Electricity, internet, phone', amount: 4200, recurring: true },
    { category: 'FOOD', description: 'Groceries & dining', amount: 18500, recurring: true },
    { category: 'TRANSPORT', description: 'Fuel & cabs', amount: 6800, recurring: true },
    { category: 'INSURANCE', description: 'Term + health premium', amount: 5200, recurring: true },
    { category: 'ENTERTAINMENT', description: 'Subscriptions & outings', amount: 3500, recurring: false },
    { category: 'SHOPPING', description: 'Household & personal', amount: 7400, recurring: false },
    { category: 'HEALTH', description: 'Pharmacy & checkups', amount: 2600, recurring: false },
  ];
  for (let m = 5; m >= 0; m--) {
    for (const e of expenseTemplate) {
      // vary the non-recurring items month to month
      const jitter = e.recurring ? 1 : 0.5 + Math.random();
      const spentAt = monthStart(m);
      spentAt.setDate(3 + Math.floor(Math.random() * 24));
      await prisma.expense.create({
        data: {
          userId: user.id, category: e.category, description: e.description,
          amount: Math.round(e.amount * jitter), spentAt, recurring: e.recurring,
        },
      });
    }
  }

  // --- A sample alert + watchlist + decision log ---
  await prisma.alert.create({
    data: { userId: user.id, type: 'CONCENTRATION', severity: 'warning', title: 'IT sector exposure elevated', message: 'IT (Infosys + TCS) is a meaningful share of equity. Review against your 30% sector cap.' },
  });
  await prisma.watchlistItem.create({
    data: { userId: user.id, symbol: 'BAJFINANCE', name: 'Bajaj Finance', targetPrice: 6500, note: 'Add on dip for NBFC exposure.' },
  });
  await prisma.decisionLog.create({
    data: { userId: user.id, event: 'NOTE', summary: 'Initial portfolio imported from broker + CAMS statements.' },
  });

  // -------------------------------------------------------------------------
  // Test users — each with their own portfolio, goal, income and expenses.
  // Login password for every test user is: test1234
  // -------------------------------------------------------------------------
  interface UserSpec {
    email: string; name: string; appetite: string; exp: number; cash: number;
    equities: { sym: string; qty: number; avg: number }[];
    funds: { name: string; qty: number; avg: number }[];
    goals: { name: string; kind: string; target: number; years: number; current: number; monthly: number; ret: number }[];
  }

  async function makeUser(spec: UserSpec) {
    const u = await prisma.user.create({
      data: { email: spec.email, name: spec.name, passwordHash: await bcrypt.hash('test1234', 10) },
    });
    await prisma.riskProfile.create({
      data: { userId: u.id, appetite: spec.appetite, horizon: 'LONG', liquidityNeedMonths: 6 },
    });
    const acc = await prisma.account.create({ data: { userId: u.id, name: 'Portfolio', kind: 'BROKER' } });

    for (const h of spec.equities) {
      const ref = equityRef[h.sym];
      if (!ref) continue;
      await prisma.holding.create({
        data: { userId: u.id, accountId: acc.id, instrumentId: ref.id, quantity: h.qty, avgCost: h.avg, currentPrice: ref.ltp },
      });
      await prisma.transaction.create({
        data: { userId: u.id, type: 'BUY', tradeDate: monthStart(10), amount: -(h.qty * h.avg), externalId: `${spec.email}:BUY:${h.sym}` },
      });
    }
    for (const h of spec.funds) {
      const ref = mfRef[h.name];
      if (!ref) continue;
      await prisma.holding.create({
        data: { userId: u.id, accountId: acc.id, instrumentId: ref.id, quantity: h.qty, avgCost: h.avg, currentPrice: ref.nav, isLiquid: h.name.includes('Liquid') },
      });
      await prisma.transaction.create({
        data: { userId: u.id, type: 'SIP', tradeDate: monthStart(9), amount: -(h.qty * h.avg), externalId: `${spec.email}:SIP:${h.name}` },
      });
    }
    if (spec.cash > 0) {
      await prisma.holding.create({
        data: { userId: u.id, accountId: acc.id, instrumentId: cashInst.id, quantity: 1, avgCost: spec.cash, currentPrice: spec.cash, isLiquid: true },
      });
    }
    for (const g of spec.goals) {
      await prisma.goal.create({
        data: { userId: u.id, name: g.name, kind: g.kind, targetAmount: g.target, targetDate: yearsOut(g.years), currentAmount: g.current, monthlyContribution: g.monthly, expectedReturn: g.ret },
      });
    }
    // 6 months of income + expenses so the Analytics charts are populated
    const cats: [string, string, number][] = [
      ['HOUSING', 'Rent', spec.exp * 0.4],
      ['FOOD', 'Groceries & dining', spec.exp * 0.25],
      ['TRANSPORT', 'Commute', spec.exp * 0.12],
      ['UTILITIES', 'Bills', spec.exp * 0.1],
      ['SHOPPING', 'Misc', spec.exp * 0.13],
    ];
    for (let m = 5; m >= 0; m--) {
      if (m % 3 === 0) {
        await prisma.transaction.create({
          data: { userId: u.id, type: 'DIVIDEND', tradeDate: monthStart(m), amount: 2000 + Math.round(Math.random() * 3000), externalId: `${spec.email}:DIV:${m}` },
        });
      }
      await prisma.transaction.create({
        data: { userId: u.id, type: 'INTEREST', tradeDate: monthStart(m), amount: 700 + Math.round(Math.random() * 600), externalId: `${spec.email}:INT:${m}` },
      });
      for (const [cat, desc, amt] of cats) {
        const d = monthStart(m);
        d.setDate(5 + Math.floor(Math.random() * 20));
        await prisma.expense.create({
          data: { userId: u.id, category: cat, description: desc, amount: Math.round(amt), spentAt: d, recurring: cat === 'HOUSING' },
        });
      }
    }
  }

  const testSpecs: UserSpec[] = [
    {
      email: 'alice@portfolio.app', name: 'Alice (Growth)', appetite: 'GROWTH', exp: 65000, cash: 200000,
      equities: [{ sym: 'RELIANCE', qty: 20, avg: 2400 }, { sym: 'INFY', qty: 30, avg: 1500 }, { sym: 'ICICIBANK', qty: 40, avg: 950 }],
      funds: [{ name: 'UTI Nifty 50 Index Fund - Direct - Growth', qty: 2000, avg: 115 }, { name: 'HDFC Liquid Fund - Direct - Growth', qty: 40, avg: 4500 }],
      goals: [{ name: 'Retirement', kind: 'RETIREMENT', target: 30000000, years: 20, current: 1500000, monthly: 30000, ret: 12 }],
    },
    {
      email: 'bob@portfolio.app', name: 'Bob (Conservative)', appetite: 'CONSERVATIVE', exp: 45000, cash: 500000,
      equities: [{ sym: 'HDFCBANK', qty: 30, avg: 1550 }],
      funds: [{ name: 'SBI Corporate Bond Fund - Direct - Growth', qty: 8000, avg: 13.5 }, { name: 'HDFC Liquid Fund - Direct - Growth', qty: 120, avg: 4600 }],
      goals: [{ name: 'Emergency Fund', kind: 'EMERGENCY', target: 500000, years: 1, current: 300000, monthly: 20000, ret: 6 }],
    },
    {
      email: 'priya@portfolio.app', name: 'Priya (Aggressive)', appetite: 'AGGRESSIVE', exp: 80000, cash: 100000,
      equities: [{ sym: 'TATAMOTORS', qty: 60, avg: 700 }, { sym: 'DIXON', qty: 6, avg: 10500 }, { sym: 'IEX', qty: 400, avg: 175 }],
      funds: [{ name: 'Parag Parikh Flexi Cap Fund - Direct - Growth', qty: 2500, avg: 55 }, { name: 'Mirae Asset Large & Midcap - Direct - Growth', qty: 1500, avg: 100 }],
      goals: [{ name: 'Wealth Creation', kind: 'WEALTH', target: 20000000, years: 15, current: 800000, monthly: 40000, ret: 14 }],
    },
  ];
  for (const s of testSpecs) await makeUser(s);

  console.log(`Seeded demo user:  ${email} / demo1234`);
  console.log('Seeded test users (password: test1234):');
  for (const s of testSpecs) console.log(`  - ${s.email}  (${s.name})`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
