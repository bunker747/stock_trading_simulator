import { Router } from 'express';
import { z } from 'zod';
import { TossAPIError, tossClient } from '../tossClient.js';

export const marketRouter = Router();

const searchQuerySchema = z.object({
  q: z.string().trim().min(1),
  market: z.enum(['ALL', 'KR', 'US']).optional().default('ALL'),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
});

const candlesQuerySchema = z.object({
  symbol: z.string().trim().min(1),
  interval: z.enum(['1d', '1m']).optional().default('1d'),
  days: z.coerce.number().int().min(30).max(1825).optional().default(365),
  adjusted: z
    .union([z.boolean(), z.string()])
    .optional()
    .transform((v) => (v === undefined ? true : v === true || v === 'true')),
});

marketRouter.get('/search', async (req, res) => {
  const { q, market, limit } = searchQuerySchema.parse(req.query);
  const items = await tossClient.searchStocks(q, market, limit);
  res.json(items);
});

marketRouter.get('/stocks/:symbol', async (req, res) => {
  const items = await tossClient.getStocksBySymbols([req.params.symbol]);
  if (items.length === 0) {
    throw new TossAPIError(
      `종목 '${req.params.symbol}'을(를) 찾을 수 없습니다.`,
      404,
      'STOCK_NOT_FOUND',
    );
  }
  res.json(items[0]);
});

marketRouter.get('/candles', async (req, res) => {
  const { symbol, interval, days, adjusted } = candlesQuerySchema.parse(req.query);
  const data = await tossClient.getCandles(symbol, interval, days, adjusted);
  res.json(data);
});

marketRouter.get('/exchange-rate', async (req, res) => {
  const base = typeof req.query.base === 'string' ? req.query.base : 'USD';
  const quote = typeof req.query.quote === 'string' ? req.query.quote : 'KRW';
  const dateTime = typeof req.query.date_time === 'string' ? req.query.date_time : undefined;
  const info = await tossClient.getExchangeRate(base, quote, dateTime);
  res.json(info);
});
