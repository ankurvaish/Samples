// Ingestion framework contracts.
// Every data channel — manual entry, CSV/Excel upload, broker API, MF RTA
// statement, bank feed — implements the FeedAdapter interface. This keeps the
// import pipeline identical regardless of source, so adding Zerodha/CAMS/etc.
// later is a new adapter, not a new pipeline.

export type AssetKind = 'EQUITY' | 'ETF' | 'MUTUAL_FUND' | 'BOND' | 'CASH' | 'OTHER';

/** A normalized holding row produced by any adapter. */
export interface NormalizedHolding {
  kind: AssetKind;
  symbol?: string;
  isin?: string;
  name: string;
  quantity: number;
  avgCost: number;
  currentPrice?: number;
  sector?: string;
  marketCap?: string;
  // MF specifics
  amc?: string;
  category?: string;
  subCategory?: string;
  plan?: string;
  exitLoadRules?: { uptoDays: number; percent: number }[];
  isLiquid?: boolean;
  account?: string;
}

/** A normalized transaction row (for XIRR / history). */
export interface NormalizedTransaction {
  type: string; // BUY | SELL | SIP | REDEEM | DIVIDEND | ...
  symbol?: string;
  isin?: string;
  name?: string;
  tradeDate: string; // ISO
  quantity?: number;
  price?: number;
  amount: number; // signed cashflow
  externalId?: string;
  account?: string;
}

export interface NormalizedLiability {
  name: string;
  kind: string;
  principal?: number;
  outstanding: number;
  interestRate: number;
  emiAmount?: number;
  lender?: string;
}

export interface ParseResult {
  holdings: NormalizedHolding[];
  transactions: NormalizedTransaction[];
  liabilities: NormalizedLiability[];
  errors: ImportError[];
  warnings: string[];
}

export interface ImportError {
  row?: number;
  field?: string;
  message: string;
}

export interface AdapterContext {
  // raw text for file-based adapters
  rawText?: string;
  // structured payload for API-based adapters
  payload?: unknown;
  // adapter-specific config (tokens, folio refs)
  config?: Record<string, unknown>;
}

export interface FeedAdapter {
  key: string; // zerodha | groww | cams | generic_csv | manual ...
  label: string;
  // BROKER | MF_RTA | BANK | LOAN | CSV | MANUAL
  type: string;
  /** Parse/normalize input into the canonical shape. */
  parse(ctx: AdapterContext): Promise<ParseResult>;
  /** Whether this adapter can pull data over an API (vs file upload only). */
  supportsScheduledSync?: boolean;
}
