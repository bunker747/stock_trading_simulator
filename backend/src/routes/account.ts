import { Router } from 'express';
import { credentialsStore } from '../config.js';
import { tossClient } from '../tossClient.js';

export const accountRouter = Router();

accountRouter.get('/accounts', async (_req, res) => {
  const accounts = await tossClient.getAccounts();
  res.json(accounts);
});

accountRouter.post('/select/:accountSeq', (req, res) => {
  const seq = Number(req.params.accountSeq);
  if (!Number.isInteger(seq)) {
    res.status(400).json({ error: '유효하지 않은 accountSeq 값입니다.', code: 'BAD_REQUEST' });
    return;
  }
  credentialsStore.setAccountSeq(seq);
  res.json({ account_seq: seq });
});

accountRouter.get('/holdings', async (req, res) => {
  const rawSeq = req.query.account_seq;
  const seq = typeof rawSeq === 'string' && /^\d+$/.test(rawSeq) ? Number(rawSeq) : undefined;
  const holdings = await tossClient.getHoldings(seq);
  res.json(holdings);
});

accountRouter.get('/commissions', async (req, res) => {
  const rawSeq = req.query.account_seq;
  const seq = typeof rawSeq === 'string' && /^\d+$/.test(rawSeq) ? Number(rawSeq) : undefined;
  const commissions = await tossClient.getCommissions(seq);
  res.json(commissions);
});
