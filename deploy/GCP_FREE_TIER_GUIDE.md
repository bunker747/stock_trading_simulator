# Google Cloud (GCP Always Free `e2-micro`) 백엔드 배포 가이드

GCP Always Free `e2-micro`는 재고 부족(`Out of capacity`) 없이 즉시 생성되며, 아래 무료 조건을 정확히 지키면 **VM + 고정 외부 IPv4**를 영구 무료(\$0)로 사용할 수 있습니다.

---

## 1단계: GCP 무료 조건 체크리스트 (VM 생성 시 필수 확인!)

[Google Cloud Console](https://console.cloud.google.com/) → **Compute Engine → VM 인스턴스 → 인스턴스 만들기**에서 아래 항목을 **정확히** 설정하세요. *(오른쪽 월 예상 요금이 유료로 표시되더라도 아래 조건이면 실제 청구 시 Always Free 크레딧으로 자동 상계됩니다.)*

| 항목 | 반드시 선택해야 할 값 | 주의 (과금 함정) |
| --- | --- | --- |
| **리전 (Region)** | **`us-west1 (오리건)`** *(한국에서 가장 빠름)* | 서울/도쿄 선택 시 유료! (`us-west1`, `us-central1`, `us-east1`만 무료) |
| **머신 유형 (Machine type)** | 시리즈 **`E2`** → **`e2-micro`** (vCPU 2 공유, 메모리 1GB) | 다른 유형 선택 시 유료 |
| **부팅 디스크 (OS / 스토리지)** | OS: **Ubuntu 24.04 LTS (x86/64)**<br>유형: **`표준 영구 디스크 (Standard persistent disk)`**<br>크기: **`30 GB` 이하** (권장 `20 GB`) | **가장 흔한 함정!** 기본값인 `균형 있는 영구 디스크(Balanced)`는 유료이므로 반드시 **표준(Standard)**으로 변경! |
| **방화벽 (Firewall)** | ✅ **HTTP 트래픽 허용** · ✅ **HTTPS 트래픽 허용** | Caddy 자동 HTTPS(80/443)에 필요 |
| **네트워킹 → 네트워크 서비스 등급** | **`표준 (Standard)`** 권장 | 고급(Premium)보다 트래픽 비용 안전 |
| **외부 IPv4 주소 (고정 IP)** | `네트워크 인터페이스` → `외부 IPv4 주소` → **고정 외부 IP 주소 예약** | 실행 중인 무료 `e2-micro`에 연결된 고정 IPv4는 무료! *(단, VM을 중지/삭제할 경우 고정 IP도 함께 해제해야 유휴 과금 방지)* |
| **관측 가능성 (Observability)** | Ops Agent 설치 체크 해제 | 1GB RAM 절약 |

> **안전장치:** **결제(Billing) → 예산 및 알림**에서 월 **`1달러(또는 1,000원)`** 예산 알림을 설정해 두면 실수로 유료 옵션을 켰을 때 즉시 이메일로 알 수 있습니다.

---

## 2단계: 토스증권 허용 IP 등록

1. VM이 생성되면 목록의 **외부 IP (External IP)**를 복사합니다.
2. 토스증권 PC 웹(WTS) **설정 → Open API → 허용 IP 관리**에 해당 IPv4 주소를 등록합니다.

---

## 3단계: 브라우저 SSH 접속 + Swap 2GB 추가 + Docker 설치

GCP 콘솔의 VM 목록 우측 **`SSH`** 버튼을 클릭해 터미널을 연 뒤 아래 명령을 순서대로 붙여넣으세요.

```bash
# 1) e2-micro(1GB RAM)에서 빌드 중 메모리 부족 방지를 위한 2GB Swap 추가
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

# 2) Docker & Docker Compose 설치
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER
newgrp docker
```

---

## 4단계: 프로젝트 배포 및 `.env` 설정

```bash
git clone <내_레포지토리_URL> stock_trading_simulator
cd stock_trading_simulator
cp .env.example .env
nano .env
```

`.env` 파일 내용 입력 (`Ctrl+O` 저장 → `Enter` → `Ctrl+X` 종료):

```dotenv
TOSS_CLIENT_ID=tsck_live_...
TOSS_CLIENT_SECRET=s_...
TOSS_ACCOUNT_SEQ=

HOST=0.0.0.0
PORT=8000

# [필수] 본인만 아는 긴 접속 비밀번호
APP_ACCESS_KEY=여기에_강력한_비밀번호_입력

# 웹 프론트엔드 도메인 (예: Cloudflare Pages / Vercel 주소)
CORS_ORIGINS=https://my-stock-sim.pages.dev
```

---

## 5단계: 자동 HTTPS(Caddy) 실행

무료 도메인([DuckDNS](https://www.duckdns.org) 또는 `<VM_외부_IP>.nip.io`)을 준비한 뒤:

```bash
cp Caddyfile.example Caddyfile
nano Caddyfile
```

예시 (`<VM_외부_IP>`를 실제 외부 IP로 변경):
```caddy
34.123.45.67.nip.io {
    reverse_proxy backend:8000
}
```

실행 및 확인:
```bash
docker compose --profile https up -d --build

# 정상 동작 확인
curl https://34.123.45.67.nip.io/api/health
# {"status":"ok","runtime":"typescript-express","auth_protected":true}
```

---

## 6단계: 프론트엔드 연결 (웹 / Desktop / Android)

- **Cloudflare Pages / Vercel (무료 웹 호스팅)** 배포 시 환경변수:
  - `VITE_API_BASE_URL=https://34.123.45.67.nip.io`
- 브라우저/앱에서 접속하면 **잠금 화면**이 나타나며 `.env`에 설정한 `APP_ACCESS_KEY`를 입력하면 바로 사용할 수 있습니다.
