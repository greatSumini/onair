// 서버·CLI가 읽는 환경값. 개발 기본값(로컬 LiveKit 서버 + 로컬 폴더 저장소)이 여기 있어 .env 없이도 돈다.

export interface Env {
  linkSecret: string;
  adminKey: string;
  livekit: { url: string; apiKey: string; apiSecret: string };
  storage:
    | { kind: 'local'; dir: string }
    | { kind: 'r2'; accountId: string; accessKeyId: string; secretAccessKey: string; bucket: string };
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`환경값 ${name}이 없습니다`);
  return value;
}

export function loadEnv(): Env {
  const isR2 = process.env.STORAGE === 'r2';
  const production = process.env.NODE_ENV === 'production' && !process.env.ALLOW_DEV_DEFAULTS;
  const secret = (name: string, devDefault: string) => (production ? required(name) : (process.env[name] ?? devDefault));
  return {
    linkSecret: secret('LINK_SECRET', 'dev-link-secret'),
    adminKey: secret('ADMIN_KEY', 'dev'),
    livekit: {
      url: secret('LIVEKIT_URL', 'ws://127.0.0.1:7880'),
      apiKey: secret('LIVEKIT_API_KEY', 'devkey'),
      apiSecret: secret('LIVEKIT_API_SECRET', 'secret'),
    },
    storage: isR2
      ? {
          kind: 'r2',
          accountId: required('R2_ACCOUNT_ID'),
          accessKeyId: required('R2_ACCESS_KEY_ID'),
          secretAccessKey: required('R2_SECRET_ACCESS_KEY'),
          bucket: required('R2_BUCKET'),
        }
      : { kind: 'local', dir: process.env.LOCAL_STORAGE_DIR ?? '.data' },
  };
}
