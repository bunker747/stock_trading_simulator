import { useEffect, useRef, useState } from 'react';
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineStyle,
  createChart,
  createSeriesMarkers,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type SeriesMarker,
  type Time,
} from 'lightweight-charts';
import { MousePointerClick } from 'lucide-react';
import {
  formatPrice,
  formatQty,
  type CandlePoint,
  type Currency,
  type VirtualTrade,
} from '@toss-sim/shared';

interface InteractiveCandleChartProps {
  symbol: string;
  stockName?: string | null;
  currency: Currency;
  candles: CandlePoint[];
  trades: VirtualTrade[];
  initialAvgPrice: number;
  simulatedAvgPrice: number | null;
  days: number;
  adjusted: boolean;
  loading: boolean;
  onChangeDays: (days: number) => void;
  onToggleAdjusted: (adj: boolean) => void;
  onClickCandle: (candle: CandlePoint) => void;
}

const PERIOD_OPTIONS = [
  { label: '3개월', days: 90 },
  { label: '6개월', days: 180 },
  { label: '1년', days: 365 },
  { label: '2년', days: 730 },
  { label: '3년', days: 1095 },
  { label: '5년', days: 1825 },
];

export function InteractiveCandleChart({
  symbol,
  stockName,
  currency,
  candles,
  trades,
  initialAvgPrice,
  simulatedAvgPrice,
  days,
  adjusted,
  loading,
  onChangeDays,
  onToggleAdjusted,
  onClickCandle,
}: InteractiveCandleChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null);
  const markersPluginRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null);
  const priceLinesRef = useRef<IPriceLine[]>([]);
  const candleMapRef = useRef<Map<string, CandlePoint>>(new Map());
  const onClickRef = useRef(onClickCandle);
  onClickRef.current = onClickCandle;

  const [hovered, setHovered] = useState<CandlePoint | null>(null);

  // Create chart instance once
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const chart = createChart(el, {
      layout: {
        background: { type: ColorType.Solid, color: '#FFFFFF' },
        textColor: '#4E5968',
        fontFamily: 'Pretendard Variable, Pretendard, system-ui, sans-serif',
      },
      grid: {
        vertLines: { color: '#F2F4F6' },
        horzLines: { color: '#F2F4F6' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: '#8B95A1', style: LineStyle.Dashed },
        horzLine: { color: '#8B95A1', style: LineStyle.Dashed },
      },
      rightPriceScale: {
        borderColor: '#E5E8EB',
      },
      timeScale: {
        borderColor: '#E5E8EB',
        timeVisible: false,
      },
      height: 410,
      width: el.clientWidth,
    });

    // Korean stock color convention: Up = Red (#F04452), Down = Blue (#3182F6)
    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: '#F04452',
      downColor: '#3182F6',
      borderVisible: false,
      wickUpColor: '#F04452',
      wickDownColor: '#3182F6',
      priceFormat:
        currency === 'KRW'
          ? { type: 'price', precision: 0, minMove: 1 }
          : { type: 'price', precision: 2, minMove: 0.01 },
    });

    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: 'volume' },
      priceScaleId: '',
    });
    volumeSeries.priceScale().applyOptions({
      scaleMargins: { top: 0.82, bottom: 0 },
    });

    const markersPlugin = createSeriesMarkers(candleSeries, []);

    chart.subscribeCrosshairMove((param) => {
      if (!param.time) {
        setHovered(null);
        return;
      }
      const key = String(param.time);
      const pt = candleMapRef.current.get(key) ?? null;
      setHovered(pt);
    });

    chart.subscribeClick((param) => {
      if (!param.time) return;
      const key = String(param.time);
      const pt = candleMapRef.current.get(key);
      if (pt) {
        onClickRef.current(pt);
      }
    });

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        chart.applyOptions({ width: Math.floor(entry.contentRect.width) });
      }
    });
    resizeObserver.observe(el);

    chartRef.current = chart;
    candleSeriesRef.current = candleSeries;
    volumeSeriesRef.current = volumeSeries;
    markersPluginRef.current = markersPlugin;

    return () => {
      resizeObserver.disconnect();
      chart.remove();
      chartRef.current = null;
      candleSeriesRef.current = null;
      volumeSeriesRef.current = null;
      markersPluginRef.current = null;
      priceLinesRef.current = [];
    };
  }, [currency]);

  // Update candle & volume data
  useEffect(() => {
    const candleSeries = candleSeriesRef.current;
    const volumeSeries = volumeSeriesRef.current;
    if (!candleSeries || !volumeSeries) return;

    const map = new Map<string, CandlePoint>();
    for (const c of candles) {
      map.set(c.time, c);
    }
    candleMapRef.current = map;

    candleSeries.setData(
      candles.map((c) => ({
        time: c.time as Time,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      })),
    );

    volumeSeries.setData(
      candles.map((c) => ({
        time: c.time as Time,
        value: c.volume,
        color: c.close >= c.open ? 'rgba(240, 68, 82, 0.22)' : 'rgba(49, 130, 246, 0.22)',
      })),
    );

    chartRef.current?.timeScale().fitContent();
  }, [candles]);

  // Update trade markers on chart
  useEffect(() => {
    const plugin = markersPluginRef.current;
    if (!plugin) return;

    const sorted = [...trades].sort((a, b) => a.date.localeCompare(b.date));
    const markers: SeriesMarker<Time>[] = sorted
      .filter((t) => candleMapRef.current.has(t.date))
      .map((t) => ({
        time: t.date as Time,
        position: t.side === 'BUY' ? 'belowBar' : 'aboveBar',
        color: t.side === 'BUY' ? '#F04452' : '#3182F6',
        shape: t.side === 'BUY' ? 'arrowUp' : 'arrowDown',
        text: `${t.side === 'BUY' ? '매수' : '매도'} ${formatQty(t.quantity)}주`,
      }));

    plugin.setMarkers(markers);
  }, [trades, candles]);

  // Update average purchase price reference lines
  useEffect(() => {
    const series = candleSeriesRef.current;
    if (!series) return;

    for (const line of priceLinesRef.current) {
      series.removePriceLine(line);
    }
    priceLinesRef.current = [];

    if (initialAvgPrice > 0) {
      priceLinesRef.current.push(
        series.createPriceLine({
          price: initialAvgPrice,
          color: '#6B7684',
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: '초기 평단가',
        }),
      );
    }

    if (
      simulatedAvgPrice &&
      simulatedAvgPrice > 0 &&
      Math.abs(simulatedAvgPrice - initialAvgPrice) > 0.001
    ) {
      priceLinesRef.current.push(
        series.createPriceLine({
          price: simulatedAvgPrice,
          color: '#F04452',
          lineWidth: 2,
          lineStyle: LineStyle.Dotted,
          axisLabelVisible: true,
          title: '시뮬 후 평단가',
        }),
      );
    }
  }, [initialAvgPrice, simulatedAvgPrice, candles]);

  const activePoint = hovered ?? (candles.length > 0 ? candles[candles.length - 1] : null);

  return (
    <section className="rounded-2xl border border-[#E5E8EB] bg-white p-4 shadow-2xs sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-[#191F28] sm:text-lg">
              {stockName || symbol}
            </h2>
            <span className="text-xs font-semibold text-[#8B95A1]">{symbol}</span>
          </div>
          <div className="mt-1 inline-flex items-center gap-1.5 rounded-lg bg-[#E8F3FF] px-2.5 py-1 text-xs font-semibold text-[#1B64DA]">
            <MousePointerClick className="h-3.5 w-3.5" />
            차트에서 원하는 날짜(봉)를 클릭해 가상 매도·매수 시점을 추가하세요
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl bg-[#F2F4F6] p-0.5 text-xs font-semibold">
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.days}
                type="button"
                onClick={() => onChangeDays(opt.days)}
                className={`rounded-lg px-2.5 py-1.5 transition ${
                  days === opt.days
                    ? 'bg-white text-[#191F28] shadow-xs'
                    : 'text-[#6B7684] hover:text-[#191F28]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E5E8EB] px-2.5 py-1.5 text-xs font-medium text-[#4E5968]">
            <input
              type="checkbox"
              checked={adjusted}
              onChange={(e) => onToggleAdjusted(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#3182F6]"
            />
            수정주가
          </label>
        </div>
      </div>

      {/* Live OHLCV Bar */}
      {activePoint && (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl bg-[#F9FAFB] px-3.5 py-2 text-xs tabular-nums">
          <span className="font-bold text-[#191F28]">{activePoint.time}</span>
          <span className="text-[#6B7684]">
            시가 <strong className="text-[#191F28]">{formatPrice(activePoint.open, currency)}</strong>
          </span>
          <span className="text-[#6B7684]">
            고가 <strong className="text-[#F04452]">{formatPrice(activePoint.high, currency)}</strong>
          </span>
          <span className="text-[#6B7684]">
            저가 <strong className="text-[#3182F6]">{formatPrice(activePoint.low, currency)}</strong>
          </span>
          <span className="text-[#6B7684]">
            종가 <strong className="text-[#191F28]">{formatPrice(activePoint.close, currency)}</strong>
          </span>
          <span className="text-[#6B7684]">
            거래량{' '}
            <strong className="text-[#4E5968]">
              {Math.round(activePoint.volume).toLocaleString('ko-KR')}
            </strong>
          </span>
        </div>
      )}

      <div className="relative mt-3 overflow-hidden rounded-xl border border-[#F2F4F6]">
        {loading && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/80 backdrop-blur-xs">
            <div className="rounded-xl border border-[#E5E8EB] bg-white px-4 py-2.5 text-sm font-semibold text-[#333D4B] shadow-sm">
              토스증권 과거 일봉 차트 불러오는 중...
            </div>
          </div>
        )}
        <div ref={containerRef} className="w-full cursor-crosshair" />
      </div>
    </section>
  );
}
