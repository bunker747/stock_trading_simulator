# Oracle Cloud (OCI Always Free) 백엔드 배포 가이드

토스증권 공식 Open API는 **사전 등록된 고정 IPv4**에서만 호출할 수 있습니다.  
Oracle Cloud Always Free(서울 리전)에 이 백엔드를 올려두면 **고정 공인 IPv4 1개**만 토스증권에 등록해 두고 **웹·Desktop·Android(5G/Wi-Fi 무관)** 어디서나 접속할 수 있습니다.

---

## 1단계: Oracle Cloud VM 및 고정 IPv4 생성

1. [Oracle Cloud](https://www.oracle.com/cloud/free/) 가입 시 **Home Region을 `Korea Central (Seoul)`**로 선택합니다.
2. **Compute → Instances → Create Instance**:
   - **Image**: Ubuntu 24.04 Minimal (또는 Ubuntu 22.04)
   - **Shape**: Always Free Eligible (`VM.Standard.E2.1.Micro` AMD 또는 `VM.Standard.A1.Flex` ARM)
   - **SSH Key**: 키 다운로드(보관 필수)
3. **고정 공인 IPv4(Reserved Public IP) 할당** (재부팅해도 IP 고정):
   - **Networking → IP management → Reserved public IPs → Reserve public IP address** (무료)
   - 생성한 인스턴스의 **Attached VNICs → IPv4 Addresses → Edit**에서 기존 Ephemeral IP를 해제하고 방금 만든 **Reserved Public IP**로 교체합니다.
4. **방화벽(Security List) 포트 오픈**:
   - 인스턴스 Subnet → Security List → Ingress Rules 추가:
     - HTTPS 사용 시: TCP `80`, `443` (`0.0.0.0/0`)
     - 테스트용 직접 접속 시: TCP `8000` (`0.0.0.0/0`) *(실운영은 HTTPS 443만 여는 것을 권장)*

---

## 2단계: 토스증권 허용 IP 등록

1. 토스증권 PC 웹(WTS) **설정 → Open API → 허용 IP 관리**로 이동합니다.
2. 위 1단계에서 발급받은 **Oracle Cloud Reserved Public IPv4**를 등록합니다.

---

## 3단계: 서버 접속 및 Docker 설치 (Ubuntu)

```bash
ssh -i <내_SSH_키>.key ubuntu@<OCI_고정_IP>

# Docker & Docker Compose 설치
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER
newgrp docker

# Ubuntu 내부 방화벽(iptables)에서 80/443 허용 (OCI Ubuntu 이미지 기본 규칙 주의)
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
sudo netfilter-persistent save || true
```

---

## 4단계: 프로젝트 배포 및 보안 설정 (`.env`)

```bash
git clone <내_레포지토리_URL> stock_trading_simulator
cd stock_trading_simulator
cp .env.example .env
nano .env
```

`.env` 파일에 아래 값을 입력합니다:

```dotenv
TOSS_CLIENT_ID=tsck_live_...
TOSS_CLIENT_SECRET=s_...
TOSS_ACCOUNT_SEQ=

HOST=0.0.0.0
PORT=8000

# [필수] 본인만 아는 강력한 비밀번호 (외부 무단 호출 차단!)
APP_ACCESS_KEY=여기에_긴_개인_비밀번호_입력

# 웹 프론트엔드를 올릴 도메인 (예: Cloudflare Pages / Vercel 주소)
CORS_ORIGINS=https://my-stock-sim.pages.dev
```

---

## 5단계: 자동 HTTPS(Caddy)와 함께 실행

무료 도메인(예: [DuckDNS](https://www.duckdns.org) 또는 `<OCI_고정_IP>.nip.io`)을 준비한 뒤:

```bash
cp Caddyfile.example Caddyfile
nano Caddyfile   # 도메인 입력 후 저장

docker compose --profile https up -d --build
```

정상 실행 확인:

```bash
curl https://<내_도메인>/api/health
# {"status":"ok","runtime":"typescript-express","auth_protected":true}
```

---

## 6단계: 프론트엔드(웹 / Desktop / Android) 연결

- **웹 (Cloudflare Pages / Vercel 무료 배포)**:
  - Root Directory: `frontend` (또는 monorepo 루트에서 `npm run build` 후 `frontend/dist` 배포)
  - 환경변수: `VITE_API_BASE_URL=https://<내_도메인>`
- **접속 시**:
  - 처음 접속하면 **개인 백엔드 서버 잠금 화면**이 뜨고, `.env`에 설정한 `APP_ACCESS_KEY`를 입력하면 바로 토스증권 시뮬레이터를 사용할 수 있습니다.
