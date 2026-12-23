import { Router } from 'express';
import { z } from 'zod';
import type { AuthStatus } from '@toss-sim/shared';
import { credentialsStore } from '../config.js';
import { TossAPIError, tossClient } from '../tossClient.js';

export const authRouter = Router();

authRouter.get('/public-ip', async (_req, res) => {
  try {
    const resp = await fetch('https://api4.ipify.org?format=json', {
      signal: AbortSignal.timeout(5000),
    });
    if (!resp.ok) {
      res.status(502).json({ ip: null, error: '공인 IP를 조회하지 못했습니다.' });
      return;
    }
    const data = (await resp.json()) as { ip?: string };
    res.json({ ip: data.ip ?? null });
  } catch {
    res.status(502).json({ ip: null, error: '공인 IP를 조회하지 못했습니다.' });
  }
});

const connectSchema = z.object({
  client_id: z.string().trim().min(1, 'Client ID를 입력해 주세요.'),
  client_secret: z.string().trim().min(1, 'Client Secret을 입력해 주세요.'),
  account_seq: z.number().int().nullable().optional(),
  persist_env: z.boolean().optional().default(false),
});

authRouter.get('/status', async (_req, res) => {
  if (!credentialsStore.isConfigured) {
    const status: AuthStatus = {
      connected: false,
      configured: false,
      message: '토스증권 Open API 키를 설정해 주세요.',
    };
    res.json(status);
    return;
  }

  const rem = tossClient.tokenRemainingSeconds();
  if (rem && rem > 0) {
    const status: AuthStatus = {
      connected: true,
      configured: true,
      masked_client_id: credentialsStore.maskedClientId(),
      account_seq: credentialsStore.accountSeq,
      token_expires_in: rem,
      message: '토스증권 Open API에 연결되었습니다.',
    };
    res.json(status);
    return;
  }

  try {
    await tossClient.getAccessToken();
    const status: AuthStatus = {
      connected: true,
      configured: true,
      masked_client_id: credentialsStore.maskedClientId(),
      account_seq: credentialsStore.accountSeq,
      token_expires_in: tossClient.tokenRemainingSeconds(),
      message: '토스증권 Open API에 연결되었습니다.',
    };
    res.json(status);
  } catch (err) {
    const message =
      err instanceof TossAPIError ? err.message : '토스증권 Open API 연결에 실패했습니다.';
    const status: AuthStatus = {
      connected: false,
      configured: true,
      masked_client_id: credentialsStore.maskedClientId(),
      account_seq: credentialsStore.accountSeq,
      message,
    };
    res.json(status);
  }
});

authRouter.post('/connect', async (req, res) => {
  const parsed = connectSchema.parse(req.body);

  const prevId = credentialsStore.clientId;
  const prevSecret = credentialsStore.clientSecret;
  const prevSeq = credentialsStore.accountSeq;

  credentialsStore.update({
    clientId: parsed.client_id,
    clientSecret: parsed.client_secret,
    accountSeq: parsed.account_seq ?? null,
    persistEnv: false,
  });
  tossClient.invalidateToken();

  try {
    await tossClient.getAccessToken(true);
  } catch (err) {
    credentialsStore.clientId = prevId;
    credentialsStore.clientSecret = prevSecret;
    credentialsStore.accountSeq = prevSeq;
    tossClient.invalidateToken();
    throw err;
  }

  // Try auto-selecting first BROKERAGE account
  if (credentialsStore.accountSeq === null) {
    try {
      const accounts = await tossClient.getAccounts();
      if (accounts.length > 0) {
        const brokerage = accounts.find((a) => a.account_type === 'BROKERAGE') ?? accounts[0];
        credentialsStore.setAccountSeq(brokerage.account_seq);
      }
    } catch {
      // Account permission might not be enabled on this API key; continue cleanly
    }
  }

  if (parsed.persist_env) {
    credentialsStore.update({
      clientId: parsed.client_id,
      clientSecret: parsed.client_secret,
      accountSeq: credentialsStore.accountSeq,
      persistEnv: true,
    });
  }

  const status: AuthStatus = {
    connected: true,
    configured: true,
    masked_client_id: credentialsStore.maskedClientId(),
    account_seq: credentialsStore.accountSeq,
    token_expires_in: tossClient.tokenRemainingSeconds(),
    message: '토스증권 Open API 인증에 성공했습니다.',
  };
  res.json(status);
});

authRouter.post('/disconnect', (_req, res) => {
  credentialsStore.clear();
  tossClient.invalidateToken();
  const status: AuthStatus = {
    connected: false,
    configured: false,
    message: '토스증권 Open API 연결이 해제되었습니다.',
  };
  res.json(status);
});
