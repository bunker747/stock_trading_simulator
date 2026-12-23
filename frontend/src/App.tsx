import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, KeyRound, LineChart } from 'lucide-react';
import {
  defaultFeeTaxForCountry,
  runWhatIfSimulation,
  type AuthStatus,
  type CandlePoint,
  type CandlesResponse,
  type Currency,
  type FeeTaxConfig,
  type HoldingItem,
  type InitialPosition,
  type MarketCountry,
  type SimulationResponse,
  type VirtualTrade,
} from '@toss-sim/shared';
import { api, setAppAccessKey } from './services/apiClient';
import { ApiSettingsModal } from './components/ApiSettingsModal';
import { AppLockScreen } from './components/AppLockScreen';
import { EquityCurveChart } from './components/EquityCurveChart';
import { InteractiveCandleChart } from './components/InteractiveCandleChart';
import { SimulationSummaryCards } from './components/SimulationSummaryCards';
import { StockSidebar } from './components/StockSidebar';
import { TopBar } from './components/TopBar';
import { TradeActionModal } from './components/TradeActionModal';
import { TradeLedgerTable } from './components/TradeLedgerTable';

export default function App() {
  const [accessState, setAccessState] = useState<'checking' | 'locked' | 'unlocked'>('checking');
  const [accessProtected, setAccessProtected] = useState<boolean>(false);
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [apiModalOpen, setApiModalOpen] = useState(false);

  // Selected stock & candles
  const [selectedSymbol, setSelectedSymbol] = useState<string>('');
  const [candlesData, setCandlesData] = useState<CandlesResponse | null>(null);
  const [days, setDays] = useState<number>(365);
  const [adjusted, setAdjusted] = useState<boolean>(true);
  const [chartLoading, setChartLoading] = useState<boolean>(false);
  const [chartError, setChartError] = useState<string | null>(null);

  // Holdings from Toss account
  const [holdings, setHoldings] = useState<HoldingItem[]>([]);
  const [holdingsLoading, setHoldingsLoading] = useState<boolean>(false);
  const [holdingsError, setHoldingsError] = useState<string | null>(null);

  // Position, Fee/Tax/FX, Virtual Trades
  const [initialPosition, setInitialPosition] = useState<InitialPosition>({
    quantity: 100,
    avg_price: 0,
    purchase_fx_rate: 1380,
  });
  const [feeTax, setFeeTax] = useState<FeeTaxConfig>(() => defaultFeeTaxForCountry('KR', 1380));
  const [trades, setTrades] = useState<VirtualTrade[]>([]);
  const [displayInKrw, setDisplayInKrw] = useState<boolean>(false);

  // Trade modal state
  const [clickedCandle, setClickedCandle] = useState<CandlePoint | null>(null);
  const [editingTrade, setEditingTrade] = useState<VirtualTrade | null>(null);
  const [tradeModalOpen, setTradeModalOpen] = useState<boolean>(false);

  // Server-verified simulation response (also computed instantly via @toss-sim/shared for zero-lag UI)
  const [simResult, setSimResult] = useState<SimulationResponse | null>(null);

  const selectedCountry: MarketCountry = candlesData?.market_country ?? 'KR';
  const selectedCurrency: Currency = candlesData?.currency ?? 'KRW';

  const refreshAuthStatus = useCallback(async () => {
    try {
      const status = await api.getAuthStatus();
      setAuthStatus(status);
      return status;
    } catch {
      setAuthStatus({
        connected: false,
        configured: false,
        message: '백엔드 서버(localhost:8000)에 연결할 수 없습니다.',
      });
      return null;
    }
  }, []);

  const checkServerAccessAndAuth = useCallback(async () => {
    try {
      const check = await api.checkAccess();
      setAccessProtected(check.required);
      if (check.required && !check.valid) {
        setAccessState('locked');
        return;
      }
      setAccessState('unlocked');
      await refreshAuthStatus();
    } catch {
      setAccessState('unlocked');
      await refreshAuthStatus();
    }
  }, [refreshAuthStatus]);

  useEffect(() => {
    checkServerAccessAndAuth();
  }, [checkServerAccessAndAuth]);

  const loadHoldings = useCallback(async () => {
    setHoldingsLoading(true);
    setHoldingsError(null);
    try {
      const list = await api.getHoldings();
      setHoldings(list);
    } catch (err) {
      setHoldingsError(err instanceof Error ? err.message : '보유 종목 조회 실패');
    } finally {
      setHoldingsLoading(false);
    }
  }, []);

  const syncLiveFx = useCallback(async () => {
    const info = await api.getExchangeRate();
    setFeeTax((prev) => ({ ...prev, current_fx_rate: info.mid_rate || info.rate }));
    setInitialPosition((prev) => ({
      ...prev,
      purchase_fx_rate: prev.purchase_fx_rate ?? (info.mid_rate || info.rate),
    }));
  }, []);

  const syncCommissions = useCallback(async () => {
    const items = await api.getCommissions();
    const matched = items.find((c) => c.market_country === selectedCountry);
    if (matched) {
      const pct = Number((matched.commission_rate * 100).toFixed(4));
      setFeeTax((prev) => ({
        ...prev,
        buy_commission_pct: pct,
        sell_commission_pct: pct,
      }));
    }
  }, [selectedCountry]);

  const fetchCandles = useCallback(
    async (
      symbol: string,
      targetDays: number,
      targetAdjusted: boolean,
      presetPosition?: InitialPosition,
      resetTrades = false,
    ) => {
      setChartLoading(true);
      setChartError(null);
      try {
        const res = await api.getCandles(symbol, targetDays, targetAdjusted);
        setCandlesData(res);
        setSelectedSymbol(res.symbol);

        if (resetTrades) {
          setTrades([]);
          setFeeTax((prev) => defaultFeeTaxForCountry(res.market_country, prev.current_fx_rate));
        }

        if (presetPosition) {
          setInitialPosition(presetPosition);
        } else if (resetTrades && res.latest_price) {
          // Pre-populate a realistic -40% loss average price so user immediately sees their scenario
          const defaultAvg = Number(
            (res.latest_price / 0.6).toFixed(res.currency === 'KRW' ? 0 : 2),
          );
          setInitialPosition((prev) => ({
            quantity: prev.quantity > 0 ? prev.quantity : 100,
            avg_price: defaultAvg,
            purchase_fx_rate: prev.purchase_fx_rate ?? feeTax.current_fx_rate,
          }));
        }

        // If US stock, try syncing live Toss USD/KRW exchange rate automatically
        if (res.market_country === 'US') {
          api
            .getExchangeRate()
            .then((fx) => {
              const rate = fx.mid_rate || fx.rate;
              setFeeTax((prev) => ({ ...prev, current_fx_rate: rate }));
            })
            .catch(() => {});
        }
      } catch (err) {
        setChartError(err instanceof Error ? err.message : '차트 데이터를 불러오지 못했습니다.');
      } finally {
        setChartLoading(false);
      }
    },
    [feeTax.current_fx_rate],
  );

  const handleSelectStock = (symbol: string) => {
    if (!authStatus?.connected) {
      setApiModalOpen(true);
      return;
    }
    fetchCandles(symbol, days, adjusted, undefined, true);
  };

  const handleSelectHolding = (h: HoldingItem) => {
    fetchCandles(
      h.symbol,
      days,
      adjusted,
      {
        quantity: h.quantity,
        avg_price: h.average_purchase_price,
        purchase_fx_rate: feeTax.current_fx_rate,
      },
      true,
    );
  };

  const handleChangeDays = (nextDays: number) => {
    setDays(nextDays);
    if (selectedSymbol && authStatus?.connected) {
      fetchCandles(selectedSymbol, nextDays, adjusted, undefined, false);
    }
  };

  const handleToggleAdjusted = (nextAdj: boolean) => {
    setAdjusted(nextAdj);
    if (selectedSymbol && authStatus?.connected) {
      fetchCandles(selectedSymbol, days, nextAdj, undefined, false);
    }
  };

  // Run deterministic simulation immediately using @toss-sim/shared and sync with backend /api/simulate
  useEffect(() => {
    if (!candlesData || candlesData.candles.length === 0) {
      setSimResult(null);
      return;
    }

    const reqPayload = {
      symbol: candlesData.symbol,
      market_country: candlesData.market_country,
      currency: candlesData.currency,
      initial_position: initialPosition,
      trades,
      candles: candlesData.candles.map((c) => ({ time: c.time, close: c.close })),
      fee_tax: feeTax,
    };

    // Instant optimistic calculation from shared pure TS engine
    try {
      setSimResult(runWhatIfSimulation(reqPayload));
    } catch {
      // Ignore transient invalid state
    }

    let cancelled = false;
    api
      .simulate(reqPayload)
      .then((serverRes) => {
        if (!cancelled) setSimResult(serverRes);
      })
      .catch(() => {
        // Keep shared local calculation if backend temporarily unreachable
      });

    return () => {
      cancelled = true;
    };
  }, [candlesData, initialPosition, trades, feeTax]);

  // Compute available shares & cash right before the clicked/editing date for smart TradeActionModal presets
  const stateOnModalDate = useMemo(() => {
    const targetDate = editingTrade?.date ?? clickedCandle?.time;
    if (!targetDate || !candlesData || candlesData.candles.length === 0) {
      return { shares: initialPosition.quantity, cash: 0 };
    }
    const priorTrades = trades.filter((t) => {
      if (editingTrade && t.id === editingTrade.id) return false;
      return t.date <= targetDate;
    });
    try {
      const partial = runWhatIfSimulation({
        symbol: candlesData.symbol,
        market_country: candlesData.market_country,
        currency: candlesData.currency,
        initial_position: initialPosition,
        trades: priorTrades,
        candles: [{ time: targetDate, close: clickedCandle?.close ?? editingTrade?.price ?? 1 }],
        fee_tax: feeTax,
      });
      return {
        shares: partial.simulated.ending_shares,
        cash: partial.simulated.cash_balance,
      };
    } catch {
      return { shares: initialPosition.quantity, cash: 0 };
    }
  }, [clickedCandle, editingTrade, candlesData, initialPosition, trades, feeTax]);

  const handleSaveTrade = (trade: VirtualTrade) => {
    setTrades((prev) => {
      const exists = prev.some((t) => t.id === trade.id);
      if (exists) {
        return prev.map((t) => (t.id === trade.id ? trade : t));
      }
      return [...prev, trade];
    });
  };

  const handleDeleteTrade = (id: string) => {
    setTrades((prev) => prev.filter((t) => t.id !== id));
  };

  if (accessState === 'checking') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F2F4F6] text-sm font-semibold text-[#6B7684]">
        서버 연결 확인 중...
      </div>
    );
  }

  if (accessState === 'locked') {
    return (
      <AppLockScreen
        onUnlocked={() => {
          setAccessProtected(true);
          setAccessState('unlocked');
          refreshAuthStatus();
        }}
      />
    );
  }

  const connected = authStatus?.connected ?? false;

  return (
    <div className="min-h-screen bg-[#F2F4F6] pb-12">
      <TopBar
        authStatus={authStatus}
        accessProtected={accessProtected}
        activeSymbol={candlesData?.symbol}
        activeName={candlesData?.name}
        activeMarket={candlesData?.market}
        activeCurrency={candlesData?.currency}
        displayInKrw={displayInKrw}
        onToggleDisplayKrw={setDisplayInKrw}
        onOpenApiSettings={() => setApiModalOpen(true)}
        onRefreshAuth={refreshAuthStatus}
        onLockApp={() => {
          setAppAccessKey('');
          setAccessState('locked');
        }}
      />

      <main className="mx-auto flex max-w-[1600px] flex-col gap-5 px-4 pt-5 sm:px-6 lg:flex-row lg:items-start">
        <StockSidebar
          connected={connected}
          selectedSymbol={selectedSymbol}
          selectedCountry={selectedCountry}
          selectedCurrency={selectedCurrency}
          latestPrice={candlesData?.latest_price ?? null}
          initialPosition={initialPosition}
          feeTax={feeTax}
          holdings={holdings}
          holdingsLoading={holdingsLoading}
          holdingsError={holdingsError}
          onSelectStock={(sym) => handleSelectStock(sym)}
          onSelectHolding={handleSelectHolding}
          onRefreshHoldings={loadHoldings}
          onChangeInitialPosition={setInitialPosition}
          onChangeFeeTax={setFeeTax}
          onSyncLiveFx={syncLiveFx}
          onSyncCommissions={syncCommissions}
          onOpenApiSettings={() => setApiModalOpen(true)}
        />

        <div className="flex min-w-0 flex-1 flex-col gap-4">
          {/* Onboarding state when Toss Open API is not yet connected */}
          {!connected && (
            <section className="rounded-2xl border border-[#D1E3FF] bg-white p-6 shadow-2xs sm:p-8">
              <div className="mx-auto max-w-xl text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E8F3FF] text-[#3182F6]">
                  <KeyRound className="h-6 w-6" />
                </div>
                <h2 className="mt-4 text-xl font-bold text-[#191F28]">
                  토스증권 공식 Open API를 연결해 주세요
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#4E5968]">
                  발급받은 <strong>Client ID / Client Secret</strong>을 연결하면 토스증권의 실제
                  국내·미국 과거 일봉 차트, 실시간 환율, 내 실제 보유종목(평단가·수량)과 수수료를
                  자동으로 불러와 가상 매도·매수 수익률 변화를 시뮬레이션할 수 있습니다.
                </p>

                {authStatus?.message && authStatus.configured && (
                  <div className="mt-4 inline-flex items-center gap-2 rounded-xl border border-[#FFD1D6] bg-[#FFF5F6] px-4 py-2.5 text-left text-xs text-[#D92D20]">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{authStatus.message}</span>
                  </div>
                )}

                <div className="mt-6 flex flex-wrap justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => setApiModalOpen(true)}
                    className="rounded-xl bg-[#3182F6] px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#1B64DA]"
                  >
                    토스증권 Open API 키 입력하기
                  </button>
                </div>

                <div className="mt-6 grid grid-cols-1 gap-3 text-left text-xs sm:grid-cols-3">
                  <div className="rounded-xl bg-[#F9FAFB] p-3.5">
                    <p className="font-bold text-[#191F28]">1. 내 보유종목 불러오기</p>
                    <p className="mt-1 text-[#6B7684]">
                      현재 -40% 손실 중인 국내·미국 종목의 실제 평단가와 수량을 원클릭 로드
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#F9FAFB] p-3.5">
                    <p className="font-bold text-[#191F28]">2. 차트 클릭으로 가상 매매</p>
                    <p className="mt-1 text-[#6B7684]">
                      과거 고점 매도·저점 재매수·물타기 시점을 캔들 위에서 직접 클릭
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#F9FAFB] p-3.5">
                    <p className="font-bold text-[#191F28]">3. 수수료·세금·환율 반영</p>
                    <p className="mt-1 text-[#6B7684]">
                      한국 거래세·미국 양도세(22%)·환율까지 반영한 정확한 수익률 비교
                    </p>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Connected but no stock selected yet */}
          {connected && !candlesData && !chartLoading && (
            <section className="rounded-2xl border border-[#E5E8EB] bg-white p-8 text-center shadow-2xs">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F2F4F6] text-[#3182F6]">
                <LineChart className="h-6 w-6" />
              </div>
              <h2 className="mt-3 text-lg font-bold text-[#191F28]">
                시뮬레이션할 종목을 선택해 주세요
              </h2>
              <p className="mt-1 text-sm text-[#6B7684]">
                좌측에서 <strong>종목 검색</strong> 또는{' '}
                <strong>내 토스 보유종목</strong> 탭을 눌러 과거 차트를 불러오세요.
              </p>
            </section>
          )}

          {chartError && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-[#FFD1D6] bg-[#FFF5F6] p-4 text-sm text-[#D92D20]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{chartError}</span>
            </div>
          )}

          {candlesData && (
            <>
              <SimulationSummaryCards result={simResult} displayInKrw={displayInKrw} />

              <InteractiveCandleChart
                symbol={candlesData.symbol}
                stockName={candlesData.name}
                currency={candlesData.currency}
                candles={candlesData.candles}
                trades={trades}
                initialAvgPrice={initialPosition.avg_price}
                simulatedAvgPrice={
                  simResult && simResult.simulated.ending_shares > 0
                    ? simResult.simulated.ending_avg_cost
                    : null
                }
                days={days}
                adjusted={adjusted}
                loading={chartLoading}
                onChangeDays={handleChangeDays}
                onToggleAdjusted={handleToggleAdjusted}
                onClickCandle={(candle) => {
                  setEditingTrade(null);
                  setClickedCandle(candle);
                  setTradeModalOpen(true);
                }}
              />

              <EquityCurveChart points={simResult?.equity_curve ?? []} />

              <TradeLedgerTable
                currency={candlesData.currency}
                trades={trades}
                executedTrades={simResult?.executed_trades ?? []}
                warnings={simResult?.warnings ?? []}
                onEditTrade={(tr) => {
                  const found = candlesData.candles.find((c) => c.time === tr.date) ?? null;
                  setClickedCandle(found);
                  setEditingTrade(tr);
                  setTradeModalOpen(true);
                }}
                onDeleteTrade={handleDeleteTrade}
                onClearAll={() => setTrades([])}
              />
            </>
          )}
        </div>
      </main>

      <ApiSettingsModal
        open={apiModalOpen}
        authStatus={authStatus}
        onClose={() => setApiModalOpen(false)}
        onConnected={(status) => {
          setAuthStatus(status);
          loadHoldings();
        }}
        onDisconnected={(status) => {
          setAuthStatus(status);
          setHoldings([]);
        }}
      />

      <TradeActionModal
        open={tradeModalOpen}
        candle={clickedCandle}
        editingTrade={editingTrade}
        currency={selectedCurrency}
        country={selectedCountry}
        availableSharesOnDate={stateOnModalDate.shares}
        availableCashOnDate={stateOnModalDate.cash}
        currentFxRate={feeTax.current_fx_rate}
        onClose={() => {
          setTradeModalOpen(false);
          setEditingTrade(null);
          setClickedCandle(null);
        }}
        onSave={handleSaveTrade}
      />
    </div>
  );
}
