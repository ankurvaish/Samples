// Import service: takes a normalized ParseResult and persists it with
// validation, instrument resolution, deduplication and reconciliation. Records a
// FeedImportJob with counters and a report for the audit trail.

import { prisma } from '../db';
import type { ParseResult, NormalizedHolding } from './types';

interface ImportOptions {
  userId: string;
  adapter: string;
  trigger?: string;
  dataSourceId?: string;
  // 'snapshot' replaces holdings to mirror the source; 'merge' adds/updates.
  mode?: 'snapshot' | 'merge';
}

interface ImportSummary {
  jobId: string;
  status: string;
  rowsTotal: number;
  rowsImported: number;
  rowsSkipped: number;
  rowsFailed: number;
  report: {
    errors: { message: string; row?: number }[];
    warnings: string[];
    created: number;
    updated: number;
    instrumentsCreated: number;
    liabilities: number;
    transactions: number;
  };
}

async function resolveInstrument(h: NormalizedHolding) {
  // Match by ISIN first, then symbol+type, then name.
  let inst = null;
  if (h.isin) {
    inst = await prisma.instrument.findUnique({ where: { isin: h.isin } });
  }
  if (!inst && h.symbol) {
    inst = await prisma.instrument.findFirst({
      where: { symbol: h.symbol, type: h.kind },
    });
  }
  if (!inst) {
    inst = await prisma.instrument.findFirst({ where: { name: h.name, type: h.kind } });
  }
  let created = false;
  if (!inst) {
    inst = await prisma.instrument.create({
      data: {
        type: h.kind,
        symbol: h.symbol,
        isin: h.isin,
        name: h.name,
        sector: h.sector,
        marketCap: h.marketCap || (h.kind === 'EQUITY' ? 'NA' : 'NA'),
      },
    });
    created = true;
  } else {
    // enrich missing reference fields without overwriting existing data
    const patch: Record<string, unknown> = {};
    if (!inst.sector && h.sector) patch.sector = h.sector;
    if ((!inst.marketCap || inst.marketCap === 'NA') && h.marketCap) patch.marketCap = h.marketCap;
    if (!inst.symbol && h.symbol) patch.symbol = h.symbol;
    if (Object.keys(patch).length) {
      inst = await prisma.instrument.update({ where: { id: inst.id }, data: patch });
    }
  }

  // Mutual fund side record
  if (h.kind === 'MUTUAL_FUND') {
    await prisma.mutualFund.upsert({
      where: { instrumentId: inst.id },
      create: {
        instrumentId: inst.id,
        amc: h.amc,
        category: h.category,
        subCategory: h.subCategory,
        plan: h.plan,
        exitLoadRules: h.exitLoadRules ? JSON.stringify(h.exitLoadRules) : null,
      },
      update: {
        amc: h.amc ?? undefined,
        category: h.category ?? undefined,
        subCategory: h.subCategory ?? undefined,
        plan: h.plan ?? undefined,
      },
    });
  }
  return { inst, created };
}

export async function runImport(parsed: ParseResult, opts: ImportOptions): Promise<ImportSummary> {
  const mode = opts.mode || 'snapshot';
  const rowsTotal =
    parsed.holdings.length + parsed.transactions.length + parsed.liabilities.length;

  const job = await prisma.feedImportJob.create({
    data: {
      userId: opts.userId,
      adapter: opts.adapter,
      trigger: opts.trigger || 'CSV',
      dataSourceId: opts.dataSourceId,
      status: 'running',
      rowsTotal,
    },
  });

  const report: ImportSummary['report'] = {
    errors: parsed.errors,
    warnings: parsed.warnings,
    created: 0,
    updated: 0,
    instrumentsCreated: 0,
    liabilities: 0,
    transactions: 0,
  };
  let imported = 0;
  let failed = 0;
  let skipped = 0;

  // Resolve / upsert account if holdings reference one
  const accountCache = new Map<string, string>();
  async function getAccountId(name?: string, kind = 'MANUAL'): Promise<string | undefined> {
    if (!name) return undefined;
    if (accountCache.has(name)) return accountCache.get(name);
    let acc = await prisma.account.findFirst({ where: { userId: opts.userId, name } });
    if (!acc) {
      acc = await prisma.account.create({
        data: { userId: opts.userId, name, kind, dataSourceId: opts.dataSourceId },
      });
    }
    accountCache.set(name, acc.id);
    return acc.id;
  }

  // Holdings
  for (const h of parsed.holdings) {
    try {
      if (!h.name || (h.quantity <= 0 && h.kind !== 'CASH')) {
        skipped++;
        continue;
      }
      const { inst, created } = await resolveInstrument(h);
      if (created) report.instrumentsCreated++;
      const accountId = await getAccountId(h.account, h.kind === 'MUTUAL_FUND' ? 'MF' : 'BROKER');

      // Dedup/reconcile: one holding per (user, instrument, account)
      const existing = await prisma.holding.findFirst({
        where: { userId: opts.userId, instrumentId: inst.id, accountId: accountId ?? null },
      });
      if (existing) {
        if (mode === 'merge') {
          const newQty = existing.quantity + h.quantity;
          const newCost =
            newQty > 0
              ? (existing.quantity * existing.avgCost + h.quantity * h.avgCost) / newQty
              : h.avgCost;
          await prisma.holding.update({
            where: { id: existing.id },
            data: { quantity: newQty, avgCost: newCost, currentPrice: h.currentPrice ?? existing.currentPrice },
          });
        } else {
          await prisma.holding.update({
            where: { id: existing.id },
            data: {
              quantity: h.quantity,
              avgCost: h.avgCost,
              currentPrice: h.currentPrice ?? existing.currentPrice,
              isLiquid: h.isLiquid ?? existing.isLiquid,
              asOf: new Date(),
            },
          });
        }
        report.updated++;
      } else {
        await prisma.holding.create({
          data: {
            userId: opts.userId,
            accountId,
            instrumentId: inst.id,
            quantity: h.quantity,
            avgCost: h.avgCost,
            currentPrice: h.currentPrice,
            isLiquid: h.isLiquid ?? h.kind === 'CASH',
          },
        });
        report.created++;
      }
      if (h.currentPrice && h.currentPrice > 0) {
        await prisma.price
          .upsert({
            where: { instrumentId_asOf: { instrumentId: inst.id, asOf: startOfDay(new Date()) } },
            create: { instrumentId: inst.id, asOf: startOfDay(new Date()), price: h.currentPrice, source: 'import' },
            update: { price: h.currentPrice },
          })
          .catch(() => undefined);
      }
      imported++;
    } catch (e) {
      failed++;
      report.errors.push({ message: `Holding "${h.name}": ${(e as Error).message}` });
    }
  }

  // Transactions (dedup by externalId)
  for (const t of parsed.transactions) {
    try {
      const externalId = t.externalId || hashTxn(opts.userId, t);
      const dupe = await prisma.transaction.findFirst({
        where: { userId: opts.userId, externalId },
      });
      if (dupe) {
        skipped++;
        continue;
      }
      let instrumentId: string | undefined;
      if (t.isin || t.symbol || t.name) {
        const inst = await prisma.instrument.findFirst({
          where: {
            OR: [
              t.isin ? { isin: t.isin } : undefined,
              t.symbol ? { symbol: t.symbol } : undefined,
              t.name ? { name: t.name } : undefined,
            ].filter(Boolean) as object[],
          },
        });
        instrumentId = inst?.id;
      }
      await prisma.transaction.create({
        data: {
          userId: opts.userId,
          instrumentId,
          type: t.type,
          tradeDate: new Date(t.tradeDate),
          quantity: t.quantity || 0,
          price: t.price || 0,
          amount: t.amount,
          externalId,
          importJobId: job.id,
        },
      });
      report.transactions++;
      imported++;
    } catch (e) {
      failed++;
      report.errors.push({ message: `Transaction: ${(e as Error).message}` });
    }
  }

  // Liabilities
  for (const l of parsed.liabilities) {
    try {
      const existing = await prisma.liability.findFirst({
        where: { userId: opts.userId, name: l.name },
      });
      if (existing) {
        await prisma.liability.update({
          where: { id: existing.id },
          data: { outstanding: l.outstanding, interestRate: l.interestRate, emiAmount: l.emiAmount ?? existing.emiAmount },
        });
      } else {
        await prisma.liability.create({
          data: {
            userId: opts.userId,
            name: l.name,
            kind: l.kind,
            principal: l.principal ?? l.outstanding,
            outstanding: l.outstanding,
            interestRate: l.interestRate,
            emiAmount: l.emiAmount ?? 0,
            lender: l.lender,
          },
        });
      }
      report.liabilities++;
      imported++;
    } catch (e) {
      failed++;
      report.errors.push({ message: `Liability "${l.name}": ${(e as Error).message}` });
    }
  }

  const status = failed > 0 ? (imported > 0 ? 'partial' : 'failed') : 'success';
  await prisma.feedImportJob.update({
    where: { id: job.id },
    data: {
      status,
      rowsImported: imported,
      rowsSkipped: skipped,
      rowsFailed: failed,
      report: JSON.stringify(report),
      finishedAt: new Date(),
    },
  });

  if (opts.dataSourceId) {
    await prisma.dataSource.update({
      where: { id: opts.dataSourceId },
      data: { lastSyncAt: new Date() },
    });
  }

  return { jobId: job.id, status, rowsTotal, rowsImported: imported, rowsSkipped: skipped, rowsFailed: failed, report };
}

function startOfDay(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function hashTxn(userId: string, t: { type: string; tradeDate: string; amount: number; name?: string }) {
  return `${userId}:${t.type}:${t.tradeDate}:${t.amount}:${t.name || ''}`;
}
