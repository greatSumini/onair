// 서버·워커·CLI가 읽는 환경값. 개발 기본값이 여기 있어 .env 없이도 돈다.
// 프로덕션에서는 R2와 D1 Gateway 설정이 없으면 로컬로 떨어지지 않고 즉시 실패(fail-closed)한다.

export interface Env {
  linkSecret: string;
  sessionSecret: string;
  appOrigin: string;
  livekit: { url: string; apiKey: string; apiSecret: string };
  storage:
    | { kind: 'local'; dir: string }
    | { kind: 'r2'; accountId: string; accessKeyId: string; secretAccessKey: string; bucket: string };
  db:
    | { kind: 'sqlite'; file: string }
    | { kind: 'd1-gateway'; url: string; token: string };
  google: {
    clientId: string;
    clientSecret: string;
    redirectUri: string;
  };
  adminGoogleSubs: string[];
  adminEmails: string[];
  devLogin: {
    enabled: boolean;
    secret: string | null;
  };
  beta: {
    monthlyEpisodeLimit: number;
    maxParticipants: number;
    livekitTokenTtl: string;
    resultRetentionDays: number;
  };
  transcript: {
    /** AssemblyAI 키. 없으면 실시간 전사를 끈다 */
    assemblyAiKey: string | null;
    /** 'admins'면 운영자가 소유한 회차에서만 켠다(공개 전 검증용), 'all'이면 모두 */
    access: 'admins' | 'all';
    monthlyLimitSec: number;
    /** 회의 후 요약에 쓰는 Claude 키. 없으면 요약 없이 대본만 알린다 */
    anthropicKey: string | null;
    summaryModel: string;
  };
  mail: {
    /** Resend 키. 없으면 메일을 건너뛴다 */
    resendApiKey: string | null;
    from: string;
    replyTo: string | null;
  };
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`환경값 ${name}이 없습니다`);
  return value;
}

function csv(name: string): string[] {
  return (process.env[name] ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function positiveInt(name: string, fallback: number): number {
  const n = Number(process.env[name]);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

export function loadEnv(): Env {
  const production = process.env.NODE_ENV === 'production';
  const onVercel = process.env.VERCEL === '1';
  const secret = (name: string, devDefault: string) =>
    production ? required(name) : (process.env[name] ?? devDefault);

  const storageKind = process.env.STORAGE ?? (production ? 'r2' : 'local');
  if (production && storageKind !== 'r2') {
    throw new Error('프로덕션에서는 STORAGE=r2가 필수입니다(로컬 저장소 fail-open 차단)');
  }

  const dbKind = process.env.DB ?? (production ? 'd1-gateway' : 'sqlite');
  if (production && dbKind !== 'd1-gateway') {
    throw new Error('프로덕션에서는 DB=d1-gateway가 필수입니다');
  }

  const appOrigin = (process.env.APP_ORIGIN ?? (production ? 'https://onair.so' : 'http://localhost:3210')).replace(/\/$/, '');

  return {
    linkSecret: secret('LINK_SECRET', 'dev-link-secret'),
    sessionSecret: secret('SESSION_SECRET', 'dev-session-secret-change-in-production-32bytes'),
    appOrigin,
    livekit: {
      url: secret('LIVEKIT_URL', 'ws://127.0.0.1:7880'),
      apiKey: secret('LIVEKIT_API_KEY', 'devkey'),
      apiSecret: secret('LIVEKIT_API_SECRET', 'secret'),
    },
    storage:
      storageKind === 'r2'
        ? {
            kind: 'r2',
            accountId: required('R2_ACCOUNT_ID'),
            accessKeyId: required('R2_ACCESS_KEY_ID'),
            secretAccessKey: required('R2_SECRET_ACCESS_KEY'),
            bucket: required('R2_BUCKET'),
          }
        : { kind: 'local', dir: process.env.LOCAL_STORAGE_DIR ?? '.data' },
    db:
      dbKind === 'd1-gateway'
        ? {
            kind: 'd1-gateway',
            url: required('D1_GATEWAY_URL').replace(/\/$/, ''),
            token: required('D1_GATEWAY_TOKEN'),
          }
        : { kind: 'sqlite', file: process.env.LOCAL_DB_FILE ?? '.data/podroom.sqlite' },
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID ?? '',
      clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? '',
      redirectUri: process.env.GOOGLE_REDIRECT_URI ?? `${appOrigin}/api/auth/google/callback`,
    },
    adminGoogleSubs: csv('ADMIN_GOOGLE_SUBS'),
    adminEmails: csv('ADMIN_EMAILS').map((e) => e.toLowerCase()),
    devLogin: {
      // 프로덕션 및 Vercel 환경에서는 무조건 비활성(fail-closed)
      enabled: !onVercel && !production,
      secret: process.env.DEV_LOGIN_SECRET?.trim() || null,
    },
    beta: {
      monthlyEpisodeLimit: positiveInt('BETA_MONTHLY_EPISODE_LIMIT', 10),
      maxParticipants: positiveInt('BETA_MAX_PARTICIPANTS', 4),
      livekitTokenTtl: process.env.LIVEKIT_TOKEN_TTL ?? '3h',
      resultRetentionDays: positiveInt('RESULT_RETENTION_DAYS', 14),
    },
    transcript: {
      assemblyAiKey: process.env.ASSEMBLYAI_API_KEY?.trim() || null,
      access: process.env.TRANSCRIPT_ACCESS === 'all' ? 'all' : 'admins',
      monthlyLimitSec: positiveInt('TRANSCRIPT_MONTHLY_SEC', 5 * 3600),
      anthropicKey: process.env.ANTHROPIC_API_KEY?.trim() || null,
      summaryModel: process.env.SUMMARY_MODEL?.trim() || 'claude-opus-5-5',
    },
    mail: {
      resendApiKey: process.env.RESEND_API_KEY?.trim() || null,
      from: process.env.MAIL_FROM?.trim() || 'OnAir <no-reply@vibemafiaclub.com>',
      replyTo: process.env.MAIL_REPLY_TO?.trim() || 'support@onair.so',
    },
  };
}
