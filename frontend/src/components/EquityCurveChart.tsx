import { useEffect, useRef } from 'react';
import {
  ColorType,
  LineSeries,
  LineStyle,
  createChart,
  type IChartApi,
  type ISeriesApi,
  type Time,
} from 'lightweight-charts';
import type { EquityCurvePoint } from '@toss-sim/shared';

interface EquityCurveChartProps {
  points: EquityCurvePoint[];
}

export function EquityCurveChart({ points }: EquityCurveChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const holdSeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const simSeriesRef = useRef<ISeriesApi<'Line'> | null>(null);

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
      rightPriceScale: {
        borderColor: '#E5E8EB',
      },
      timeScale: {
        borderColor: '#E5E8EB',
        timeVisible: false,
      },
      height: 230,
      width: el.clientWidth,
    });

    const holdSeries = chart.addSeries(LineSeries, {
      color: '#8B95A1',
      lineWidth: 2,
      lineStyle: LineStyle.Dashed,
      priceFormat: { type: 'custom', formatter: (v: number) => `${v.toFixed(1)}%` },
      title: '그냥 보유',
    });

    const simSeries = chart.addSeries(LineSeries, {
      color: '#F04452',
      lineWidth: 2,
      priceFormat: { type: 'custom', formatter: (v: number) => `${v.toFixed(1)}%` },
      title: '가상 매매',
    });

    simSeries.createPriceLine({
      price: 0,
      color: '#B0B8C1',
      lineWidth: 1,
      lineStyle: LineStyle.Solid,
      axisLabelVisible: true,
      title: '원금 (0%)',
    });

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        chart.applyOptions({ width: Math.floor(entry.contentRect.width) });
      }
    });
    ro.observe(el);

    chartRef.current = chart;
    holdSeriesRef.current = holdSeries;
    simSeriesRef.current = simSeries;

    return () => {
      ro.disconnect();
      chart.remove();
      chartRef.current = null;
      holdSeriesRef.current = null;
      simSeriesRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!holdSeriesRef.current || !simSeriesRef.current) return;
    holdSeriesRef.current.setData(
      points.map((p) => ({ time: p.time as Time, value: p.hold_return_pct })),
    );
    simSeriesRef.current.setData(
      points.map((p) => ({ time: p.time as Time, value: p.sim_return_pct })),
    );
    chartRef.current?.timeScale().fitContent();
  }, [points]);

  if (points.length === 0) return null;

  return (
    <section className="rounded-2xl border border-[#E5E8EB] bg-white p-4 shadow-2xs sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-[#191F28]">
            기간별 수익률 추이 비교 (%)
          </h3>
          <p className="text-xs text-[#6B7684]">
            가상 매도·매수 시점 이후 수익률 곡선이 어떻게 달라지는지 확인하세요
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs font-semibold">
          <span className="inline-flex items-center gap-1.5 text-[#6B7684]">
            <span className="inline-block h-0.5 w-4 border-t-2 border-dashed border-[#8B95A1]" />
            그냥 보유 (Hold)
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#F04452]">
            <span className="inline-block h-0.5 w-4 bg-[#F04452]" />
            가상 매매 (What-If)
          </span>
        </div>
      </div>

      <div ref={containerRef} className="w-full" />
    </section>
  );
}
