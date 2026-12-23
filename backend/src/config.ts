import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const PROJECT_ROOT = path.resolve(__dirname, '../..');
export const ENV_FILE = path.join(PROJECT_ROOT, '.env');

if (fs.existsSync(ENV_FILE)) {
  dotenv.config({ path: ENV_FILE });
}

function upsertEnvKeys(entries: Record<string, string>): void {
  let content = fs.existsSync(ENV_FILE) ? fs.readFileSync(ENV_FILE, 'utf-8') : '';
  const lines = content.length > 0 ? content.split(/\r?\n/) : [];

  for (const [key, value] of Object.entries(entries)) {
    const safeVal = value.includes(' ') || value.includes('#') ? `"${value}"` : value;
    const idx = lines.findIndex((l) => l.startsWith(`${key}=`));
    if (idx >= 0) {
      lines[idx] = `${key}=${safeVal}`;
    } else {
      lines.push(`${key}=${safeVal}`);
    }
  }

  fs.writeFileSync(ENV_FILE, lines.join('\n').trimEnd() + '\n', 'utf-8');
}

export class TossCredentialsStore {
  baseUrl: string;
  clientId: string | null;
  clientSecret: string | null;
  accountSeq: number | null;
  host: string;
  port: number;
  appAccessKey: string | null;
  corsOrigins: string[];

  constructor() {
    this.baseUrl = (process.env.TOSS_API_BASE_URL || 'https://openapi.tossinvest.com').replace(/\/+$/, '');
    this.clientId = process.env.TOSS_CLIENT_ID?.trim() || null;
    this.clientSecret = process.env.TOSS_CLIENT_SECRET?.trim() || null;
    const rawSeq = process.env.TOSS_ACCOUNT_SEQ?.trim();
    this.accountSeq = rawSeq && /^\d+$/.test(rawSeq) ? Number(rawSeq) : null;
    this.host = process.env.HOST?.trim() || '127.0.0.1';
    this.port = Number(process.env.PORT || 8000);
    this.appAccessKey = process.env.APP_ACCESS_KEY?.trim() || null;
    this.corsOrigins = (process.env.CORS_ORIGINS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }

  get isConfigured(): boolean {
    return Boolean(this.clientId && this.clientSecret);
  }

  update(params: {
    clientId: string;
    clientSecret: string;
    accountSeq?: number | null;
    persistEnv?: boolean;
  }): void {
    this.clientId = params.clientId.trim();
    this.clientSecret = params.clientSecret.trim();
    if (params.accountSeq !== undefined) {
      this.accountSeq = params.accountSeq;
    }

    if (params.persistEnv) {
      const entries: Record<string, string> = {
        TOSS_CLIENT_ID: this.clientId,
        TOSS_CLIENT_SECRET: this.clientSecret,
      };
      if (this.accountSeq !== null) {
        entries.TOSS_ACCOUNT_SEQ = String(this.accountSeq);
      }
      upsertEnvKeys(entries);
    }
  }

  setAccountSeq(accountSeq: number | null): void {
    this.accountSeq = accountSeq;
  }

  clear(): void {
    this.clientId = null;
    this.clientSecret = null;
    this.accountSeq = null;
  }

  maskedClientId(): string | null {
    if (!this.clientId) return null;
    if (this.clientId.length <= 10) return `${this.clientId.slice(0, 3)}***`;
    return `${this.clientId.slice(0, 8)}...${this.clientId.slice(-4)}`;
  }
}

export const credentialsStore = new TossCredentialsStore();
