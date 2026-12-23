import type {
  AccountItem,
  CandlePoint,
  CandlesResponse,
  CommissionItem,
  Currency,
  ExchangeRateInfo,
  HoldingItem,
  MarketCountry,
  StockSearchItem,
} from '@toss-sim/shared';
import { credentialsStore, type TossCredentialsStore } from './config.js';

export class TossAPIError extends Error {
  statusCode: number;
  errorCode: string;
  detail?: unknown;

  constructor(
    message: string,
    statusCode = 502,
    errorCode = 'TOSS_API_ERROR',
    detail?: unknown,
  ) {
    super(message);
    this.name = 'TossAPIError';
    this.statusCode = statusCode;
    this.errorCode = errorCode;
    this.detail = detail;
  }
}

const KR_MARKETS = new Set(['KOSPI', 'KOSDAQ', 'KR_ETC']);
const US_MARKETS = new Set(['NASDAQ', 'NYSE', 'AMEX', 'US_ETC']);

function inferMarketCountry(market: string | undefined | null, symbol: string): MarketCountry {
  if (market) {
    if (KR_MARKETS.has(market)) return 'KR';
    if (US_MARKETS.has(market)) return 'US';
  }
  if (symbol.length === 6 && /^\d/.test(symbol)) {
    return 'KR';
  }
  return 'US';
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class TossOpenAPIClient {
  private store: TossCredentialsStore;
  private accessToken: string | null = null;
  private tokenExpiresAt = 0; // ms epoch
  private pendingTokenPromise: Promise<string> | null = null;
  private marketCache = new Map<string, { fetchedAt: number; items: StockSearchItem[] }>();
  private readonly marketCacheTtlMs = 6 * 60 * 60 * 1000;

  constructor(store: TossCredentialsStore) {
    this.store = store;
  }

  invalidateToken(): void {
    this.accessToken = null;
    this.tokenExpiresAt = 0;
  }

  tokenRemainingSeconds(): number | null {
    if (!this.accessToken) return null;
    return Math.max(0, Math.floor((this.tokenExpiresAt - Date.now()) / 1000));
  }

  async getAccessToken(forceRefresh = false): Promise<string> {
    if (!this.store.isConfigured) {
      throw new TossAPIError(
        '토스증권 Open API 키(Client ID / Client Secret)가 설정되지 않았습니다. 우측 상단 [API 연결]에서 키를 입력해 주세요.',
        401,
        'NOT_CONFIGURED',
      );
    }

    const now = Date.now();
    if (!forceRefresh && this.accessToken && now < this.tokenExpiresAt - 5 * 60 * 1000) {
      return this.accessToken;
    }

    if (this.pendingTokenPromise && !forceRefresh) {
      return this.pendingTokenPromise;
    }

    const promise = this.issueAccessToken();
    this.pendingTokenPromise = promise;
    try {
      return await promise;
    } finally {
      if (this.pendingTokenPromise === promise) {
        this.pendingTokenPromise = null;
      }
    }
  }

  private async issueAccessToken(): Promise<string> {
    const url = `${this.store.baseUrl}/oauth2/token`;
    const body = new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: this.store.clientId ?? '',
      client_secret: this.store.clientSecret ?? '',
    });

    let resp: Response;
    try {
      resp = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
        },
        body,
        signal: AbortSignal.timeout(15_000),
      });
    } catch (err) {
      throw new TossAPIError(
        `토스증권 Open API 서버 연결에 실패했습니다: ${err instanceof Error ? err.message : String(err)}`,
        503,
        'NETWORK_ERROR',
      );
    }

    if (!resp.ok) {
      await this.throwTossError(resp);
    }

    const payload = (await resp.json()) as {
      access_token?: string;
      expires_in?: number;
    };
    if (!payload.access_token) {
      throw new TossAPIError(
        '토스증권 OAuth2 응답에 access_token이 없습니다.',
        502,
        'INVALID_TOKEN_RESPONSE',
      );
    }

    const expiresInSec = Number(payload.expires_in ?? 86400);
    this.accessToken = payload.access_token;
    this.tokenExpiresAt = Date.now() + expiresInSec * 1000;
    return this.accessToken;
  }

  private async throwTossError(resp: Response): Promise<never> {
    let code: string | undefined;
    let msg: string | undefined;
    let detail: unknown;

    const rawText = await resp.text().catch(() => '');
    try {
      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      if (parsed.error && typeof parsed.error === 'object') {
        const err = parsed.error as Record<string, unknown>;
        code = String(err.code ?? err.errorCode ?? '');
        msg = typeof err.message === 'string' ? err.message : undefined;
        detail = err;
      } else {
        code = typeof parsed.code === 'string'
          ? parsed.code
          : typeof parsed.error === 'string'
            ? parsed.error
            : undefined;
        msg =
          typeof parsed.message === 'string'
            ? parsed.message
            : typeof parsed.error_description === 'string'
              ? parsed.error_description
              : undefined;
        detail = parsed;
      }
    } catch {
      msg = rawText.slice(0, 300) || undefined;
    }

    let friendly = msg || `토스증권 API 오류 (HTTP ${resp.status})`;
    const combinedLower = `${code || ''} ${msg || ''}`.toLowerCase();
    if (
      (combinedLower.includes('ip') && combinedLower.includes('allow')) ||
      combinedLower.includes('ip-not-allowed') ||
      combinedLower.includes('ip_not_allowed')
    ) {
      friendly =
        '허용되지 않은 IP 주소입니다 (IP address not allowed). 토스증권 PC 웹(WTS) [설정 → Open API]에서 아래에 표시된 현재 공인 IPv4 주소를 등록한 뒤 다시 시도해 주세요. (VPN 사용 중이면 해제하거나 VPN IP를 등록해야 합니다.)';
    } else if (resp.status === 401) {
      friendly = `토스증권 인증에 실패했습니다 (${msg || 'Client ID / Secret 확인 필요'}). 키가 정확한지 확인해 주세요.`;
    } else if (resp.status === 429) {
      friendly = '토스증권 API 호출 한도를 잠시 초과했습니다. 잠시 후 다시 시도해 주세요.';
    }

    throw new TossAPIError(
      friendly,
      resp.status >= 400 && resp.status < 600 ? resp.status : 502,
      code || `HTTP_${resp.status}`,
      detail,
    );
  }

  private async request<T>(
    method: 'GET' | 'POST',
    endpoint: string,
    options?: {
      params?: Record<string, string | number | boolean | undefined>;
      requireAccount?: boolean;
      accountSeq?: number | null;
      retryOn401?: boolean;
    },
  ): Promise<T> {
    const token = await this.getAccessToken();
    const headers: Record<string, string> = {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    };

    if (options?.requireAccount) {
      let seq = options.accountSeq ?? this.store.accountSeq;
      if (seq === null || seq === undefined) {
        const accounts = await this.getAccounts();
        if (accounts.length === 0) {
          throw new TossAPIError('조회된 토스증권 계좌가 없습니다.', 404, 'NO_ACCOUNT');
        }
        const brokerage = accounts.find((a) => a.account_type === 'BROKERAGE') ?? accounts[0];
        seq = brokerage.account_seq;
        this.store.setAccountSeq(seq);
      }
      headers['X-Tossinvest-Account'] = String(seq);
    }

    const url = new URL(`${this.store.baseUrl}${endpoint}`);
    if (options?.params) {
      for (const [k, v] of Object.entries(options.params)) {
        if (v !== undefined && v !== null) {
          url.searchParams.set(k, String(v));
        }
      }
    }

    let resp: Response;
    try {
      resp = await fetch(url, {
        method,
        headers,
        signal: AbortSignal.timeout(20_000),
      });
    } catch (err) {
      throw new TossAPIError(
        `토스증권 API 통신 오류: ${err instanceof Error ? err.message : String(err)}`,
        503,
        'NETWORK_ERROR',
      );
    }

    if (resp.status === 401 && (options?.retryOn401 ?? true)) {
      this.invalidateToken();
      return this.request<T>(method, endpoint, { ...options, retryOn401: false });
    }

    if (!resp.ok) {
      await this.throwTossError(resp);
    }

    const data = (await resp.json()) as { result?: T } & T;
    if (data && typeof data === 'object' && 'result' in data) {
      return data.result as T;
    }
    return data;
  }

  // --- Stock Master & Search ---

  async getStocksBySymbols(symbols: string[]): Promise<StockSearchItem[]> {
    const cleaned = symbols.map((s) => s.trim().toUpperCase()).filter(Boolean);
    if (cleaned.length === 0) return [];

    const result = await this.request<
      Array<{
        symbol: string;
        name?: string;
        englishName?: string;
        market?: string;
        currency?: string;
        securityType?: string;
      }>
    >('GET', '/api/v1/stocks', {
      params: { symbols: cleaned.slice(0, 200).join(',') },
    });

    return (result ?? []).map((raw) => {
      const country = inferMarketCountry(raw.market, raw.symbol);
      const currency: Currency = raw.currency === 'KRW' || country === 'KR' ? 'KRW' : 'USD';
      return {
        symbol: raw.symbol,
        name: raw.name || raw.symbol,
        english_name: raw.englishName ?? null,
        market: raw.market || (country === 'KR' ? 'KOSPI' : 'NASDAQ'),
        market_country: country,
        currency,
        security_type: raw.securityType ?? null,
      };
    });
  }

  private async loadMarketCatalog(market: string): Promise<StockSearchItem[]> {
    const cached = this.marketCache.get(market);
    if (cached && Date.now() - cached.fetchedAt < this.marketCacheTtlMs) {
      return cached.items;
    }

    const result = await this.request<
      Array<{
        symbol: string;
        name?: string;
        securityType?: string;
      }>
    >('GET', '/api/v1/stocks/all', {
      params: { market, status: 'ACTIVE' },
    });

    const country: MarketCountry = KR_MARKETS.has(market) ? 'KR' : 'US';
    const currency: Currency = country === 'KR' ? 'KRW' : 'USD';
    const items: StockSearchItem[] = (result ?? [])
      .filter((r) => Boolean(r.symbol))
      .map((raw) => ({
        symbol: raw.symbol,
        name: raw.name || raw.symbol,
        english_name: null,
        market,
        market_country: country,
        currency,
        security_type: raw.securityType ?? null,
      }));

    this.marketCache.set(market, { fetchedAt: Date.now(), items });
    return items;
  }

  async searchStocks(
    query: string,
    marketFilter: 'ALL' | 'KR' | 'US' = 'ALL',
    limit = 20,
  ): Promise<StockSearchItem[]> {
    const q = query.trim();
    if (!q) return [];

    const qLower = q.toLowerCase();
    const qUpper = q.toUpperCase();
    const results: StockSearchItem[] = [];
    const seen = new Set<string>();

    // 1. Direct symbol lookup if query matches symbol pattern
    if (/^[A-Za-z0-9.-]{1,12}$/.test(q)) {
      try {
        const exact = await this.getStocksBySymbols([qUpper]);
        for (const item of exact) {
          if (marketFilter === 'ALL' || item.market_country === marketFilter) {
            if (!seen.has(item.symbol)) {
              seen.add(item.symbol);
              results.push(item);
            }
          }
        }
      } catch {
        // Fallback to catalog search below
      }
    }

    // 2. Search across cached Toss market catalogs
    const markets: string[] = [];
    if (marketFilter === 'ALL' || marketFilter === 'KR') {
      markets.push('KOSPI', 'KOSDAQ');
    }
    if (marketFilter === 'ALL' || marketFilter === 'US') {
      markets.push('NASDAQ', 'NYSE', 'AMEX');
    }

    const catalogs = await Promise.allSettled(markets.map((m) => this.loadMarketCatalog(m)));
    const scored: Array<{ score: number; item: StockSearchItem }> = [];

    for (const settled of catalogs) {
      if (settled.status !== 'fulfilled') continue;
      for (const item of settled.value) {
        if (seen.has(item.symbol)) continue;
        const symL = item.symbol.toLowerCase();
        const nameL = item.name.toLowerCase();
        let score = 0;
        if (symL === qLower || nameL === qLower) score = 100;
        else if (symL.startsWith(qLower) || nameL.startsWith(qLower)) score = 70;
        else if (symL.includes(qLower) || nameL.includes(qLower)) score = 40;

        if (score > 0) {
          if (item.security_type === 'STOCK' || item.security_type === 'FOREIGN_STOCK') {
            score += 5;
          }
          scored.push({ score, item });
        }
      }
    }

    scored.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (a.item.name.length !== b.item.name.length) return a.item.name.length - b.item.name.length;
      return a.item.symbol.localeCompare(b.item.symbol);
    });

    for (const { item } of scored) {
      if (seen.has(item.symbol)) continue;
      seen.add(item.symbol);
      results.push(item);
      if (results.length >= limit) break;
    }

    return results.slice(0, limit);
  }

  // --- Historical Candles (with automatic nextBefore pagination) ---

  async getCandles(
    symbol: string,
    interval: '1d' | '1m' = '1d',
    days = 365,
    adjusted = true,
  ): Promise<CandlesResponse> {
    const sym = symbol.trim().toUpperCase();
    let stockInfo: StockSearchItem | null = null;
    try {
      const infos = await this.getStocksBySymbols([sym]);
      if (infos.length > 0) stockInfo = infos[0];
    } catch {
      // Proceed even if stock metadata lookup fails
    }

    const targetCandles =
      interval === '1d'
        ? Math.max(30, Math.min(1500, Math.floor(days * 0.72) + 20))
        : Math.max(60, Math.min(600, days));

    type RawCandle = {
      timestamp: string;
      openPrice: string;
      highPrice: string;
      lowPrice: string;
      closePrice: string;
      volume?: string;
      currency?: string;
    };

    const allRaw: RawCandle[] = [];
    let before: string | undefined;
    const maxPages = Math.min(8, Math.ceil(targetCandles / 200));

    for (let page = 0; page < maxPages; page += 1) {
      const batchCount = Math.min(200, targetCandles - allRaw.length);
      if (batchCount <= 0) break;

      const result = await this.request<{ candles?: RawCandle[]; nextBefore?: string | null }>(
        'GET',
        '/api/v1/candles',
        {
          params: {
            symbol: sym,
            interval,
            count: batchCount,
            adjusted: String(adjusted),
            before,
          },
        },
      );

      const pageItems = result?.candles ?? [];
      if (pageItems.length === 0) break;
      allRaw.push(...pageItems);

      const nextBefore = result?.nextBefore;
      if (!nextBefore || pageItems.length < batchCount) break;
      before = nextBefore;

      // Respect 5 req/sec Toss candle API limit
      if (page < maxPages - 1) {
        await sleep(220);
      }
    }

    const byKey = new Map<string, CandlePoint>();
    let detectedCurrency: string | undefined;
    for (const raw of allRaw) {
      if (!raw.timestamp) continue;
      const timeKey = interval === '1d' ? raw.timestamp.slice(0, 10) : raw.timestamp;
      const cur = raw.currency || stockInfo?.currency;
      if (cur) detectedCurrency = cur;
      byKey.set(timeKey, {
        time: timeKey,
        timestamp: raw.timestamp,
        open: Number(raw.openPrice),
        high: Number(raw.highPrice),
        low: Number(raw.lowPrice),
        close: Number(raw.closePrice),
        volume: Number(raw.volume ?? '0'),
        currency: cur || 'KRW',
      });
    }

    const sortedCandles = Array.from(byKey.values()).sort((a, b) =>
      a.time.localeCompare(b.time),
    );

    const marketCountry: MarketCountry = stockInfo
      ? stockInfo.market_country
      : detectedCurrency === 'KRW'
        ? 'KR'
        : inferMarketCountry(null, sym);
    const currency: Currency =
      detectedCurrency === 'KRW' || marketCountry === 'KR' ? 'KRW' : 'USD';

    let latestPrice: number | null =
      sortedCandles.length > 0 ? sortedCandles[sortedCandles.length - 1].close : null;

    try {
      const prices = await this.request<Array<{ lastPrice?: string }>>('GET', '/api/v1/prices', {
        params: { symbols: sym },
      });
      if (Array.isArray(prices) && prices[0]?.lastPrice) {
        latestPrice = Number(prices[0].lastPrice);
      }
    } catch {
      // Fallback to latest candle close
    }

    return {
      symbol: sym,
      name: stockInfo?.name ?? sym,
      market: stockInfo?.market ?? null,
      market_country: marketCountry,
      currency,
      interval,
      candles: sortedCandles,
      latest_price: latestPrice,
    };
  }

  // --- Exchange Rate ---

  async getExchangeRate(
    baseCurrency = 'USD',
    quoteCurrency = 'KRW',
    dateTime?: string,
  ): Promise<ExchangeRateInfo> {
    const result = await this.request<{
      baseCurrency?: string;
      quoteCurrency?: string;
      rate: string;
      midRate?: string;
      validFrom?: string;
      validUntil?: string;
    }>('GET', '/api/v1/exchange-rate', {
      params: {
        baseCurrency: baseCurrency.toUpperCase(),
        quoteCurrency: quoteCurrency.toUpperCase(),
        dateTime,
      },
    });

    return {
      base_currency: result.baseCurrency || baseCurrency,
      quote_currency: result.quoteCurrency || quoteCurrency,
      rate: Number(result.rate),
      mid_rate: Number(result.midRate ?? result.rate),
      valid_from: result.validFrom ?? null,
      valid_until: result.validUntil ?? null,
    };
  }

  // --- Accounts, Holdings, Commissions ---

  async getAccounts(): Promise<AccountItem[]> {
    const result = await this.request<
      Array<{ accountNo: string; accountSeq: number; accountType?: string }>
    >('GET', '/api/v1/accounts');
    return (result ?? []).map((a) => ({
      account_no: String(a.accountNo),
      account_seq: Number(a.accountSeq),
      account_type: String(a.accountType ?? 'BROKERAGE'),
    }));
  }

  async getHoldings(accountSeq?: number | null): Promise<HoldingItem[]> {
    const result = await this.request<{
      items?: Array<{
        symbol: string;
        name?: string;
        marketCountry?: string;
        currency?: string;
        quantity: string;
        averagePurchasePrice: string;
        lastPrice: string;
      }>;
    }>('GET', '/api/v1/holdings', {
      requireAccount: true,
      accountSeq,
    });

    return (result?.items ?? []).map((raw) => {
      const qty = Number(raw.quantity ?? 0);
      const avg = Number(raw.averagePurchasePrice ?? 0);
      const last = Number(raw.lastPrice ?? 0);
      const marketVal = qty * last;
      const pnlAmt = (last - avg) * qty;
      const pnlRate = avg > 0 ? ((last - avg) / avg) * 100 : 0;
      const country: MarketCountry = raw.marketCountry === 'KR' ? 'KR' : 'US';
      const currency: Currency = raw.currency === 'KRW' ? 'KRW' : 'USD';
      return {
        symbol: String(raw.symbol),
        name: String(raw.name || raw.symbol),
        market_country: country,
        currency,
        quantity: qty,
        average_purchase_price: avg,
        last_price: last,
        profit_loss_rate: Math.round(pnlRate * 100) / 100,
        profit_loss_amount: Math.round(pnlAmt * 10000) / 10000,
        market_value: Math.round(marketVal * 10000) / 10000,
      };
    });
  }

  async getCommissions(accountSeq?: number | null): Promise<CommissionItem[]> {
    const result = await this.request<
      Array<{
        marketCountry: string;
        commissionRate: string;
        startDate?: string | null;
        endDate?: string | null;
      }>
    >('GET', '/api/v1/commissions', {
      requireAccount: true,
      accountSeq,
    });

    return (result ?? []).map((c) => ({
      market_country: String(c.marketCountry),
      commission_rate: Number(c.commissionRate),
      start_date: c.startDate ?? null,
      end_date: c.endDate ?? null,
    }));
  }
}

export const tossClient = new TossOpenAPIClient(credentialsStore);
