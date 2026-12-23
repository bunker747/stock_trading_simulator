import type {
  Currency,
  EquityCurvePoint,
  ExecutedTradeResult,
  SimulationRequest,
  SimulationResponse,
  StrategyMetrics,
  VirtualTrade,
} from './types.js';

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

function roundMoney(value: number, currency: Currency): number {
  return roundTo(value, currency === 'KRW' ? 0 : 4);
}

function calcBreakeven(
  investedCapital: number,
  remainingShares: number,
  remainingCash: number,
  estimatedCgt: number,
  finalPrice: number,
): { targetPrice: number | null; neededGainPct: number | null } {
  if (investedCapital <= 0 || remainingShares <= 1e-9 || finalPrice <= 0) {
    return { targetPrice: null, neededGainPct: null };
  }
  const netVal = remainingShares * finalPrice + remainingCash - estimatedCgt;
  if (netVal >= investedCapital - 1e-6) {
    return { targetPrice: null, neededGainPct: 0 };
  }
  const neededStockValue = investedCapital - remainingCash + estimatedCgt;
  if (neededStockValue <= 0) {
    return { targetPrice: null, neededGainPct: 0 };
  }
  const targetPrice = neededStockValue / remainingShares;
  const neededGainPct = (targetPrice / finalPrice - 1) * 100;
  return { targetPrice, neededGainPct };
}

/**
 * Pure, deterministic What-If trading simulator comparing:
 * 1) Buy & Hold (가만히 보유)
 * 2) Virtual Buy/Sell trades placed on historical chart dates (가상 매매)
 *
 * Reusable across Node/TypeScript backend, React Web, Desktop (Electron/Tauri), and Android (Capacitor/RN).
 */
export function runWhatIfSimulation(req: SimulationRequest): SimulationResponse {
  if (!req.candles || req.candles.length === 0) {
    throw new Error('시뮬레이션할 캔들 데이터가 비어 있습니다.');
  }

  const candles = [...req.candles].sort((a, b) => a.time.localeCompare(b.time));
  const finalCandle = candles[candles.length - 1];
  const finalPrice = finalCandle.close;
  const finalDate = finalCandle.time;

  const currency = req.currency;
  const isUs = req.market_country === 'US' || currency === 'USD';
  const feeCfg = req.fee_tax;
  const buyFeeRate = feeCfg.buy_commission_pct / 100;
  const sellFeeRate = feeCfg.sell_commission_pct / 100;
  const sellTaxRate = feeCfg.sell_tax_pct / 100;

  const currentFx = isUs ? feeCfg.current_fx_rate : 1;
  const purchaseFx = isUs ? (req.initial_position.purchase_fx_rate ?? currentFx) : 1;

  const initQty = Math.max(0, req.initial_position.quantity);
  const initAvg = Math.max(0, req.initial_position.avg_price);
  const initCost = initQty * initAvg;
  const initCostKrw = initCost * purchaseFx;

  // --- 1. Buy & Hold Baseline ---
  const holdStockVal = initQty * finalPrice;
  const holdPnl = holdStockVal - initCost;
  const holdReturnPct = initCost > 0 ? (holdPnl / initCost) * 100 : 0;
  const holdBe = calcBreakeven(initCost, initQty, 0, 0, finalPrice);

  const holdValKrw = holdStockVal * currentFx;
  const holdPnlKrw = holdValKrw - initCostKrw;
  const holdReturnPctKrw = initCostKrw > 0 ? (holdPnlKrw / initCostKrw) * 100 : 0;

  const holdMetrics: StrategyMetrics = {
    invested_capital: roundMoney(initCost, currency),
    extra_capital_injected: 0,
    ending_shares: roundTo(initQty, 6),
    ending_avg_cost: roundMoney(initAvg, currency),
    stock_value: roundMoney(holdStockVal, currency),
    cash_balance: 0,
    gross_total_value: roundMoney(holdStockVal, currency),
    estimated_cgt_tax: 0,
    net_total_value: roundMoney(holdStockVal, currency),
    realized_pnl: 0,
    unrealized_pnl: roundMoney(holdPnl, currency),
    total_pnl: roundMoney(holdPnl, currency),
    return_pct: roundTo(holdReturnPct, 2),
    total_commission: 0,
    total_sell_tax: 0,
    breakeven_target_price:
      holdBe.targetPrice !== null ? roundMoney(holdBe.targetPrice, currency) : null,
    breakeven_needed_gain_pct:
      holdBe.neededGainPct !== null ? roundTo(holdBe.neededGainPct, 2) : null,
    invested_capital_krw: roundTo(initCostKrw, 0),
    net_total_value_krw: roundTo(holdValKrw, 0),
    total_pnl_krw: roundTo(holdPnlKrw, 0),
    return_pct_krw: roundTo(holdReturnPctKrw, 2),
  };

  // --- 2. Sort & Execute Virtual Trades Chronologically ---
  // On same date, SELL runs before BUY so sell proceeds are immediately reusable.
  const sortedTrades = [...(req.trades ?? [])].sort((a, b) => {
    const dateCmp = a.date.localeCompare(b.date);
    if (dateCmp !== 0) return dateCmp;
    if (a.side === b.side) return 0;
    return a.side === 'SELL' ? -1 : 1;
  });

  const tradesByDate = new Map<string, VirtualTrade[]>();
  for (const t of sortedTrades) {
    const list = tradesByDate.get(t.date) ?? [];
    list.push(t);
    tradesByDate.set(t.date, list);
  }
  const allTradeDates = Array.from(tradesByDate.keys()).sort();

  let shares = initQty;
  let avgCost = initAvg;
  let cash = 0;
  let extraCapital = 0;
  let extraCapitalKrw = 0;
  let realizedPnl = 0;
  let totalCommission = 0;
  let totalSellTax = 0;
  const executedTrades: ExecutedTradeResult[] = [];
  const warnings: string[] = [];

  const executeTrade = (t: VirtualTrade) => {
    const tradeFx = isUs ? (t.fx_rate ?? currentFx) : 1;
    let warn: string | null = null;

    if (t.side === 'SELL') {
      if (shares <= 1e-9) {
        warn = `${t.date} 매도 건너뜀: 보유 수량이 0주입니다.`;
        warnings.push(warn);
        executedTrades.push({
          id: t.id,
          date: t.date,
          side: 'SELL',
          price: t.price,
          requested_quantity: t.quantity,
          executed_quantity: 0,
          gross_amount: 0,
          commission: 0,
          sell_tax: 0,
          net_amount: 0,
          realized_pnl: 0,
          extra_capital_injected: 0,
          shares_after: roundTo(shares, 6),
          avg_cost_after: roundMoney(avgCost, currency),
          cash_after: roundMoney(cash, currency),
          warning: warn,
          note: t.note ?? null,
        });
        return;
      }

      const execQty = Math.min(t.quantity, shares);
      if (execQty < t.quantity - 1e-9) {
        warn = `${t.date} 매도 수량 조정: 요청 ${t.quantity}주 → 보유 한도 ${roundTo(execQty, 4)}주 체결`;
        warnings.push(warn);
      }

      const gross = execQty * t.price;
      const comm = gross * sellFeeRate;
      const tax = gross * sellTaxRate;
      const netProceeds = gross - comm - tax;
      const tradeRealized = netProceeds - avgCost * execQty;

      cash += netProceeds;
      shares = Math.max(0, shares - execQty);
      if (shares <= 1e-9) {
        shares = 0;
        avgCost = 0;
      }

      realizedPnl += tradeRealized;
      totalCommission += comm;
      totalSellTax += tax;

      executedTrades.push({
        id: t.id,
        date: t.date,
        side: 'SELL',
        price: t.price,
        requested_quantity: t.quantity,
        executed_quantity: roundTo(execQty, 6),
        gross_amount: roundMoney(gross, currency),
        commission: roundMoney(comm, currency),
        sell_tax: roundMoney(tax, currency),
        net_amount: roundMoney(netProceeds, currency),
        realized_pnl: roundMoney(tradeRealized, currency),
        extra_capital_injected: 0,
        shares_after: roundTo(shares, 6),
        avg_cost_after: roundMoney(avgCost, currency),
        cash_after: roundMoney(cash, currency),
        warning: warn,
        note: t.note ?? null,
      });
    } else {
      // BUY
      const execQty = t.quantity;
      const gross = execQty * t.price;
      const comm = gross * buyFeeRate;
      const totalOutflow = gross + comm;

      let injected = 0;
      if (cash >= totalOutflow) {
        cash -= totalOutflow;
      } else {
        injected = totalOutflow - cash;
        cash = 0;
        extraCapital += injected;
        extraCapitalKrw += injected * tradeFx;
      }

      const newShares = shares + execQty;
      if (newShares > 0) {
        avgCost = (shares * avgCost + gross) / newShares;
      }
      shares = newShares;
      totalCommission += comm;

      executedTrades.push({
        id: t.id,
        date: t.date,
        side: 'BUY',
        price: t.price,
        requested_quantity: t.quantity,
        executed_quantity: roundTo(execQty, 6),
        gross_amount: roundMoney(gross, currency),
        commission: roundMoney(comm, currency),
        sell_tax: 0,
        net_amount: roundMoney(totalOutflow, currency),
        realized_pnl: 0,
        extra_capital_injected: roundMoney(injected, currency),
        shares_after: roundTo(shares, 6),
        avg_cost_after: roundMoney(avgCost, currency),
        cash_after: roundMoney(cash, currency),
        warning: warn,
        note: t.note ?? null,
      });
    }
  };

  // Execute trades dated strictly before the first candle
  const firstDate = candles[0].time;
  const processedDates = new Set<string>();
  for (const d of allTradeDates) {
    if (d < firstDate) {
      for (const t of tradesByDate.get(d) ?? []) {
        executeTrade(t);
      }
      processedDates.add(d);
    }
  }

  // Build daily equity curve
  const equityCurve: EquityCurvePoint[] = [];
  for (const c of candles) {
    for (const d of allTradeDates) {
      if (!processedDates.has(d) && d <= c.time) {
        for (const t of tradesByDate.get(d) ?? []) {
          executeTrade(t);
        }
        processedDates.add(d);
      }
    }

    const holdV = initQty * c.close;
    const holdR = initCost > 0 ? ((holdV - initCost) / initCost) * 100 : 0;

    const simInvestedSoFar = initCost + extraCapital;
    const simV = shares * c.close + cash;
    const simR =
      simInvestedSoFar > 0 ? ((simV - simInvestedSoFar) / simInvestedSoFar) * 100 : 0;

    equityCurve.push({
      time: c.time,
      close: c.close,
      hold_return_pct: roundTo(holdR, 2),
      sim_return_pct: roundTo(simR, 2),
      hold_value: roundMoney(holdV, currency),
      sim_value: roundMoney(simV, currency),
      sim_shares: roundTo(shares, 6),
      sim_cash: roundMoney(cash, currency),
    });
  }

  // Execute any trades dated after the last candle
  for (const d of allTradeDates) {
    if (!processedDates.has(d)) {
      for (const t of tradesByDate.get(d) ?? []) {
        executeTrade(t);
      }
      processedDates.add(d);
    }
  }

  // --- 3. Final Metrics & Optional US Capital Gains Tax ---
  const simInvested = initCost + extraCapital;
  const simInvestedKrw = initCostKrw + extraCapitalKrw;
  const simStockVal = shares * finalPrice;
  const simGrossTotal = simStockVal + cash;

  let estCgtKrw = 0;
  let estCgtNative = 0;
  if (isUs && feeCfg.apply_us_capital_gains_tax && realizedPnl > 0) {
    const realizedKrw = realizedPnl * currentFx;
    const taxableKrw = Math.max(0, realizedKrw - feeCfg.us_cgt_deduction_krw);
    estCgtKrw = taxableKrw * (feeCfg.us_cgt_rate_pct / 100);
    estCgtNative = currentFx > 0 ? estCgtKrw / currentFx : 0;
  }

  const simNetTotal = simGrossTotal - estCgtNative;
  const simUnrealizedPnl = shares > 0 ? (finalPrice - avgCost) * shares : 0;
  const simTotalPnl = simNetTotal - simInvested;
  const simReturnPct = simInvested > 0 ? (simTotalPnl / simInvested) * 100 : 0;

  const simBe = calcBreakeven(simInvested, shares, cash, estCgtNative, finalPrice);

  const simNetTotalKrw = simGrossTotal * currentFx - estCgtKrw;
  const simTotalPnlKrw = simNetTotalKrw - simInvestedKrw;
  const simReturnPctKrw =
    simInvestedKrw > 0 ? (simTotalPnlKrw / simInvestedKrw) * 100 : 0;

  const simMetrics: StrategyMetrics = {
    invested_capital: roundMoney(simInvested, currency),
    extra_capital_injected: roundMoney(extraCapital, currency),
    ending_shares: roundTo(shares, 6),
    ending_avg_cost: roundMoney(avgCost, currency),
    stock_value: roundMoney(simStockVal, currency),
    cash_balance: roundMoney(cash, currency),
    gross_total_value: roundMoney(simGrossTotal, currency),
    estimated_cgt_tax: roundMoney(estCgtNative, currency),
    net_total_value: roundMoney(simNetTotal, currency),
    realized_pnl: roundMoney(realizedPnl, currency),
    unrealized_pnl: roundMoney(simUnrealizedPnl, currency),
    total_pnl: roundMoney(simTotalPnl, currency),
    return_pct: roundTo(simReturnPct, 2),
    total_commission: roundMoney(totalCommission, currency),
    total_sell_tax: roundMoney(totalSellTax, currency),
    breakeven_target_price:
      simBe.targetPrice !== null ? roundMoney(simBe.targetPrice, currency) : null,
    breakeven_needed_gain_pct:
      simBe.neededGainPct !== null ? roundTo(simBe.neededGainPct, 2) : null,
    invested_capital_krw: roundTo(simInvestedKrw, 0),
    net_total_value_krw: roundTo(simNetTotalKrw, 0),
    total_pnl_krw: roundTo(simTotalPnlKrw, 0),
    return_pct_krw: roundTo(simReturnPctKrw, 2),
  };

  return {
    symbol: req.symbol,
    market_country: req.market_country,
    currency,
    final_price: finalPrice,
    final_date: finalDate,
    hold: holdMetrics,
    simulated: simMetrics,
    return_delta_pp: roundTo(simMetrics.return_pct - holdMetrics.return_pct, 2),
    return_delta_krw_pp: roundTo(
      simMetrics.return_pct_krw - holdMetrics.return_pct_krw,
      2,
    ),
    pnl_delta: roundMoney(simMetrics.total_pnl - holdMetrics.total_pnl, currency),
    pnl_delta_krw: roundTo(simMetrics.total_pnl_krw - holdMetrics.total_pnl_krw, 0),
    executed_trades: executedTrades,
    equity_curve: equityCurve,
    warnings,
  };
}
