import { useState } from 'react';
import {
  Briefcase,
  ChevronDown,
  ChevronUp,
  Coins,
  RefreshCw,
  Search,
  Sliders,
} from 'lucide-react';
import {
  formatMoney,
  formatPct,
  formatPrice,
  formatQty,
  type Currency,
  type FeeTaxConfig,
  type HoldingItem,
  type InitialPosition,
  type MarketCountry,
  type StockSearchItem,
} from '@toss-sim/shared';
import { api } from '../services/apiClient';
import { pnlTextColor } from '../utils/colors';

interface StockSidebarProps {
  connected: boolean;
  selectedSymbol: string;
  selectedCountry: MarketCountry;
  selectedCurrency: Currency;
  latestPrice: number | null;
  initialPosition: InitialPosition;
  feeTax: FeeTaxConfig;
  holdings: HoldingItem[];
  holdingsLoading: boolean;
  holdingsError: string | null;
  onSelectStock: (symbol: string, meta?: { name?: string; country?: MarketCountry }) => void;
  onSelectHolding: (holding: HoldingItem) => void;
  onRefreshHoldings: () => void;
  onChangeInitialPosition: (next: InitialPosition) => void;
  onChangeFeeTax: (next: FeeTaxConfig) => void;
  onSyncLiveFx: () => Promise<void>;
  onSyncCommissions: () => Promise<void>;
  onOpenApiSettings: () => void;
}

const QUICK_STOCKS: Array<{ symbol: string; name: string; country: MarketCountry }> = [
  { symbol: '005930', name: '삼성전자', country: 'KR' },
  { symbol: '000660', name: 'SK하이닉스', country: 'KR' },
  { symbol: 'NVDA', name: '엔비디아', country: 'US' },
  { symbol: 'TSLA', name: '테슬라', country: 'US' },
  { symbol: 'AAPL', name: '애플', country: 'US' },
  { symbol: 'PLTR', name: '팔란티어', country: 'US' },
];

export function StockSidebar({
  connected,
  selectedSymbol,
  selectedCountry,
  selectedCurrency,
  latestPrice,
  initialPosition,
  feeTax,
  holdings,
  holdingsLoading,
  holdingsError,
  onSelectStock,
  onSelectHolding,
  onRefreshHoldings,
  onChangeInitialPosition,
  onChangeFeeTax,
  onSyncLiveFx,
  onSyncCommissions,
  onOpenApiSettings,
}: StockSidebarProps) {
  const [tab, setTab] = useState<'search' | 'holdings'>('search');
  const [query, setQuery] = useState('');
  const [marketFilter, setMarketFilter] = useState<'ALL' | 'KR' | 'US'>('ALL');
  const [searchResults, setSearchResults] = useState<StockSearchItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchErr, setSearchErr] = useState<string | null>(null);
  const [feeOpen, setFeeOpen] = useState(true);
  const [syncingFx, setSyncingFx] = useState(false);
  const [syncingComm, setSyncingComm] = useState(false);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    if (!connected) {
      onOpenApiSettings();
      return;
    }
    setSearching(true);
    setSearchErr(null);
    try {
      const items = await api.searchStocks(q, marketFilter);
      setSearchResults(items);
      if (items.length === 0) {
        setSearchErr('일치하는 종목이 없습니다. 심볼(예: 005930, AAPL)로 검색해 보세요.');
      }
    } catch (err) {
      setSearchErr(err instanceof Error ? err.message : '검색 실패');
    } finally {
      setSearching(false);
    }
  };

  const currentHoldReturn =
    latestPrice && initialPosition.avg_price > 0
      ? ((latestPrice - initialPosition.avg_price) / initialPosition.avg_price) * 100
      : null;

  const initialInvested = initialPosition.quantity * initialPosition.avg_price;

  return (
    <aside className="flex w-full flex-col gap-4 lg:w-[350px] lg:shrink-0">
      {/* 1. Stock Picker & Real Toss Holdings */}
      <section className="rounded-2xl border border-[#E5E8EB] bg-white p-4 shadow-2xs">
        <div className="mb-3 grid grid-cols-2 rounded-xl bg-[#F2F4F6] p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setTab('search')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 transition ${
              tab === 'search'
                ? 'bg-white text-[#191F28] shadow-xs'
                : 'text-[#6B7684] hover:text-[#191F28]'
            }`}
          >
            <Search className="h-3.5 w-3.5" />
            종목 검색
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('holdings');
              if (connected && holdings.length === 0) onRefreshHoldings();
            }}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 transition ${
              tab === 'holdings'
                ? 'bg-white text-[#191F28] shadow-xs'
                : 'text-[#6B7684] hover:text-[#191F28]'
            }`}
          >
            <Briefcase className="h-3.5 w-3.5" />
            내 토스 보유종목
          </button>
        </div>

        {tab === 'search' ? (
          <div className="space-y-3">
            <div className="flex gap-1.5">
              {(['ALL', 'KR', 'US'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMarketFilter(m)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    marketFilter === m
                      ? 'bg-[#191F28] text-white'
                      : 'bg-[#F2F4F6] text-[#4E5968] hover:bg-[#E5E8EB]'
                  }`}
                >
                  {m === 'ALL' ? '전체' : m === 'KR' ? '국내 (KR)' : '미국 (US)'}
                </button>
              ))}
            </div>

            <form onSubmit={handleSearch} className="flex gap-1.5">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8B95A1]" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="종목명 또는 티커 (005930, NVDA)"
                  className="w-full rounded-xl border border-[#D1D6DB] py-2 pr-3 pl-9 text-sm text-[#191F28] outline-none transition focus:border-[#3182F6] focus:ring-2 focus:ring-[#3182F6]/20"
                />
              </div>
              <button
                type="submit"
                disabled={searching}
                className="rounded-xl bg-[#3182F6] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#1B64DA] disabled:opacity-50"
              >
                {searching ? '...' : '검색'}
              </button>
            </form>

            {searchErr && <p className="text-xs text-[#D92D20]">{searchErr}</p>}

            {searchResults.length > 0 && (
              <div className="max-h-56 divide-y divide-[#F2F4F6] overflow-y-auto rounded-xl border border-[#E5E8EB]">
                {searchResults.map((item) => (
                  <button
                    key={`${item.market}-${item.symbol}`}
                    type="button"
                    onClick={() =>
                      onSelectStock(item.symbol, {
                        name: item.name,
                        country: item.market_country,
                      })
                    }
                    className={`flex w-full items-center justify-between px-3 py-2.5 text-left transition hover:bg-[#F9FAFB] ${
                      selectedSymbol === item.symbol ? 'bg-[#E8F3FF]/60' : ''
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <p className="truncate text-sm font-semibold text-[#191F28]">
                        {item.name}
                      </p>
                      <p className="text-[11px] text-[#6B7684]">
                        {item.symbol} · {item.market}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold ${
                        item.market_country === 'KR'
                          ? 'bg-[#F2F4F6] text-[#4E5968]'
                          : 'bg-[#E8F3FF] text-[#1B64DA]'
                      }`}
                    >
                      {item.market_country}
                    </span>
                  </button>
                ))}
              </div>
            )}

            <div>
              <p className="mb-1.5 text-[11px] font-semibold text-[#8B95A1]">자주 찾는 종목</p>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_STOCKS.map((s) => (
                  <button
                    key={s.symbol}
                    type="button"
                    onClick={() =>
                      onSelectStock(s.symbol, { name: s.name, country: s.country })
                    }
                    className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                      selectedSymbol === s.symbol
                        ? 'border-[#3182F6] bg-[#E8F3FF] text-[#1B64DA]'
                        : 'border-[#E5E8EB] bg-[#F9FAFB] text-[#4E5968] hover:border-[#B0B8C1]'
                    }`}
                  >
                    {s.name}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs text-[#6B7684]">
                클릭하면 평단가·수량과 과거 차트가 자동 입력됩니다
              </p>
              <button
                type="button"
                onClick={onRefreshHoldings}
                disabled={holdingsLoading || !connected}
                className="inline-flex items-center gap-1 rounded-lg border border-[#E5E8EB] px-2 py-1 text-[11px] font-semibold text-[#4E5968] hover:bg-[#F9FAFB] disabled:opacity-40"
              >
                <RefreshCw className={`h-3 w-3 ${holdingsLoading ? 'animate-spin' : ''}`} />
                새로고침
              </button>
            </div>

            {!connected ? (
              <div className="rounded-xl bg-[#F9FAFB] p-4 text-center text-xs text-[#6B7684]">
                토스증권 API 연결 후 실제 보유 종목을 불러올 수 있습니다.
              </div>
            ) : holdingsError ? (
              <div className="rounded-xl bg-[#FFF5F6] p-3 text-xs text-[#D92D20]">
                {holdingsError}
              </div>
            ) : holdingsLoading ? (
              <div className="py-8 text-center text-xs text-[#8B95A1]">
                토스증권 계좌 잔고 조회 중...
              </div>
            ) : holdings.length === 0 ? (
              <div className="rounded-xl bg-[#F9FAFB] p-4 text-center text-xs text-[#6B7684]">
                조회된 보유 종목이 없습니다.
              </div>
            ) : (
              <div className="max-h-72 divide-y divide-[#F2F4F6] overflow-y-auto rounded-xl border border-[#E5E8EB]">
                {holdings.map((h) => (
                  <button
                    key={h.symbol}
                    type="button"
                    onClick={() => onSelectHolding(h)}
                    className={`flex w-full items-center justify-between px-3 py-2.5 text-left transition hover:bg-[#F9FAFB] ${
                      selectedSymbol === h.symbol ? 'bg-[#E8F3FF]/60' : ''
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <p className="truncate text-sm font-semibold text-[#191F28]">{h.name}</p>
                      <p className="text-[11px] text-[#6B7684] tabular-nums">
                        {formatQty(h.quantity)}주 · 평단 {formatPrice(h.average_purchase_price, h.currency)}
                      </p>
                    </div>
                    <div className="shrink-0 text-right tabular-nums">
                      <p className={`text-xs font-bold ${pnlTextColor(h.profit_loss_rate)}`}>
                        {formatPct(h.profit_loss_rate)}
                      </p>
                      <p className="text-[11px] text-[#6B7684]">
                        {formatPrice(h.last_price, h.currency)}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* 2. Initial Position Input */}
      <section className="rounded-2xl border border-[#E5E8EB] bg-white p-4 shadow-2xs">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#191F28]">내 보유 포지션 (초기 상태)</h2>
          {currentHoldReturn !== null && (
            <span
              className={`rounded-md px-2 py-0.5 text-xs font-bold tabular-nums ${
                currentHoldReturn >= 0
                  ? 'bg-[#FFECEE] text-[#F04452]'
                  : 'bg-[#E8F3FF] text-[#1B64DA]'
              }`}
            >
              현재 {formatPct(currentHoldReturn)}
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11px] font-semibold text-[#4E5968]">
              보유 수량 (주)
            </label>
            <input
              type="number"
              min="0"
              step={selectedCountry === 'US' ? '0.0001' : '1'}
              value={initialPosition.quantity || ''}
              onChange={(e) =>
                onChangeInitialPosition({
                  ...initialPosition,
                  quantity: Math.max(0, Number(e.target.value) || 0),
                })
              }
              className="mt-1 w-full rounded-xl border border-[#D1D6DB] px-3 py-2 text-sm font-semibold text-[#191F28] tabular-nums outline-none focus:border-[#3182F6]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[#4E5968]">
              평균 매수단가 ({selectedCurrency === 'KRW' ? '원' : 'USD'})
            </label>
            <input
              type="number"
              min="0"
              step={selectedCountry === 'US' ? '0.01' : '100'}
              value={initialPosition.avg_price || ''}
              onChange={(e) =>
                onChangeInitialPosition({
                  ...initialPosition,
                  avg_price: Math.max(0, Number(e.target.value) || 0),
                })
              }
              className="mt-1 w-full rounded-xl border border-[#D1D6DB] px-3 py-2 text-sm font-semibold text-[#191F28] tabular-nums outline-none focus:border-[#3182F6]"
            />
          </div>
        </div>

        {selectedCountry === 'US' && (
          <div className="mt-2.5">
            <label className="block text-[11px] font-semibold text-[#4E5968]">
              매수 당시 평균 환율 (원/USD)
            </label>
            <input
              type="number"
              min="500"
              step="1"
              value={initialPosition.purchase_fx_rate ?? feeTax.current_fx_rate}
              onChange={(e) =>
                onChangeInitialPosition({
                  ...initialPosition,
                  purchase_fx_rate: Math.max(1, Number(e.target.value) || feeTax.current_fx_rate),
                })
              }
              className="mt-1 w-full rounded-xl border border-[#D1D6DB] px-3 py-2 text-sm font-semibold text-[#191F28] tabular-nums outline-none focus:border-[#3182F6]"
            />
          </div>
        )}

        <div className="mt-3 flex items-center justify-between rounded-xl bg-[#F9FAFB] px-3 py-2 text-xs">
          <span className="text-[#6B7684]">초기 투자 원금</span>
          <span className="font-bold text-[#191F28] tabular-nums">
            {formatMoney(initialInvested, selectedCurrency)}
          </span>
        </div>

        {latestPrice && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() =>
                onChangeInitialPosition({
                  ...initialPosition,
                  avg_price: Number((latestPrice / 0.6).toFixed(selectedCurrency === 'KRW' ? 0 : 2)),
                })
              }
              className="rounded-lg bg-[#F2F4F6] px-2 py-1 text-[11px] font-medium text-[#4E5968] hover:bg-[#E5E8EB]"
            >
              -40% 평단 자동설정
            </button>
            <button
              type="button"
              onClick={() =>
                onChangeInitialPosition({
                  ...initialPosition,
                  avg_price: Number((latestPrice / 0.7).toFixed(selectedCurrency === 'KRW' ? 0 : 2)),
                })
              }
              className="rounded-lg bg-[#F2F4F6] px-2 py-1 text-[11px] font-medium text-[#4E5968] hover:bg-[#E5E8EB]"
            >
              -30% 평단
            </button>
            <button
              type="button"
              onClick={() =>
                onChangeInitialPosition({
                  ...initialPosition,
                  avg_price: Number((latestPrice / 0.5).toFixed(selectedCurrency === 'KRW' ? 0 : 2)),
                })
              }
              className="rounded-lg bg-[#F2F4F6] px-2 py-1 text-[11px] font-medium text-[#4E5968] hover:bg-[#E5E8EB]"
            >
              -50% 평단
            </button>
          </div>
        )}
      </section>

      {/* 3. Fees, Taxes & FX Settings */}
      <section className="rounded-2xl border border-[#E5E8EB] bg-white p-4 shadow-2xs">
        <button
          type="button"
          onClick={() => setFeeOpen((v) => !v)}
          className="flex w-full items-center justify-between text-left"
        >
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-[#3182F6]" />
            <h2 className="text-sm font-bold text-[#191F28]">수수료 · 세금 · 환율</h2>
          </div>
          {feeOpen ? (
            <ChevronUp className="h-4 w-4 text-[#6B7684]" />
          ) : (
            <ChevronDown className="h-4 w-4 text-[#6B7684]" />
          )}
        </button>

        {feeOpen && (
          <div className="mt-3 space-y-3 border-t border-[#F2F4F6] pt-3">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-[#4E5968]">
                  매수 수수료 (%)
                </label>
                <input
                  type="number"
                  min="0"
                  max="10"
                  step="0.001"
                  value={feeTax.buy_commission_pct}
                  onChange={(e) =>
                    onChangeFeeTax({
                      ...feeTax,
                      buy_commission_pct: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-[#D1D6DB] px-2.5 py-1.5 text-xs font-semibold tabular-nums outline-none focus:border-[#3182F6]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#4E5968]">
                  매도 수수료 (%)
                </label>
                <input
                  type="number"
                  min="0"
                  max="10"
                  step="0.001"
                  value={feeTax.sell_commission_pct}
                  onChange={(e) =>
                    onChangeFeeTax({
                      ...feeTax,
                      sell_commission_pct: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-[#D1D6DB] px-2.5 py-1.5 text-xs font-semibold tabular-nums outline-none focus:border-[#3182F6]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#4E5968]">
                {selectedCountry === 'KR'
                  ? '매도 증권거래세 (%)'
                  : '매도 제비용 / SEC Fee (%)'}
              </label>
              <input
                type="number"
                min="0"
                max="10"
                step="0.001"
                value={feeTax.sell_tax_pct}
                onChange={(e) =>
                  onChangeFeeTax({
                    ...feeTax,
                    sell_tax_pct: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className="mt-1 w-full rounded-xl border border-[#D1D6DB] px-2.5 py-1.5 text-xs font-semibold tabular-nums outline-none focus:border-[#3182F6]"
              />
            </div>

            {selectedCountry === 'US' && (
              <div className="space-y-2.5 rounded-xl bg-[#F9FAFB] p-3">
                <div>
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-semibold text-[#4E5968]">
                      현재 기준 환율 (원/USD)
                    </label>
                    {connected && (
                      <button
                        type="button"
                        disabled={syncingFx}
                        onClick={async () => {
                          setSyncingFx(true);
                          try {
                            await onSyncLiveFx();
                          } finally {
                            setSyncingFx(false);
                          }
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#3182F6] hover:underline"
                      >
                        <Coins className="h-3 w-3" />
                        {syncingFx ? '조회중...' : '토스 환율 동기화'}
                      </button>
                    )}
                  </div>
                  <input
                    type="number"
                    min="500"
                    step="0.5"
                    value={feeTax.current_fx_rate}
                    onChange={(e) =>
                      onChangeFeeTax({
                        ...feeTax,
                        current_fx_rate: Math.max(1, Number(e.target.value) || 1380),
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-[#D1D6DB] bg-white px-2.5 py-1.5 text-xs font-semibold tabular-nums"
                  />
                </div>

                <label className="flex cursor-pointer items-center justify-between text-xs font-medium text-[#333D4B]">
                  <span>해외주식 양도소득세 (22%) 반영</span>
                  <input
                    type="checkbox"
                    checked={feeTax.apply_us_capital_gains_tax}
                    onChange={(e) =>
                      onChangeFeeTax({
                        ...feeTax,
                        apply_us_capital_gains_tax: e.target.checked,
                      })
                    }
                    className="h-4 w-4 accent-[#3182F6]"
                  />
                </label>

                {feeTax.apply_us_capital_gains_tax && (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] text-[#6B7684]">세율 (%)</label>
                      <input
                        type="number"
                        value={feeTax.us_cgt_rate_pct}
                        onChange={(e) =>
                          onChangeFeeTax({
                            ...feeTax,
                            us_cgt_rate_pct: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="mt-0.5 w-full rounded-lg border border-[#D1D6DB] bg-white px-2 py-1 text-xs tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-[#6B7684]">연간 공제 (원)</label>
                      <input
                        type="number"
                        step="100000"
                        value={feeTax.us_cgt_deduction_krw}
                        onChange={(e) =>
                          onChangeFeeTax({
                            ...feeTax,
                            us_cgt_deduction_krw: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="mt-0.5 w-full rounded-lg border border-[#D1D6DB] bg-white px-2 py-1 text-xs tabular-nums"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {connected && (
              <button
                type="button"
                disabled={syncingComm}
                onClick={async () => {
                  setSyncingComm(true);
                  try {
                    await onSyncCommissions();
                  } finally {
                    setSyncingComm(false);
                  }
                }}
                className="w-full rounded-xl border border-[#E5E8EB] bg-[#F9FAFB] py-2 text-xs font-semibold text-[#4E5968] transition hover:bg-[#F2F4F6]"
              >
                {syncingComm ? '토스 수수료 조회 중...' : '내 토스증권 실제 수수료율 불러오기'}
              </button>
            )}
          </div>
        )}
      </section>
    </aside>
  );
}
