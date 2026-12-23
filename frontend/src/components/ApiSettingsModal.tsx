import { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  KeyRound,
  LogOut,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { AccountItem, AuthStatus } from '@toss-sim/shared';
import { api } from '../services/apiClient';

interface ApiSettingsModalProps {
  open: boolean;
  authStatus: AuthStatus | null;
  onClose: () => void;
  onConnected: (status: AuthStatus) => void;
  onDisconnected: (status: AuthStatus) => void;
}

export function ApiSettingsModal({
  open,
  authStatus,
  onClose,
  onConnected,
  onDisconnected,
}: ApiSettingsModalProps) {
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [persistEnv, setPersistEnv] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<AccountItem[]>([]);
  const [selectedSeq, setSelectedSeq] = useState<number | null>(
    authStatus?.account_seq ?? null,
  );
  const [publicIp, setPublicIp] = useState<string | null>(null);
  const [copiedIp, setCopiedIp] = useState(false);

  useEffect(() => {
    if (!open) return;
    api
      .getPublicIp()
      .then((res) => setPublicIp(res.ip))
      .catch(() => setPublicIp(null));
  }, [open]);

  useEffect(() => {
    if (open && authStatus?.connected) {
      api
        .getAccounts()
        .then((list) => {
          setAccounts(list);
          if (authStatus.account_seq) {
            setSelectedSeq(authStatus.account_seq);
          } else if (list[0]) {
            setSelectedSeq(list[0].account_seq);
          }
        })
        .catch(() => {
          setAccounts([]);
        });
    }
  }, [open, authStatus?.connected, authStatus?.account_seq]);

  if (!open) return null;

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const status = await api.connectToss({
        client_id: clientId.trim(),
        client_secret: clientSecret.trim(),
        persist_env: persistEnv,
      });
      setClientSecret('');
      onConnected(status);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '연결에 실패했습니다.');
    } finally {
      setLoading(false);
    }
  };

  const handleDisconnect = async () => {
    setLoading(true);
    setError(null);
    try {
      const status = await api.disconnectToss();
      setAccounts([]);
      onDisconnected(status);
    } catch (err) {
      setError(err instanceof Error ? err.message : '연결 해제 실패');
    } finally {
      setLoading(false);
    }
  };

  const handleAccountSelect = async (seq: number) => {
    setSelectedSeq(seq);
    try {
      await api.selectAccount(seq);
      const updated = await api.getAuthStatus();
      onConnected(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : '계좌 선택 실패');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#191F28]/45 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl border border-[#E5E8EB] bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#E5E8EB] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E8F3FF] text-[#3182F6]">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#191F28]">
                토스증권 공식 Open API 연결
              </h2>
              <p className="text-xs text-[#6B7684]">
                OAuth 2.0 Client Credentials (openapi.tossinvest.com)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#6B7684] hover:bg-[#F2F4F6] hover:text-[#191F28]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 px-6 py-5">
          {authStatus?.connected && (
            <div className="rounded-xl border border-[#B7EBCE] bg-[#F2FBF6] p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#057A55]">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>토스증권 Open API 정상 연결 중</span>
                </div>
                <button
                  type="button"
                  onClick={handleDisconnect}
                  disabled={loading}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E5E8EB] bg-white px-2.5 py-1 text-xs font-medium text-[#4E5968] hover:bg-[#F9FAFB]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  연결 해제
                </button>
              </div>
              <p className="mt-1.5 text-xs text-[#4E5968] tabular-nums">
                Client ID: {authStatus.masked_client_id || '-'}
                {authStatus.token_expires_in
                  ? ` · 토큰 잔여 ${Math.floor(authStatus.token_expires_in / 3600)}시간`
                  : ''}
              </p>

              {accounts.length > 0 && (
                <div className="mt-3 border-t border-[#D1F2E1] pt-3">
                  <label className="block text-xs font-semibold text-[#333D4B]">
                    연동 계좌 (보유종목·수수료 조회용)
                  </label>
                  <select
                    value={selectedSeq ?? ''}
                    onChange={(e) => handleAccountSelect(Number(e.target.value))}
                    className="mt-1.5 w-full rounded-xl border border-[#D1D6DB] bg-white px-3 py-2 text-xs font-medium text-[#191F28]"
                  >
                    {accounts.map((acc) => (
                      <option key={acc.account_seq} value={acc.account_seq}>
                        {acc.account_no} ({acc.account_type})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          <div className="rounded-xl bg-[#F9FAFB] p-3.5 text-xs leading-relaxed text-[#4E5968]">
            <p className="font-semibold text-[#191F28]">발급 및 사전 준비 안내</p>
            <ol className="mt-1.5 list-decimal space-y-1 pl-4">
              <li>
                토스증권 PC 웹(WTS) <strong>설정 → Open API</strong>에서 Client ID와 Client
                Secret을 발급받습니다.
              </li>
              <li>
                같은 메뉴에서 <strong>현재 PC의 공인 IP를 허용 IP로 등록</strong>해야 403 오류
                없이 정상 조회됩니다.
              </li>
            </ol>
            {publicIp && (
              <div className="mt-2.5 flex items-center justify-between rounded-lg border border-[#D1E3FF] bg-white px-3 py-2">
                <div className="text-xs">
                  <span className="text-[#6B7684]">등록할 현재 공인 IP (IPv4): </span>
                  <strong className="font-mono text-[#191F28]">{publicIp}</strong>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(publicIp);
                    setCopiedIp(true);
                    setTimeout(() => setCopiedIp(false), 1800);
                  }}
                  className="inline-flex items-center gap-1 rounded-md bg-[#E8F3FF] px-2 py-1 text-[11px] font-semibold text-[#1B64DA] hover:bg-[#D4E8FF]"
                >
                  {copiedIp ? (
                    <>
                      <Check className="h-3 w-3" />
                      복사됨
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      복사
                    </>
                  )}
                </button>
              </div>
            )}
            <a
              href="https://developers.tossinvest.com/docs"
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex items-center gap-1 font-semibold text-[#3182F6] hover:underline"
            >
              토스증권 Open API 공식 문서 보기
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>

          <form onSubmit={handleConnect} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-[#333D4B]">
                Client ID
              </label>
              <input
                type="text"
                required
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                placeholder="예: tsck_live_..."
                className="mt-1 w-full rounded-xl border border-[#D1D6DB] px-3.5 py-2.5 text-sm text-[#191F28] outline-none transition focus:border-[#3182F6] focus:ring-2 focus:ring-[#3182F6]/20"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#333D4B]">
                Client Secret
              </label>
              <input
                type="password"
                required
                value={clientSecret}
                onChange={(e) => setClientSecret(e.target.value)}
                placeholder="발급받은 Secret Key 입력"
                className="mt-1 w-full rounded-xl border border-[#D1D6DB] px-3.5 py-2.5 text-sm text-[#191F28] outline-none transition focus:border-[#3182F6] focus:ring-2 focus:ring-[#3182F6]/20"
              />
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs text-[#4E5968]">
              <input
                type="checkbox"
                checked={persistEnv}
                onChange={(e) => setPersistEnv(e.target.checked)}
                className="h-4 w-4 rounded border-[#D1D6DB] accent-[#3182F6]"
              />
              <span>로컬 .env 파일에 저장하여 다음 실행 시 자동 연결 (Git 제외됨)</span>
            </label>

            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-[#FFD1D6] bg-[#FFF5F6] p-3 text-xs text-[#D92D20]">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-[#E5E8EB] px-4 py-2.5 text-sm font-semibold text-[#4E5968] hover:bg-[#F9FAFB]"
              >
                닫기
              </button>
              <button
                type="submit"
                disabled={loading}
                className="rounded-xl bg-[#3182F6] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1B64DA] disabled:opacity-50"
              >
                {loading ? '토스증권 인증 중...' : '연결 및 토큰 발급'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
