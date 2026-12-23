import { Router } from 'express';
import { z } from 'zod';
import { runWhatIfSimulation } from '@toss-sim/shared';

export const simulateRouter = Router();

const simulateSchema = z.object({
  symbol: z.string().min(1),
  market_country: z.enum(['KR', 'US']),
  currency: z.enum(['KRW', 'USD']),
  initial_position: z.object({
    quantity: z.number().min(0),
    avg_price: z.number().min(0),
    purchase_fx_rate: z.number().positive().nullable().optional(),
  }),
  trades: z
    .array(
      z.object({
        id: z.string().min(1),
        date: z.string().min(1),
        side: z.enum(['BUY', 'SELL']),
        price: z.number().positive(),
        quantity: z.number().positive(),
        fx_rate: z.number().positive().nullable().optional(),
        note: z.string().nullable().optional(),
      }),
    )
    .default([]),
  candles: z
    .array(
      z.object({
        time: z.string().min(1),
        close: z.number().positive(),
      }),
    )
    .min(1),
  fee_tax: z
    .object({
      buy_commission_pct: z.number().min(0).max(10).default(0.015),
      sell_commission_pct: z.number().min(0).max(10).default(0.015),
      sell_tax_pct: z.number().min(0).max(10).default(0.15),
      apply_us_capital_gains_tax: z.boolean().default(true),
      us_cgt_rate_pct: z.number().min(0).max(50).default(22),
      us_cgt_deduction_krw: z.number().min(0).default(2_500_000),
      current_fx_rate: z.number().positive().default(1380),
    })
    .default({}),
});

simulateRouter.post('/', (req, res) => {
  const payload = simulateSchema.parse(req.body);
  const result = runWhatIfSimulation(payload);
  res.json(result);
});
