import { useEffect, useState } from 'react';
import { TrendingDown, TrendingUp, X } from 'lucide-react';
import {
  formatMoney,
  formatPrice,
  formatQty,
  type CandlePoint,
  type Currency,
  type MarketCountry,
  type TradeSide,
  type VirtualTrade,
} from '@toss-sim/shared';

interface TradeActionModalProps {
  open: boolean;
  candle: CandlePoint | null;
  editingTrade: VirtualTrade | null;
  currency: Currency;
  country: MarketCountry;
  availableSharesOnDate: number;
  availableCashOnDate: number;
  currentFxRate: number;
  onClose: () => void;
  onSave: (trade: VirtualTrade) => void;
}

export function TradeActionModal({
  open,
  candle,
  editingTrade,
  currency,
  country,
  availableSharesOnDate,
  availableCashOnDate,
  currentFxRate,
  onClose,
  onSave,
}: TradeActionModalProps) {
  const [side, setSide] = useState<TradeSide>('SELL');
  const [price, setPrice] = useState<number>(0);
  const [quantity, setQuantity] = useState<number>(0);
  const [fxRate, setFxRate] = useState<number>(currentFxRate);
  const [note, setNote] = useState<string>('');

  useEffect(() => {
    if (!open) return;
    if (editingTrade) {
      setSide(editingTrade.side);
      setPrice(editingTrade.price);
      setQuantity(editingTrade.quantity);
      setFxRate(editingTrade.fx_rate ?? currentFxRate);
      setNote(editingTrade.note ?? '');
    } else if (candle) {
      const defaultSide: TradeSide = availableSharesOnDate > 0 ? 'SELL' : 'BUY';
      setSide(defaultSide);
      setPrice(candle.close);
      if (defaultSide === 'SELL') {
        setQuantity(Number((availableSharesOnDate * 0.5).toFixed(country === 'US' ? 4 : 0)) || availableSharesOnDate);
      } else if (availableCashOnDate > 0 && candle.close > 0) {
        const maxShares = availableCashOnDate / candle.close;
        setQuantity(country === 'US' ? Number(maxShares.toFixed(4)) : Math.floor(maxShares));
      } else {
        setQuantity(country === 'US' ? 10 : 10);
      }
      setFxRate(currentFxRate);
      setNote('');
    }
  }, [open, candle, editingTrade, availableSharesOnDate, availableCashOnDate, country, currentFxRate]);

  if (!open || (!candle && !editingTrade)) return null;

  const targetDate = editingTrade ? editingTrade.date : candle!.time;

  const applySellFraction = (fraction: number) => {
    const raw = availableSharesOnDate * fraction;
    setQuantity(country === 'US' ? Number(raw.toFixed(4)) : Math.max(1, Math.floor(raw)));
  };

  const applyBuyFromCash = (fraction: number) => {
    if (price <= 0 || availableCashOnDate <= 0) return;
    // Leave tiny margin for commission (~0.15%)
    const usable = availableCashOnDate * fraction * 0.9985;
    const raw = usable / price;
    setQuantity(country === 'US' ? Number(raw.toFixed(4)) : Math.max(1, Math.floor(raw)));
  };

  const estimatedGross = (price || 0) * (quantity || 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (price <= 0 || quantity <= 0) return;
    onSave({
      id: editingTrade?.id ?? `tr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      date: targetDate,
      side,
      price,
      quantity,
      fx_rate: country === 'US' ? fxRate : null,
      note: note.trim() || null,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#191F28]/45 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl border border-[#E5E8EB] bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#E5E8EB] px-5 py-4">
          <div>
            <h3 className="text-base font-bold text-[#191F28]">
              {editingTrade ? '가상 거래 수정' : '가상 매매 시점 추가'}
            </h3>
            <p className="text-xs font-medium text-[#6B7684] tabular-nums">
              체결일: <strong className="text-[#191F28]">{targetDate}</strong>
              {' · '}당일 보유 {formatQty(availableSharesOnDate)}주
              {availableCashOnDate > 0
                ? ` · 가용 현금 ${formatMoney(availableCashOnDate, currency)}`
                : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#6B7684] hover:bg-[#F2F4F6]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-5 py-4">
          {/* BUY / SELL Toggle */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setSide('SELL')}
              className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-sm font-bold transition ${
                side === 'SELL'
                  ? 'border-[#3182F6] bg-[#3182F6] text-white shadow-xs'
                  : 'border-[#E5E8EB] bg-[#F9FAFB] text-[#4E5968] hover:bg-[#F2F4F6]'
              }`}
            >
              <TrendingDown className="h-4 w-4" />
              가상 매도 (SELL)
            </button>
            <button
              type="button"
              onClick={() => setSide('BUY')}
              className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-sm font-bold transition ${
                side === 'BUY'
                  ? 'border-[#F04452] bg-[#F04452] text-white shadow-xs'
                  : 'border-[#E5E8EB] bg-[#F9FAFB] text-[#4E5968] hover:bg-[#F2F4F6]'
              }`}
            >
              <TrendingUp className="h-4 w-4" />
              가상 매수 (BUY)
            </button>
          </div>

          {/* Price Input + OHLC Quick Picks */}
          <div>
            <label className="block text-xs font-semibold text-[#333D4B]">
              체결 단가 ({currency === 'KRW' ? '원' : 'USD'})
            </label>
            <input
              type="number"
              required
              min="0.0001"
              step={country === 'US' ? '0.01' : '1'}
              value={price || ''}
              onChange={(e) => setPrice(Number(e.target.value) || 0)}
              className="mt-1 w-full rounded-xl border border-[#D1D6DB] px-3.5 py-2.5 text-sm font-bold text-[#191F28] tabular-nums outline-none focus:border-[#3182F6]"
            />
            {candle && (
              <div className="mt-1.5 grid grid-cols-4 gap-1.5">
                {[
                  { label: '종가', val: candle.close },
                  { label: '시가', val: candle.open },
                  { label: '고가', val: candle.high },
                  { label: '저가', val: candle.low },
                ].map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => setPrice(opt.val)}
                    className={`rounded-lg border px-1.5 py-1 text-[11px] font-medium tabular-nums transition ${
                      Math.abs(price - opt.val) < 1e-6
                        ? 'border-[#3182F6] bg-[#E8F3FF] text-[#1B64DA]'
                        : 'border-[#E5E8EB] bg-[#F9FAFB] text-[#4E5968] hover:bg-[#F2F4F6]'
                    }`}
                  >
                    {opt.label} {formatPrice(opt.val, currency)}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Quantity Input + Smart Presets */}
          <div>
            <label className="block text-xs font-semibold text-[#333D4B]">체결 수량 (주)</label>
            <input
              type="number"
              required
              min="0.0001"
              step={country === 'US' ? '0.0001' : '1'}
              value={quantity || ''}
              onChange={(e) => setQuantity(Number(e.target.value) || 0)}
              className="mt-1 w-full rounded-xl border border-[#D1D6DB] px-3.5 py-2.5 text-sm font-bold text-[#191F28] tabular-nums outline-none focus:border-[#3182F6]"
            />

            {side === 'SELL' ? (
              <div className="mt-1.5 grid grid-cols-4 gap-1.5">
                {[
                  { label: '25%', frac: 0.25 },
                  { label: '50%', frac: 0.5 },
                  { label: '75%', frac: 0.75 },
                  { label: '전량 (100%)', frac: 1 },
                ].map((btn) => (
                  <button
                    key={btn.label}
                    type="button"
                    disabled={availableSharesOnDate <= 0}
                    onClick={() => applySellFraction(btn.frac)}
                    className="rounded-lg bg-[#F2F4F6] py-1 text-[11px] font-semibold text-[#4E5968] transition hover:bg-[#E5E8EB] disabled:opacity-40"
                  >
                    {btn.label}
                  </button>
                ))}
              </div>
            ) : (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {availableCashOnDate > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => applyBuyFromCash(1)}
                      className="rounded-lg bg-[#FFECEE] px-2.5 py-1 text-[11px] font-semibold text-[#F04452] hover:bg-[#FFDCE0]"
                    >
                      매도현금 전액 재매수
                    </button>
                    <button
                      type="button"
                      onClick={() => applyBuyFromCash(0.5)}
                      className="rounded-lg bg-[#F2F4F6] px-2.5 py-1 text-[11px] font-semibold text-[#4E5968] hover:bg-[#E5E8EB]"
                    >
                      현금 50%
                    </button>
                  </>
                )}
                {availableSharesOnDate > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setQuantity(
                          country === 'US'
                            ? Number((availableSharesOnDate * 0.5).toFixed(4))
                            : Math.max(1, Math.round(availableSharesOnDate * 0.5)),
                        )
                      }
                      className="rounded-lg bg-[#F2F4F6] px-2.5 py-1 text-[11px] font-semibold text-[#4E5968] hover:bg-[#E5E8EB]"
                    >
                      보유량 +50% 물타기
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuantity(availableSharesOnDate)}
                      className="rounded-lg bg-[#F2F4F6] px-2.5 py-1 text-[11px] font-semibold text-[#4E5968] hover:bg-[#E5E8EB]"
                    >
                      보유량 +100% 물타기
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          {country === 'US' && (
            <div>
              <label className="block text-xs font-semibold text-[#333D4B]">
                체결 시점 환율 (원/USD, 선택)
              </label>
              <input
                type="number"
                min="500"
                step="0.5"
                value={fxRate}
                onChange={(e) => setFxRate(Number(e.target.value) || currentFxRate)}
                className="mt-1 w-full rounded-xl border border-[#D1D6DB] px-3 py-2 text-xs font-semibold tabular-nums"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#333D4B]">메모 (선택)</label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="예: 고점 절반 손절, 급락 저점 재매수"
              className="mt-1 w-full rounded-xl border border-[#D1D6DB] px-3 py-2 text-xs text-[#191F28] outline-none focus:border-[#3182F6]"
            />
          </div>

          <div className="flex items-center justify-between rounded-xl bg-[#F9FAFB] px-3.5 py-2.5 text-xs">
            <span className="text-[#6B7684]">예상 거래대금 (수수료/세금 전)</span>
            <span className="font-bold text-[#191F28] tabular-nums">
              {formatMoney(estimatedGross, currency)}
            </span>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#E5E8EB] px-4 py-2.5 text-sm font-semibold text-[#4E5968] hover:bg-[#F9FAFB]"
            >
              취소
            </button>
            <button
              type="submit"
              className={`rounded-xl px-5 py-2.5 text-sm font-bold text-white transition ${
                side === 'BUY'
                  ? 'bg-[#F04452] hover:bg-[#D93240]'
                  : 'bg-[#3182F6] hover:bg-[#1B64DA]'
              }`}
            >
              {editingTrade ? '수정 저장' : side === 'BUY' ? '가상 매수 추가' : '가상 매도 추가'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
