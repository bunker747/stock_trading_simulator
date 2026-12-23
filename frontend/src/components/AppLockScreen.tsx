import { useState } from 'react';
import { Lock, Server, ShieldAlert } from 'lucide-react';
import {
  api,
  getApiBaseUrl,
  setApiBaseUrl,
  setAppAccessKey,
} from '../services/apiClient';

interface AppLockScreenProps {
  onUnlocked: () => void;
}

export function AppLockScreen({ onUnlocked }: AppLockScreenProps) {
  const [password, setPassword] = useState('');
  const [serverUrl, setServerUrl] = useState(getApiBaseUrl());
  const [showServerInput, setShowServerInput] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      setApiBaseUrl(serverUrl);
      setAppAccessKey(password);
      const check = await api.checkAccess();
      if (!check.valid) {
        setAppAccessKey('');
        setError('접속 비밀번호가 올바르지 않습니다.');
        return;
      }
      onUnlocked();
    } catch (err) {
      setAppAccessKey('');
      setError(
        err instanceof Error
          ? err.message
          : '백엔드 서버에 연결할 수 없습니다. 주소를 확인해 주세요.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F2F4F6] p-4">
      <div className="w-full max-w-md rounded-2xl border border-[#E5E8EB] bg-white p-6 shadow-lg sm:p-8">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E8F3FF] text-[#3182F6]">
          <Lock className="h-6 w-6" />
        </div>

        <h1 className="mt-4 text-center text-xl font-bold text-[#191F28]">
          개인 백엔드 서버 잠금 해제
        </h1>
        <p className="mt-1.5 text-center text-xs leading-relaxed text-[#6B7684]">
          외부 클라우드 서버에 설정된 <code className="font-mono">APP_ACCESS_KEY</code>를 입력해
          토스증권 시뮬레이터에 접속합니다.
        </p>

        <form onSubmit={handleUnlock} className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#333D4B]">
              접속 비밀번호 (APP_ACCESS_KEY)
            </label>
            <input
              type="password"
              required
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="서버 .env에 설정한 비밀번호 입력"
              className="mt-1.5 w-full rounded-xl border border-[#D1D6DB] px-3.5 py-2.5 text-sm text-[#191F28] outline-none transition focus:border-[#3182F6] focus:ring-2 focus:ring-[#3182F6]/20"
            />
          </div>

          <div>
            <button
              type="button"
              onClick={() => setShowServerInput((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#6B7684] hover:text-[#191F28]"
            >
              <Server className="h-3.5 w-3.5" />
              {showServerInput ? '백엔드 주소 설정 접기' : '백엔드 서버 주소 변경 (선택)'}
            </button>

            {showServerInput && (
              <div className="mt-2">
                <input
                  type="url"
                  value={serverUrl}
                  onChange={(e) => setServerUrl(e.target.value)}
                  placeholder="예: https://api.my-domain.com (비우면 기본값)"
                  className="w-full rounded-xl border border-[#D1D6DB] px-3 py-2 text-xs text-[#191F28] outline-none focus:border-[#3182F6]"
                />
              </div>
            )}
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-[#FFD1D6] bg-[#FFF5F6] p-3 text-xs text-[#D92D20]">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-[#3182F6] py-3 text-sm font-bold text-white transition hover:bg-[#1B64DA] disabled:opacity-50"
          >
            {loading ? '확인 중...' : '잠금 해제'}
          </button>
        </form>
      </div>
    </div>
  );
}
