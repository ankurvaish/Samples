// Market data provider abstraction.
// The MVP ships a "mock" provider that returns the last-known price stored on a
// holding or in the Price table. Real providers (NSE/BSE quote APIs, AMFI NAV
// feed, vendor APIs) implement the same interface and are selected by env var.

export interface Quote {
  symbol: string;
  price: number;
  asOf: Date;
  source: string;
}

export interface MarketDataProvider {
  name: string;
  /** Fetch latest quotes for a set of symbols/isins. */
  getQuotes(keys: string[]): Promise<Record<string, Quote>>;
}

class MockProvider implements MarketDataProvider {
  name = 'mock';
  async getQuotes(): Promise<Record<string, Quote>> {
    // No external calls in the MVP. Pricing falls back to stored values; this
    // provider intentionally returns nothing so callers use last-known prices.
    return {};
  }
}

// Example shape for a future real provider (left unwired):
// class AmfiNavProvider implements MarketDataProvider { ... fetch AMFI NAV ... }

let provider: MarketDataProvider | null = null;

export function getMarketDataProvider(): MarketDataProvider {
  if (provider) return provider;
  switch (process.env.MARKET_DATA_PROVIDER) {
    // case 'amfi': provider = new AmfiNavProvider(); break;
    default:
      provider = new MockProvider();
  }
  return provider;
}
