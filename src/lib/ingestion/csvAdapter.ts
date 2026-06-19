// Generic CSV/Excel adapter. Accepts a flexible holdings CSV with a header row.
// Recognised columns (case-insensitive, flexible aliases):
//   type, symbol, isin, name, quantity, avg_cost, current_price, sector,
//   market_cap, amc, category, sub_category, plan, is_liquid, account
// This is the default manual-upload path; broker-specific adapters can subclass
// the same normalization by mapping their columns onto these keys.

import Papa from 'papaparse';
import type {
  AdapterContext,
  FeedAdapter,
  NormalizedHolding,
  ParseResult,
  AssetKind,
} from './types';

const COL_ALIASES: Record<string, string[]> = {
  type: ['type', 'asset_type', 'instrument_type'],
  symbol: ['symbol', 'ticker', 'trading_symbol', 'scheme_code'],
  isin: ['isin'],
  name: ['name', 'instrument', 'scheme_name', 'company', 'security'],
  quantity: ['quantity', 'qty', 'units', 'shares'],
  avgCost: ['avg_cost', 'avgcost', 'average_cost', 'buy_price', 'cost', 'avg_price'],
  currentPrice: ['current_price', 'ltp', 'nav', 'price', 'market_price'],
  sector: ['sector'],
  marketCap: ['market_cap', 'marketcap', 'cap'],
  amc: ['amc', 'fund_house'],
  category: ['category'],
  subCategory: ['sub_category', 'subcategory', 'fund_type'],
  plan: ['plan'],
  isLiquid: ['is_liquid', 'liquid'],
  account: ['account', 'broker', 'folio'],
};

function buildHeaderMap(headers: string[]): Record<string, number> {
  const map: Record<string, number> = {};
  headers.forEach((h, i) => {
    const norm = h.trim().toLowerCase().replace(/\s+/g, '_');
    for (const [canonical, aliases] of Object.entries(COL_ALIASES)) {
      if (aliases.includes(norm)) map[canonical] = i;
    }
  });
  return map;
}

function inferKind(rawType: string, name: string, hasIsin: boolean): AssetKind {
  const t = (rawType || '').toLowerCase();
  if (/etf/.test(t)) return 'ETF';
  if (/(mutual|mf|fund|scheme)/.test(t) || /fund/i.test(name)) return 'MUTUAL_FUND';
  if (/(bond|debenture|ncd|gsec)/.test(t)) return 'BOND';
  if (/(cash|liquid|savings|bank|fd)/.test(t)) return 'CASH';
  if (/(equity|stock|share)/.test(t)) return 'EQUITY';
  return hasIsin ? 'EQUITY' : 'OTHER';
}

function num(v: string | undefined): number {
  if (!v) return 0;
  const n = parseFloat(String(v).replace(/[₹,\s]/g, ''));
  return isNaN(n) ? 0 : n;
}

export class GenericCsvAdapter implements FeedAdapter {
  key = 'generic_csv';
  label = 'CSV / Excel Upload';
  type = 'CSV';
  supportsScheduledSync = false;

  async parse(ctx: AdapterContext): Promise<ParseResult> {
    const result: ParseResult = {
      holdings: [],
      transactions: [],
      liabilities: [],
      errors: [],
      warnings: [],
    };
    if (!ctx.rawText) {
      result.errors.push({ message: 'No file content provided.' });
      return result;
    }

    const parsed = Papa.parse<string[]>(ctx.rawText.trim(), {
      skipEmptyLines: true,
    });
    if (parsed.errors.length) {
      for (const e of parsed.errors.slice(0, 5)) {
        result.errors.push({ row: e.row, message: e.message });
      }
    }
    const rows = parsed.data;
    if (rows.length < 2) {
      result.errors.push({ message: 'CSV needs a header row and at least one data row.' });
      return result;
    }

    const headerMap = buildHeaderMap(rows[0]);
    if (headerMap.name == null || headerMap.quantity == null) {
      result.errors.push({
        message: 'Could not find required columns. Need at least "name" and "quantity".',
      });
      return result;
    }

    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      const get = (k: string) => (headerMap[k] != null ? row[headerMap[k]] : undefined);
      const name = (get('name') || '').trim();
      if (!name) {
        result.warnings.push(`Row ${i + 1}: skipped (no name).`);
        continue;
      }
      const quantity = num(get('quantity'));
      const isin = (get('isin') || '').trim() || undefined;
      const kind = inferKind(get('type') || '', name, !!isin);
      const avgCost = num(get('avgCost'));
      if (quantity <= 0 && kind !== 'CASH') {
        result.warnings.push(`Row ${i + 1} (${name}): non-positive quantity.`);
      }
      const holding: NormalizedHolding = {
        kind,
        symbol: (get('symbol') || '').trim() || undefined,
        isin,
        name,
        quantity: kind === 'CASH' && quantity === 0 ? 1 : quantity,
        avgCost: kind === 'CASH' && avgCost === 0 ? num(get('currentPrice')) : avgCost,
        currentPrice: get('currentPrice') ? num(get('currentPrice')) : undefined,
        sector: (get('sector') || '').trim() || undefined,
        marketCap: (get('marketCap') || '').trim().toUpperCase() || undefined,
        amc: (get('amc') || '').trim() || undefined,
        category: (get('category') || '').trim().toUpperCase() || undefined,
        subCategory: (get('subCategory') || '').trim() || undefined,
        plan: (get('plan') || '').trim().toUpperCase() || undefined,
        isLiquid: /true|yes|1/i.test(get('isLiquid') || '') || kind === 'CASH',
        account: (get('account') || '').trim() || undefined,
      };
      result.holdings.push(holding);
    }

    if (!result.holdings.length && !result.errors.length) {
      result.errors.push({ message: 'No valid holdings parsed.' });
    }
    return result;
  }
}
