import { ArrowRight, Sparkles, TrendingDown, TrendingUp } from 'lucide-react';
import {
  formatDeltaPp,
  formatMoney,
  formatPct,
  formatPrice,
  formatQty,
  type Currency,
  type SimulationResponse,
} from '@toss-sim/shared';
import { pnlBgBadge, pnlTextColor } from '../utils/colors';

interface SimulationSummaryCardsProps {
  result: SimulationResponse | null;
  displayInKrw: boolean;
}

export function SimulationSummaryCards({
  result,
  displayInKrw,
}: SimulationSummaryCardsProps) {
  if (!result) return null;

  const isKrwView = result.currency === 'KRW' || displayInKrw;
  const viewCurrency: Currency = isKrwView ? 'KRW' : 'USD';

  const holdReturn = isKrwView ? result.hold.return_pct_krw : result.hold.return_pct;
  const simReturn = isKrwView ? result.simulated.return_pct_krw : result.simulated.return_pct;
  const deltaPp = isKrwView ? result.return_delta_krw_pp : result.return_delta_pp;

  const holdPnl = isKrwView ? result.hold.total_pnl_krw : result.hold.total_pnl;
  const simPnl = isKrwView ? result.simulated.total_pnl_krw : result.simulated.total_pnl;
  const pnlDelta = isKrwView ? result.pnl_delta_krw : result.pnl_delta;

  const holdNetVal = isKrwView ? result.hold.net_total_value_krw : result.hold.net_total_value;
  const simNetVal = isKrwView
    ? result.simulated.net_total_value_krw
    : result.simulated.net_total_value;

  const totalCostFees =
    result.simulated.total_commission +
    result.simulated.total_sell_tax +
    result.simulated.estimated_cgt_tax;

  return (
    <section className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
      {/* Card 1: Buy & Hold */}
      <div className="rounded-2xl border border-[#E5E8EB] bg-white p-5 shadow-2xs">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-[#6B7684]">그냥 보유 시 (Buy & Hold)</span>
          <span className="rounded-md bg-[#F2F4F6] px-2 py-0.5 text-[11px] font-semibold text-[#4E5968]">
            기준선
          </span>
        </div>

        <div className="mt-2.5 flex items-baseline gap-2 tabular-nums">
          <span className={`text-2xl font-extrabold tracking-tight ${pnlTextColor(holdReturn)}`}>
            {formatPct(holdReturn)}
          </span>
          <span className={`text-xs font-bold ${pnlTextColor(holdPnl)}`}>
            {formatMoney(holdPnl, viewCurrency, { signed: true })}
          </span>
        </div>

        <dl className="mt-3.5 space-y-1.5 border-t border-[#F2F4F6] pt-3 text-xs tabular-nums">
          <div className="flex justify-between">
            <dt className="text-[#6B7684]">최종 평가금액</dt>
            <dd className="font-semibold text-[#191F28]">{formatMoney(holdNetVal, viewCurrency)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-[#6B7684]">보유 수량 / 평단</dt>
            <dd className="font-semibold text-[#4E5968]">
              {formatQty(result.hold.ending_shares)}주 ·{' '}
              {formatPrice(result.hold.ending_avg_cost, result.currency)}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-[#6B7684]">원금 회복 필요 상승률</dt>
            <dd className="font-semibold text-[#191F28]">
              {result.hold.breakeven_needed_gain_pct && result.hold.breakeven_needed_gain_pct > 0
                ? `+${result.hold.breakeven_needed_gain_pct.toFixed(2)}%`
                : '원금 회복 완료'}
            </dd>
          </div>
        </dl>
      </div>

      {/* Card 2: Simulated What-If */}
      <div className="rounded-2xl border-2 border-[#3182F6]/30 bg-white p-5 shadow-xs">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-[#1B64DA]">가상 매매 적용 시 (What-If)</span>
          <span className="rounded-md bg-[#E8F3FF] px-2 py-0.5 text-[11px] font-bold text-[#1B64DA]">
            거래 {result.executed_trades.length}건
          </span>
        </div>

        <div className="mt-2.5 flex items-baseline gap-2 tabular-nums">
          <span className={`text-2xl font-extrabold tracking-tight ${pnlTextColor(simReturn)}`}>
            {formatPct(simReturn)}
          </span>
          <span className={`text-xs font-bold ${pnlTextColor(simPnl)}`}>
            {formatMoney(simPnl, viewCurrency, { signed: true })}
          </span>
        </div>

        <dl className="mt-3.5 space-y-1.5 border-t border-[#F2F4F6] pt-3 text-xs tabular-nums">
          <div className="flex justify-between">
            <dt className="text-[#6B7684]">총 자산 (주식+현금-세금)</dt>
            <dd className="font-semibold text-[#191F28]">{formatMoney(simNetVal, viewCurrency)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-[#6B7684]">잔여 주식 / 현금</dt>
            <dd className="font-semibold text-[#4E5968]">
              {formatQty(result.simulated.ending_shares)}주 ·{' '}
              {formatMoney(result.simulated.cash_balance, result.currency)}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-[#6B7684]">원금 회복 필요 상승률</dt>
            <dd className="font-semibold text-[#191F28]">
              {result.simulated.breakeven_needed_gain_pct !== null &&
              result.simulated.breakeven_needed_gain_pct !== undefined
                ? result.simulated.breakeven_needed_gain_pct > 0
                  ? `+${result.simulated.breakeven_needed_gain_pct.toFixed(2)}%`
                  : '원금 회복 완료'
                : '전량 현금화'}
            </dd>
          </div>
        </dl>
      </div>

      {/* Card 3: Return Delta / Impact */}
      <div className="flex flex-col justify-between rounded-2xl border border-[#E5E8EB] bg-gradient-to-br from-white to-[#F9FAFB] p-5 shadow-2xs">
        <div>
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1 text-xs font-bold text-[#333D4B]">
              <Sparkles className="h-3.5 w-3.5 text-[#3182F6]" />
              수익률 변화 (개선 효과)
            </span>
            <span className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${pnlBgBadge(deltaPp)}`}>
              {deltaPp > 0.001 ? '수익률 개선' : deltaPp < -0.001 ? '수익률 하락' : '변동 없음'}
            </span>
          </div>

          <div className="mt-2.5 flex items-center gap-2 tabular-nums">
            {deltaPp >= 0 ? (
              <TrendingUp className="h-6 w-6 text-[#F04452]" />
            ) : (
              <TrendingDown className="h-6 w-6 text-[#3182F6]" />
            )}
            <span className={`text-2xl font-extrabold tracking-tight ${pnlTextColor(deltaPp)}`}>
              {formatDeltaPp(deltaPp)}
            </span>
          </div>

          <div className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#4E5968] tabular-nums">
            <span>{formatPct(holdReturn)}</span>
            <ArrowRight className="h-3.5 w-3.5 text-[#8B95A1]" />
            <span className={pnlTextColor(simReturn)}>{formatPct(simReturn)}</span>
            <span className="text-[#8B95A1]">·</span>
            <span className={pnlTextColor(pnlDelta)}>
              {formatMoney(pnlDelta, viewCurrency, { signed: true })}
            </span>
          </div>
        </div>

        <dl className="mt-3.5 space-y-1.5 border-t border-[#E5E8EB]/80 pt-3 text-xs tabular-nums">
          <div className="flex justify-between">
            <dt className="text-[#6B7684]">추가 투입 원금</dt>
            <dd className="font-semibold text-[#191F28]">
              {formatMoney(result.simulated.extra_capital_injected, result.currency)}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-[#6B7684]">총 수수료 + 거래세 + 추정양도세</dt>
            <dd className="font-semibold text-[#4E5968]">
              {formatMoney(totalCostFees, result.currency)}
            </dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
