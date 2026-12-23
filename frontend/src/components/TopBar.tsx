import { Activity, KeyRound, Lock, RefreshCw, ShieldCheck, ShieldAlert } from 'lucide-react';
import type { AuthStatus, Currency } from '@toss-sim/shared';

interface TopBarProps {
  authStatus: AuthStatus | null;
  accessProtected?: boolean;
  activeSymbol?: string;
  activeName?: string | null;
  activeMarket?: string | null;
  activeCurrency?: Currency;
  displayInKrw: boolean;
  onToggleDisplayKrw: (inKrw: boolean) => void;
  onOpenApiSettings: () => void;
  onRefreshAuth: () => void;
  onLockApp?: () => void;
}

export function TopBar({
  authStatus,
  accessProtected = false,
  activeSymbol,
  activeName,
  activeMarket,
  activeCurrency,
  displayInKrw,
  onToggleDisplayKrw,
  onOpenApiSettings,
  onRefreshAuth,
  onLockApp,
}: TopBarProps) {
  const connected = authStatus?.connected ?? false;

  return (
    <header className="sticky top-0 z-30 border-b border-[#E5E8EB] bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#3182F6] text-white shadow-sm">
            <Activity className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-base font-bold tracking-tight text-[#191F28] sm:text-lg">
                토스증권 What-If 시뮬레이터
              </h1>
              <span className="hidden rounded-md bg-[#E8F3FF] px-2 py-0.5 text-[11px] font-semibold text-[#1B64DA] sm:inline-block">
                Official Open API
              </span>
            </div>
            <p className="hidden truncate text-xs text-[#6B7684] sm:block">
              과거 차트에서 매도·매수 시점을 직접 클릭해 수익률 변화를 시뮬레이션합니다
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          {activeSymbol && (
            <div className="hidden items-center gap-2 rounded-xl border border-[#E5E8EB] bg-[#F9FAFB] px-3 py-1.5 md:flex">
              <span className="text-sm font-bold text-[#191F28]">{activeName || activeSymbol}</span>
              <span className="text-xs font-medium text-[#6B7684]">{activeSymbol}</span>
              {activeMarket && (
                <span className="rounded bg-[#E5E8EB] px-1.5 py-0.5 text-[10px] font-semibold text-[#4E5968]">
                  {activeMarket}
                </span>
              )}
            </div>
          )}

          {activeCurrency === 'USD' && (
            <div className="flex rounded-xl border border-[#E5E8EB] bg-[#F2F4F6] p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => onToggleDisplayKrw(false)}
                className={`rounded-lg px-2.5 py-1 transition ${
                  !displayInKrw
                    ? 'bg-white text-[#191F28] shadow-xs'
                    : 'text-[#6B7684] hover:text-[#191F28]'
                }`}
              >
                USD ($)
              </button>
              <button
                type="button"
                onClick={() => onToggleDisplayKrw(true)}
                className={`rounded-lg px-2.5 py-1 transition ${
                  displayInKrw
                    ? 'bg-white text-[#191F28] shadow-xs'
                    : 'text-[#6B7684] hover:text-[#191F28]'
                }`}
              >
                원화 환산 (₩)
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onRefreshAuth}
            title="연결 상태 새로고침"
            className="hidden rounded-xl border border-[#E5E8EB] p-2 text-[#6B7684] transition hover:bg-[#F2F4F6] hover:text-[#191F28] sm:inline-flex"
          >
            <RefreshCw className="h-4 w-4" />
          </button>

          {accessProtected && onLockApp && (
            <button
              type="button"
              onClick={onLockApp}
              title="앱 잠금 (로그아웃)"
              className="rounded-xl border border-[#E5E8EB] p-2 text-[#6B7684] transition hover:bg-[#FFF5F6] hover:text-[#D92D20]"
            >
              <Lock className="h-4 w-4" />
            </button>
          )}

          <button
            type="button"
            onClick={onOpenApiSettings}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
              connected
                ? 'border border-[#D1F2E1] bg-[#EBFBF2] text-[#057A55] hover:bg-[#DEF7EA]'
                : 'bg-[#3182F6] text-white shadow-xs hover:bg-[#1B64DA]'
            }`}
          >
            {connected ? (
              <>
                <ShieldCheck className="h-4 w-4" />
                <span className="hidden sm:inline">토스 API 연결됨</span>
                <span className="sm:hidden">연결됨</span>
              </>
            ) : (
              <>
                {authStatus?.configured ? (
                  <ShieldAlert className="h-4 w-4" />
                ) : (
                  <KeyRound className="h-4 w-4" />
                )}
                <span>토스 API 연결</span>
              </>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
