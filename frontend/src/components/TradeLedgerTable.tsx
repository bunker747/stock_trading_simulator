import { AlertTriangle, Pencil, Trash2 } from 'lucide-react';
import {
  formatMoney,
  formatPrice,
  formatQty,
  type Currency,
  type ExecutedTradeResult,
  type VirtualTrade,
} from '@toss-sim/shared';
import { pnlTextColor } from '../utils/colors';

interface TradeLedgerTableProps {
  currency: Currency;
  trades: VirtualTrade[];
  executedTrades: ExecutedTradeResult[];
  warnings: string[];
  onEditTrade: (trade: VirtualTrade) => void;
  onDeleteTrade: (id: string) => void;
  onClearAll: () => void;
}

export function TradeLedgerTable({
  currency,
  trades,
  executedTrades,
  warnings,
  onEditTrade,
  onDeleteTrade,
  onClearAll,
}: TradeLedgerTableProps) {
  const tradeById = new Map(trades.map((t) => [t.id, t]));

  return (
    <section className="rounded-2xl border border-[#E5E8EB] bg-white p-4 shadow-2xs sm:p-5">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h3 className="text-sm font-bold text-[#191F28]">
            가상 매매 내역 ({executedTrades.length}건)
          </h3>
          <p className="text-xs text-[#6B7684]">
            차트를 클릭해 추가한 매도·매수 이벤트가 날짜순으로 자동 계산됩니다
          </p>
        </div>

        {trades.length > 0 && (
          <button
            type="button"
            onClick={onClearAll}
            className="inline-flex items-center gap-1 rounded-xl border border-[#E5E8EB] px-3 py-1.5 text-xs font-semibold text-[#6B7684] transition hover:bg-[#FFF5F6] hover:text-[#D92D20]"
          >
            <Trash2 className="h-3.5 w-3.5" />
            전체 초기화
          </button>
        )}
      </div>

      {warnings.length > 0 && (
        <div className="mb-3 space-y-1 rounded-xl border border-[#FEDF89] bg-[#FFFAEB] p-3 text-xs text-[#B54708]">
          {warnings.map((w, idx) => (
            <div key={idx} className="flex items-start gap-1.5">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{w}</span>
            </div>
          ))}
        </div>
      )}

      {executedTrades.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#D1D6DB] bg-[#F9FAFB] py-10 text-center">
          <p className="text-sm font-semibold text-[#4E5968]">
            아직 추가된 가상 매매 내역이 없습니다
          </p>
          <p className="mt-1 text-xs text-[#8B95A1]">
            위 캔들 차트에서 원하는 날짜를 클릭해 "이때 팔고 저때 다시 샀다면?"을 시뮬레이션해
            보세요
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs tabular-nums">
            <thead>
              <tr className="border-b border-[#E5E8EB] text-[11px] font-semibold text-[#6B7684]">
                <th className="py-2.5 pr-3">체결일</th>
                <th className="px-2 py-2.5">구분</th>
                <th className="px-2 py-2.5 text-right">단가</th>
                <th className="px-2 py-2.5 text-right">체결수량</th>
                <th className="px-2 py-2.5 text-right">수수료·세금</th>
                <th className="px-2 py-2.5 text-right">실현손익</th>
                <th className="px-2 py-2.5 text-right">추가투입금</th>
                <th className="px-2 py-2.5 text-right">거래 후 평단 / 잔여현금</th>
                <th className="py-2.5 pl-2 text-right">관리</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F4F6]">
              {executedTrades.map((ex) => {
                const orig = tradeById.get(ex.id);
                const feeAndTax = ex.commission + ex.sell_tax;
                return (
                  <tr key={ex.id} className="hover:bg-[#F9FAFB]">
                    <td className="py-3 pr-3 font-semibold text-[#191F28]">
                      <div>{ex.date}</div>
                      {ex.note && (
                        <div className="mt-0.5 text-[10px] font-normal text-[#8B95A1]">
                          {ex.note}
                        </div>
                      )}
                    </td>
                    <td className="px-2 py-3">
                      <span
                        className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-bold ${
                          ex.side === 'BUY'
                            ? 'bg-[#FFECEE] text-[#F04452]'
                            : 'bg-[#E8F3FF] text-[#1B64DA]'
                        }`}
                      >
                        {ex.side === 'BUY' ? '매수' : '매도'}
                      </span>
                    </td>
                    <td className="px-2 py-3 text-right font-semibold text-[#191F28]">
                      {formatPrice(ex.price, currency)}
                    </td>
                    <td className="px-2 py-3 text-right font-semibold text-[#333D4B]">
                      {formatQty(ex.executed_quantity)}주
                    </td>
                    <td className="px-2 py-3 text-right text-[#6B7684]">
                      {formatMoney(feeAndTax, currency)}
                    </td>
                    <td
                      className={`px-2 py-3 text-right font-bold ${
                        ex.side === 'SELL' ? pnlTextColor(ex.realized_pnl) : 'text-[#8B95A1]'
                      }`}
                    >
                      {ex.side === 'SELL'
                        ? formatMoney(ex.realized_pnl, currency, { signed: true })
                        : '-'}
                    </td>
                    <td className="px-2 py-3 text-right text-[#4E5968]">
                      {ex.extra_capital_injected > 0
                        ? formatMoney(ex.extra_capital_injected, currency)
                        : '-'}
                    </td>
                    <td className="px-2 py-3 text-right text-[#4E5968]">
                      <div>
                        {ex.shares_after > 0
                          ? `${formatQty(ex.shares_after)}주 · ${formatPrice(ex.avg_cost_after, currency)}`
                          : '0주'}
                      </div>
                      <div className="text-[11px] text-[#8B95A1]">
                        현금 {formatMoney(ex.cash_after, currency)}
                      </div>
                    </td>
                    <td className="py-3 pl-2 text-right">
                      <div className="inline-flex items-center gap-1">
                        {orig && (
                          <button
                            type="button"
                            onClick={() => onEditTrade(orig)}
                            title="수정"
                            className="rounded-lg p-1.5 text-[#6B7684] hover:bg-[#E5E8EB] hover:text-[#191F28]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDeleteTrade(ex.id)}
                          title="삭제"
                          className="rounded-lg p-1.5 text-[#6B7684] hover:bg-[#FFECEE] hover:text-[#F04452]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
