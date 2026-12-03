// OnAir OKR 데일리 — D1·R2 수치를 모아 대시보드 PNG를 만들고 디스코드 #onair-dev에 보낸다.
// 실행: launchd 매일 09:00 (scripts/okr-briefing/com.onair.okr-briefing.plist.example)
//   pnpm okr:brief -- --env ../podcast-room/.env.worker [--dry-run] [--channel=<id>]
// --dry-run이면 발송하지 않고 본문을 출력하고 PNG만 만든다. 운영 데이터는 읽기만 한다.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, 'out');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
// SimpleClaw 봇 — context-hub OKR 데일리와 같은 봇 토큰
const CLAW_ENV = path.join(homedir(), 'repos/greatSumini/claw/.env');
const DEFAULT_CHANNEL = '1578002663772127392'; // #onair-dev

const { values } = parseArgs({
  options: {
    env: { type: 'string', default: '.env.worker' },
    'dry-run': { type: 'boolean', default: false },
    channel: { type: 'string', default: DEFAULT_CHANNEL },
  },
});

function readEnvFile(file: string): Record<string, string> {
  const env: Record<string, string> = {};
  if (!existsSync(file)) return env;
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const i = line.indexOf('=');
    if (i > 0 && !line.trimStart().startsWith('#')) env[line.slice(0, i).trim()] = line.slice(i + 1).trim().replace(/^"|"$/g, '');
  }
  return env;
}

function screenshot(png: string): void {
  // Chrome이 업데이트 대기 중이면 PNG를 다 쓰고도 exit 2를 낸다 — 새 PNG가 있으면 진행, 없으면 한 번 더 시도
  for (let attempt = 1; ; attempt++) {
    const startedAt = Date.now();
    try {
      execFileSync(
        CHROME,
        ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=2', '--window-size=1200,1560',
          '--virtual-time-budget=3000', `--screenshot=${png}`, `file://${path.join(OUT, 'dashboard.html')}`],
        { stdio: 'ignore', timeout: 60_000 },
      );
      return;
    } catch (e) {
      const fresh = existsSync(png) && statSync(png).mtimeMs >= startedAt - 1000 && statSync(png).size > 0;
      console.error(`Chrome 스크린샷 비정상 종료(시도 ${attempt}) — PNG ${fresh ? '있음, 진행' : '없음'}`);
      if (fresh) return;
      if (attempt >= 2) throw e;
    }
  }
}

async function main(): Promise<void> {
  process.loadEnvFile(path.resolve(values.env!));
  const { collect } = await import('./collect');
  const { buildDashboard } = await import('./metrics');

  const data = buildDashboard(await collect());

  mkdirSync(OUT, { recursive: true });
  copyFileSync(path.join(HERE, 'dashboard.html'), path.join(OUT, 'dashboard.html'));
  writeFileSync(path.join(OUT, 'data.js'), `window.DATA = ${JSON.stringify(data)};\n`);
  const png = path.join(OUT, `okr-${data.asOf.slice(0, 10)}.png`);
  screenshot(png);

  const content = [
    `📊 ${data.asOf.slice(5, 13)} · 오픈베타 D+${data.dPlus} · ${data.changes.join(' · ')}`,
    `👉 ${data.headline}`,
    ...data.alerts.map((a) => `${a.level === 'bad' ? '🔴' : '⚠️'} ${a.text}`),
  ].join('\n').slice(0, 1990);

  if (values['dry-run']) {
    console.log(content);
    console.log('\nPNG:', png);
    return;
  }

  const token = readEnvFile(CLAW_ENV).DISCORD_BOT_TOKEN;
  if (!token) throw new Error(`디스코드 봇 토큰 없음: ${CLAW_ENV}`);
  const form = new FormData();
  form.append('payload_json', JSON.stringify({ content, attachments: [{ id: 0, filename: path.basename(png) }], allowed_mentions: { parse: [] } }));
  form.append('files[0]', new Blob([readFileSync(png)], { type: 'image/png' }), path.basename(png));
  const res = await fetch(`https://discord.com/api/v10/channels/${values.channel}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bot ${token}`, 'User-Agent': 'onair-okr-briefing (https://onair.so, 1.0)' },
    body: form,
  });
  if (!res.ok) throw new Error(`디스코드 ${res.status}: ${(await res.text()).slice(0, 200)}`);
  console.log(`${new Date().toISOString()} 발송 완료 → ${values.channel}`);
}

main().catch((e) => {
  console.error(new Date().toISOString(), e);
  process.exit(1);
});
