import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { defaultFeeTaxForCountry, runWhatIfSimulation } from '@toss-sim/shared';
import { createApp } from '../src/app.js';

describe('What-If Trading Simulation Engine (@toss-sim/shared)', () => {
  it('improves a -40% KR stock loss when selling high and rebuying low with KR fees & STT', () => {
    const res = runWhatIfSimulation({
      symbol: '005930',
      market_country: 'KR',
      currency: 'KRW',
      initial_position: { quantity: 100, avg_price: 100_000 },
      trades: [
        { id: 't1', date: '2025-02-03', side: 'SELL', price: 90_000, quantity: 100 },
        { id: 't2', date: '2025-04-01', side: 'BUY', price: 55_000, quantity: 150 },
      ],
      candles: [
        { time: '2025-01-02', close: 95_000 },
        { time: '2025-02-03', close: 90_000 },
        { time: '2025-04-01', close: 55_000 },
        { time: '2025-06-02', close: 60_000 },
      ],
      fee_tax: defaultFeeTaxForCountry('KR'),
    });

    // Baseline Buy & Hold: -40%
    expect(res.hold.return_pct).toBe(-40);
    expect(res.hold.total_pnl).toBe(-4_000_000);
    expect(res.hold.breakeven_needed_gain_pct).toBeCloseTo(66.67, 1);

    // Sell 100 @ 90,000 = 9,000,000; comm=1,350, STT=13,500 -> cash=8,985,150
    expect(res.executed_trades[0].commission).toBe(1350);
    expect(res.executed_trades[0].sell_tax).toBe(13500);
    expect(res.executed_trades[0].cash_after).toBe(8_985_150);

    // Rebuy 150 @ 55,000 = 8,250,000; comm=1,238 -> funded entirely from sell cash
    expect(res.executed_trades[1].extra_capital_injected).toBe(0);
    expect(res.simulated.ending_shares).toBe(150);
    expect(res.simulated.ending_avg_cost).toBe(55_000);
    expect(res.simulated.return_pct).toBeCloseTo(-2.66, 1);
    expect(res.return_delta_pp).toBeGreaterThan(37);
    expect(res.equity_curve).toHaveLength(4);
  });

  it('tracks extra capital injected when averaging down (물타기) with zero cash', () => {
    const res = runWhatIfSimulation({
      symbol: '005930',
      market_country: 'KR',
      currency: 'KRW',
      initial_position: { quantity: 100, avg_price: 100_000 },
      trades: [{ id: 'b1', date: '2025-03-03', side: 'BUY', price: 50_000, quantity: 100 }],
      candles: [
        { time: '2025-01-02', close: 80_000 },
        { time: '2025-03-03', close: 50_000 },
        { time: '2025-06-02', close: 60_000 },
      ],
      fee_tax: {
        buy_commission_pct: 0,
        sell_commission_pct: 0,
        sell_tax_pct: 0,
        apply_us_capital_gains_tax: false,
        us_cgt_rate_pct: 22,
        us_cgt_deduction_krw: 2_500_000,
        current_fx_rate: 1380,
      },
    });

    expect(res.simulated.invested_capital).toBe(15_000_000);
    expect(res.simulated.extra_capital_injected).toBe(5_000_000);
    expect(res.simulated.ending_avg_cost).toBe(75_000);
    expect(res.simulated.return_pct).toBe(-20);
    expect(res.return_delta_pp).toBe(20);
  });

  it('applies US 22% capital gains tax above 2.5M KRW deduction and FX adjustment', () => {
    const res = runWhatIfSimulation({
      symbol: 'NVDA',
      market_country: 'US',
      currency: 'USD',
      initial_position: { quantity: 100, avg_price: 100, purchase_fx_rate: 1300 },
      trades: [{ id: 's1', date: '2025-04-01', side: 'SELL', price: 200, quantity: 100 }],
      candles: [
        { time: '2025-01-02', close: 100 },
        { time: '2025-04-01', close: 200 },
        { time: '2025-06-02', close: 180 },
      ],
      fee_tax: {
        buy_commission_pct: 0,
        sell_commission_pct: 0,
        sell_tax_pct: 0,
        apply_us_capital_gains_tax: true,
        us_cgt_rate_pct: 22,
        us_cgt_deduction_krw: 2_500_000,
        current_fx_rate: 1400,
      },
    });

    // Realized = $10,000 = 14,000,000 KRW -> taxable 11,500,000 KRW -> 22% = 2,530,000 KRW (~$1,807.1429)
    const expectedCgtUsd = 2_530_000 / 1400;
    expect(res.simulated.estimated_cgt_tax).toBeCloseTo(expectedCgtUsd, 2);
    expect(res.simulated.net_total_value).toBeCloseTo(20_000 - expectedCgtUsd, 2);
    expect(res.hold.return_pct).toBe(80);
    expect(res.hold.return_pct_krw).toBeGreaterThan(res.hold.return_pct);
  });

  it('clamps oversell quantity to held shares and emits warning', () => {
    const res = runWhatIfSimulation({
      symbol: 'AAPL',
      market_country: 'US',
      currency: 'USD',
      initial_position: { quantity: 10, avg_price: 100 },
      trades: [{ id: 's1', date: '2025-01-02', side: 'SELL', price: 100, quantity: 25 }],
      candles: [
        { time: '2025-01-02', close: 100 },
        { time: '2025-02-02', close: 120 },
      ],
      fee_tax: {
        buy_commission_pct: 0,
        sell_commission_pct: 0,
        sell_tax_pct: 0,
        apply_us_capital_gains_tax: false,
        us_cgt_rate_pct: 22,
        us_cgt_deduction_krw: 2_500_000,
        current_fx_rate: 1380,
      },
    });

    expect(res.executed_trades[0].executed_quantity).toBe(10);
    expect(res.simulated.ending_shares).toBe(0);
    expect(res.warnings).toHaveLength(1);
  });
});

describe('Express Backend API Routes', () => {
  const app = createApp();

  it('GET /api/health returns ok', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('POST /api/simulate validates and returns What-If simulation result', async () => {
    const res = await request(app)
      .post('/api/simulate')
      .send({
        symbol: '005930',
        market_country: 'KR',
        currency: 'KRW',
        initial_position: { quantity: 50, avg_price: 80_000 },
        trades: [],
        candles: [{ time: '2025-01-02', close: 48_000 }],
      });

    expect(res.status).toBe(200);
    expect(res.body.hold.return_pct).toBe(-40);
    expect(res.body.simulated.return_pct).toBe(-40);
  });

  it('GET /api/auth/status returns unconfigured state cleanly when keys are absent', async () => {
    const res = await request(app).get('/api/auth/status');
    expect(res.status).toBe(200);
    expect(typeof res.body.connected).toBe('boolean');
  });
});

describe('Personal Access Key Middleware (APP_ACCESS_KEY)', () => {
  const lockedApp = createApp({ appAccessKeyOverride: 'my-secret-pass-2026' });

  it('keeps /api/health and /api/auth/access-check reachable without key', async () => {
    const health = await request(lockedApp).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.body.auth_protected).toBe(true);

    const checkNoKey = await request(lockedApp).get('/api/auth/access-check');
    expect(checkNoKey.status).toBe(200);
    expect(checkNoKey.body).toEqual({ required: true, valid: false });

    const checkValid = await request(lockedApp)
      .get('/api/auth/access-check')
      .set('X-App-Key', 'my-secret-pass-2026');
    expect(checkValid.status).toBe(200);
    expect(checkValid.body).toEqual({ required: true, valid: true });
  });

  it('blocks protected endpoints with 401 APP_KEY_REQUIRED when key is missing or wrong', async () => {
    const noKey = await request(lockedApp).get('/api/auth/status');
    expect(noKey.status).toBe(401);
    expect(noKey.body.code).toBe('APP_KEY_REQUIRED');

    const wrongKey = await request(lockedApp)
      .get('/api/auth/status')
      .set('X-App-Key', 'wrong-password');
    expect(wrongKey.status).toBe(401);
    expect(wrongKey.body.code).toBe('APP_KEY_REQUIRED');
  });

  it('allows protected endpoints with valid X-App-Key or Bearer token', async () => {
    const withHeader = await request(lockedApp)
      .get('/api/auth/status')
      .set('X-App-Key', 'my-secret-pass-2026');
    expect(withHeader.status).toBe(200);

    const withBearer = await request(lockedApp)
      .get('/api/auth/status')
      .set('Authorization', 'Bearer my-secret-pass-2026');
    expect(withBearer.status).toBe(200);
  });

  it('does not block non-API root path with APP_KEY_REQUIRED so frontend lock UI can load', async () => {
    const rootRes = await request(lockedApp).get('/');
    expect(rootRes.status).not.toBe(401);
  });

  it('allows same-origin requests with Origin header (e.g. module scripts behind Caddy) without 500', async () => {
    const res = await request(lockedApp)
      .get('/api/health')
      .set('Host', '35.212.137.137.nip.io')
      .set('Origin', 'https://35.212.137.137.nip.io');
    expect(res.status).toBe(200);
    expect(res.headers['access-control-allow-origin']).toBe('https://35.212.137.137.nip.io');
  });
});
