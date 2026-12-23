export type MarketCountry = 'KR' | 'US';
export type Currency = 'KRW' | 'USD';
export type TradeSide = 'BUY' | 'SELL';

export interface AuthStatus {
  connected: boolean;
  configured: boolean;
  masked_client_id?: string | null;
  account_seq?: number | null;
  token_expires_in?: number | null;
  message: string;
}

export interface ConnectPayload {
  client_id: string;
  client_secret: string;
  account_seq?: number | null;
  persist_env: boolean;
}

export interface StockSearchItem {
  symbol: string;
  name: string;
  english_name?: string | null;
  market: string;
  market_country: MarketCountry;
  currency: Currency;
  security_type?: string | null;
}

export interface CandlePoint {
  time: string; // YYYY-MM-DD for 1d, ISO string for 1m
  timestamp: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  currency: string;
}

export interface CandlesResponse {
  symbol: string;
  name?: string | null;
  market?: string | null;
  market_country: MarketCountry;
  currency: Currency;
  interval: string;
  candles: CandlePoint[];
  latest_price?: number | null;
}

export interface ExchangeRateInfo {
  base_currency: string;
  quote_currency: string;
  rate: number;
  mid_rate: number;
  valid_from?: string | null;
  valid_until?: string | null;
}

export interface AccountItem {
  account_no: string;
  account_seq: number;
  account_type: string;
}

export interface HoldingItem {
  symbol: string;
  name: string;
  market_country: MarketCountry;
  currency: Currency;
  quantity: number;
  average_purchase_price: number;
  last_price: number;
  profit_loss_rate: number;
  profit_loss_amount: number;
  market_value: number;
}

export interface CommissionItem {
  market_country: string;
  commission_rate: number;
  start_date?: string | null;
  end_date?: string | null;
}

export interface InitialPosition {
  quantity: number;
  avg_price: number;
  purchase_fx_rate?: number | null;
}

export interface VirtualTrade {
  id: string;
  date: string; // YYYY-MM-DD
  side: TradeSide;
  price: number;
  quantity: number;
  fx_rate?: number | null;
  note?: string | null;
}

export interface FeeTaxConfig {
  buy_commission_pct: number;
  sell_commission_pct: number;
  sell_tax_pct: number;
  apply_us_capital_gains_tax: boolean;
  us_cgt_rate_pct: number;
  us_cgt_deduction_krw: number;
  current_fx_rate: number;
}

export interface SimulationCandle {
  time: string;
  close: number;
}

export interface SimulationRequest {
  symbol: string;
  market_country: MarketCountry;
  currency: Currency;
  initial_position: InitialPosition;
  trades: VirtualTrade[];
  candles: SimulationCandle[];
  fee_tax: FeeTaxConfig;
}

export interface ExecutedTradeResult {
  id: string;
  date: string;
  side: TradeSide;
  price: number;
  requested_quantity: number;
  executed_quantity: number;
  gross_amount: number;
  commission: number;
  sell_tax: number;
  net_amount: number;
  realized_pnl: number;
  extra_capital_injected: number;
  shares_after: number;
  avg_cost_after: number;
  cash_after: number;
  warning?: string | null;
  note?: string | null;
}

export interface StrategyMetrics {
  invested_capital: number;
  extra_capital_injected: number;
  ending_shares: number;
  ending_avg_cost: number;
  stock_value: number;
  cash_balance: number;
  gross_total_value: number;
  estimated_cgt_tax: number;
  net_total_value: number;
  realized_pnl: number;
  unrealized_pnl: number;
  total_pnl: number;
  return_pct: number;
  total_commission: number;
  total_sell_tax: number;
  breakeven_target_price?: number | null;
  breakeven_needed_gain_pct?: number | null;
  invested_capital_krw: number;
  net_total_value_krw: number;
  total_pnl_krw: number;
  return_pct_krw: number;
}

export interface EquityCurvePoint {
  time: string;
  close: number;
  hold_return_pct: number;
  sim_return_pct: number;
  hold_value: number;
  sim_value: number;
  sim_shares: number;
  sim_cash: number;
}

export interface SimulationResponse {
  symbol: string;
  market_country: MarketCountry;
  currency: Currency;
  final_price: number;
  final_date: string;
  hold: StrategyMetrics;
  simulated: StrategyMetrics;
  return_delta_pp: number;
  return_delta_krw_pp: number;
  pnl_delta: number;
  pnl_delta_krw: number;
  executed_trades: ExecutedTradeResult[];
  equity_curve: EquityCurvePoint[];
  warnings: string[];
}
