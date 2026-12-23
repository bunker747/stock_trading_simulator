import type { Currency, FeeTaxConfig, MarketCountry } from './types.js';

export function formatMoney(
  value: number,
  currency: Currency,
  options?: { signed?: boolean },
): string {
  const signed = options?.signed ?? false;
  const sign = signed && value > 0 ? '+' : value < 0 ? '-' : '';
  const absVal = Math.abs(value);

  if (currency === 'KRW') {
    return `${sign}${Math.round(absVal).toLocaleString('ko-KR')}원`;
  }

  return `${sign}$${absVal.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatPrice(value: number, currency: Currency): string {
  if (currency === 'KRW') {
    return `${Math.round(value).toLocaleString('ko-KR')}원`;
  }
  return `$${value.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatPct(value: number, signed = true): string {
  const sign = signed && value > 0 ? '+' : '';
  return `${sign}${value.toFixed(2)}%`;
}

export function formatDeltaPp(value: number): string {
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(2)}%p`;
}

export function formatQty(value: number): string {
  if (Math.abs(value - Math.round(value)) < 1e-6) {
    return Math.round(value).toLocaleString('ko-KR');
  }
  return value.toLocaleString('ko-KR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 4,
  });
}

export function defaultFeeTaxForCountry(
  country: MarketCountry,
  currentFxRate = 1380,
): FeeTaxConfig {
  if (country === 'KR') {
    return {
      buy_commission_pct: 0.015,
      sell_commission_pct: 0.015,
      sell_tax_pct: 0.15,
      apply_us_capital_gains_tax: false,
      us_cgt_rate_pct: 22.0,
      us_cgt_deduction_krw: 2_500_000,
      current_fx_rate: currentFxRate,
    };
  }
  return {
    buy_commission_pct: 0.1,
    sell_commission_pct: 0.1,
    sell_tax_pct: 0.00278,
    apply_us_capital_gains_tax: true,
    us_cgt_rate_pct: 22.0,
    us_cgt_deduction_krw: 2_500_000,
    current_fx_rate: currentFxRate,
  };
}
