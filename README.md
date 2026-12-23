# 토스증권 What-If 수익률 시뮬레이터

국내(KOSPI/KOSDAQ) 및 미국(NASDAQ/NYSE/AMEX) 주식의 과거 차트를 **토스증권 공식 Open API**(`openapi.tossinvest.com`)로 불러와, 특정 시점에 가상 매도·매수했을 때 수익률과 원금 회복 조건이 어떻게 달라지는지 시뮬레이션하는 웹앱입니다.

향후 **Desktop 앱(Tauri / Electron)** 및 **Android 앱(Capacitor)**으로 프론트엔드 코드를 그대로 재사용할 수 있도록 **TypeScript Monorepo** 구조로 설계되었습니다.

---

## 프로젝트 구조

```text
stock_trading_simulator/
├── packages/
│   └── shared/      # 순수 TypeScript 도메인 타입 + What-If 시뮬레이션 엔진 + 포매터 (Node/DOM 의존성 0)
├── backend/         # TypeScript + Express + Zod (토스증권 공식 Open API 프록시, OAuth2, 캔들 페이지네이션)
├── frontend/        # React.js + Vite + TypeScript + Tailwind CSS + TradingView Lightweight Charts
├── .env.example     # 토스증권 Open API 키 템플릿
└── package.json     # npm workspaces 루트
```

### Desktop / Android 재사용 설계 포인트
- **`@toss-sim/shared`**: Node나 브라우저 DOM에 의존하지 않는 순수 TypeScript 패키지로, 백엔드·웹·Desktop·Android(Capacitor / React Native)에서 동일한 시뮬레이션 계산 로직을 그대로 공유합니다.
- **플랫폼 독립 API 클라이언트 (`frontend/src/services/apiClient.ts`)**: `VITE_API_BASE_URL` 환경변수 또는 `setApiBaseUrl()`로 Tauri/Electron/Capacitor 빌드 시 백엔드 주소를 자유롭게 지정할 수 있으며, 백엔드 CORS에 `tauri://localhost`, `capacitor://localhost`가 이미 허용되어 있습니다.

---

## 시작하기

### 1. 의존성 설치
```powershell
npm.cmd install
```

### 2. 토스증권 공식 Open API 키 준비
1. 토스증권 PC 웹(WTS) **설정 → Open API**에서 `Client ID`와 `Client Secret`을 발급받습니다.
2. 같은 메뉴에서 **현재 사용 중인 공인 IP를 허용 IP로 등록**합니다 (미등록 시 403 오류 발생).
3. `.env.example`을 `.env`로 복사해 키를 미리 입력하거나, 웹앱 실행 후 우측 상단 **[토스 API 연결]** 버튼에서 직접 입력할 수 있습니다.

### 3. 개발 서버 실행 (백엔드 + 프론트엔드 동시 실행)
```powershell
npm.cmd run dev
```
- 프론트엔드: http://localhost:5173
- 백엔드 API: http://127.0.0.1:8000

### 4. 테스트 및 프로덕션 빌드
```powershell
npm.cmd test
npm.cmd run build
```

---

## 주요 기능
- **토스증권 공식 Open API 연동**: OAuth 2.0 자동 토큰 발급/갱신, 국내·미국 종목 검색, 다년간 일봉 캔들 자동 페이지네이션, 실시간 환율, 내 실제 보유종목(평단가·수량) 및 실제 수수료율 원클릭 연동
- **차트 클릭 가상 매매 (What-If)**: 캔들 차트에서 원하는 날짜를 클릭해 매도/매수(종가·시가·고가·저가·직접입력, 비율/현금 재매수/물타기 프리셋) 추가
- **그냥 보유(Buy & Hold) vs 가상 매매 비교**: 수익률 변화(`%p`), 손익 개선액, 원금 회복 필요 상승률, 기간별 수익률 추이 비교 차트
- **수수료 · 세금 · 환율 반영**: 국내 매매수수료·증권거래세(기본 0.15%), 미국 수수료·SEC Fee·해외주식 양도소득세(22%, 연간 250만원 공제 추정) 및 USD/KRW 원화 환산 토글 지원
