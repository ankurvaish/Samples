// Adapter registry. New feeds register here; the import API looks them up by key.
// Broker/RTA adapters below are stubs that demonstrate the integration seam —
// they normalize onto the same canonical shape as the CSV adapter. When real
// API access is wired, only the `parse` body changes.

import type { AdapterContext, FeedAdapter, ParseResult } from './types';
import { GenericCsvAdapter } from './csvAdapter';

class ManualAdapter implements FeedAdapter {
  key = 'manual';
  label = 'Manual Entry';
  type = 'MANUAL';
  supportsScheduledSync = false;
  async parse(ctx: AdapterContext): Promise<ParseResult> {
    // Manual entry posts already-normalized JSON via the payload.
    const payload = (ctx.payload as Partial<ParseResult>) || {};
    return {
      holdings: payload.holdings || [],
      transactions: payload.transactions || [],
      liabilities: payload.liabilities || [],
      errors: [],
      warnings: [],
    };
  }
}

/**
 * Broker adapter stub. A real implementation would call the broker's holdings
 * API (e.g. Zerodha Kite /portfolio/holdings) using OAuth tokens in ctx.config,
 * then map the response onto NormalizedHolding[]. For the MVP it reuses the CSV
 * parser so a broker export can be dropped in unchanged.
 */
class BrokerStubAdapter implements FeedAdapter {
  supportsScheduledSync = true;
  private csv = new GenericCsvAdapter();
  constructor(
    public key: string,
    public label: string,
    public type: string = 'BROKER'
  ) {}
  async parse(ctx: AdapterContext): Promise<ParseResult> {
    // Until live API access exists, accept the broker's CSV export.
    const res = await this.csv.parse(ctx);
    res.warnings.push(
      `${this.label}: parsed via CSV fallback. Live API sync will be enabled once credentials are connected.`
    );
    return res;
  }
}

const adapters = new Map<string, FeedAdapter>();
function register(a: FeedAdapter) {
  adapters.set(a.key, a);
}

register(new GenericCsvAdapter());
register(new ManualAdapter());
register(new BrokerStubAdapter('zerodha', 'Zerodha (Kite)'));
register(new BrokerStubAdapter('groww', 'Groww'));
register(new BrokerStubAdapter('upstox', 'Upstox'));
register(new BrokerStubAdapter('angelone', 'Angel One'));
register(new BrokerStubAdapter('icicidirect', 'ICICI Direct'));
register(new BrokerStubAdapter('cams', 'CAMS (MF statement)', 'MF_RTA'));
register(new BrokerStubAdapter('kfintech', 'KFintech (MF statement)', 'MF_RTA'));
register(new BrokerStubAdapter('bank_csv', 'Bank Statement (CSV)', 'BANK'));

export function getAdapter(key: string): FeedAdapter | null {
  return adapters.get(key) || null;
}

export function listAdapters(): { key: string; label: string; type: string; live: boolean }[] {
  return [...adapters.values()].map((a) => ({
    key: a.key,
    label: a.label,
    type: a.type,
    live: !!a.supportsScheduledSync,
  }));
}
