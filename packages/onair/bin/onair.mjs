#!/usr/bin/env node
// OnAir 공개 CLI. https://onair.so/api/v1 을 개인 API 키로 부르는 얇은 입구다(의존성 없음).
// scripts/release-cli.ts가 Bun으로 묶은 단일 실행 파일로 배포된다 — 이 파일 하나가 원본이다.
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, readdirSync, statSync } from 'node:fs';
import { chmod, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { parseArgs } from 'node:util';

const VERSION = '0.3.0';
/** 단일 실행 파일로 묶일 때 빌드가 "1"로 바꿔 넣는다 */
const STANDALONE = process.env.ONAIR_STANDALONE === '1';
const DEFAULT_URL = 'https://onair.so';
const CONFIG_FILE = join(process.env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'onair', 'config.json');

const HELP = `onair ${VERSION} — OnAir(onair.so) CLI

사용법
  onair login [--key <API 키>]            API 키 저장 (키는 onair.so/dashboard/settings 에서 발급)
  onair logout                            저장한 키 삭제
  onair whoami                            키 주인과 이번 달 한도

  onair list                              내 회차 목록
  onair create <회차 이름>                 회차 만들기 → 진행자·게스트 링크
  onair status <회차 id>                   take · 참가자 · 업로드 현황
  onair invite rotate <회차 id>            게스트 초대 링크 재발급(이전 링크 무효)

  onair assemble <회차 id> [--take t01] [--force] [--redo] [--wait]
                                            결과물 합치기 요청. --wait 면 끝날 때까지 기다린다
                                            --force 업로드가 덜 됐어도 올라온 만큼으로, --redo 끝난 결과를 다시
  onair download <회차 id> [--take t01] [--out 폴더]
                                            합쳐진 결과 파일을 폴더로 받는다(sha256 검증)

  onair transcript <회차 id> [--take t01] [--format md|srt|json] [--out 파일]
                                            녹화 중 실시간 전사 대본과 회의 요약(기본 md, 화면에 출력)

  onair webhook get                       완료 웹훅 설정 보기
  onair webhook set <url> [--events assemble.succeeded,assemble.failed,transcript.ready] [--auth-header "Bearer xxx"] [--disable]
  onair webhook test                      샘플 웹훅 한 번 보내기
  onair webhook delete                    웹훅 설정 삭제

  onair update                            CLI를 최신 버전으로 업데이트

공통 옵션
  --json      사람이 읽는 표 대신 API 응답 JSON 그대로 출력
  --help, --version

환경값
  ONAIR_API_KEY   저장한 키 대신 쓸 API 키
  ONAIR_URL       서버 주소 (기본 ${DEFAULT_URL})

문서: https://onair.so/docs`;

class CliError extends Error {}

async function loadConfig() {
  try {
    return JSON.parse(await readFile(CONFIG_FILE, 'utf8'));
  } catch {
    return {};
  }
}

async function saveConfig(config) {
  await mkdir(dirname(CONFIG_FILE), { recursive: true });
  await writeFile(CONFIG_FILE, `${JSON.stringify(config, null, 2)}\n`, { mode: 0o600 });
  await chmod(CONFIG_FILE, 0o600);
}

function makeClient(baseUrl, apiKey) {
  return async function call(method, path, body) {
    let res;
    try {
      res = await fetch(`${baseUrl}/api/v1${path}`, {
        method,
        headers: {
          authorization: `Bearer ${apiKey}`,
          'user-agent': `onair-cli/${VERSION}`,
          ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch (error) {
      throw new CliError(`${baseUrl} 에 연결하지 못했습니다: ${error instanceof Error ? error.message : error}`);
    }
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const error = new CliError(data?.error ?? `요청 실패 (${res.status})`);
      error.status = res.status;
      error.body = data;
      throw error;
    }
    return data;
  };
}

const pad = (text, width) => {
  // 한글은 두 칸으로 센다
  const len = [...String(text)].reduce((n, ch) => n + (ch.charCodeAt(0) > 0x2e7f ? 2 : 1), 0);
  return String(text) + ' '.repeat(Math.max(0, width - len));
};
const when = (ms) => (ms ? new Date(ms).toLocaleString('ko-KR', { dateStyle: 'short', timeStyle: 'short' }) : '-');
function bytes(n) {
  if (n < 1024) return `${n}B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let v = n / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i += 1;
  }
  return `${v.toFixed(v >= 100 ? 0 : 1)}${units[i]}`;
}
const takeLabel = (take) => `${take.id} ${take.stoppedAtMs === null ? '녹화 중' : '끝남'} (${when(take.startAtMs)})`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function printAssemble(status) {
  const job = status.job;
  if (!job) {
    console.log(`take ${status.takeId}: 아직 합치기를 요청하지 않았습니다 → onair assemble <회차 id>`);
    return;
  }
  const label = { queued: '대기 중', running: '합치는 중', succeeded: '완료', failed: '실패' }[job.state] ?? job.state;
  let line = `take ${status.takeId}: ${label}`;
  if (job.state === 'queued') line += ` (앞에 ${status.queuePosition}개)`;
  if (job.state === 'running' && job.progressText) line += ` — ${job.progressText}`;
  if (job.state === 'failed' && job.error) line += ` — ${job.error}`;
  console.log(line);
  if (job.state === 'succeeded') {
    for (const file of status.files) console.log(`  ${pad(file.path, 36)} ${bytes(file.size)}`);
    console.log(`보관 ${status.retentionDays}일 · 받기: onair download ${job.episodeId} --take ${status.takeId}`);
  }
}

async function sha256Of(filePath) {
  const hash = createHash('sha256');
  await pipeline(createReadStream(filePath), hash);
  return hash.digest('hex');
}

const safeName = (name) => name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').trim() || 'episode';

function standalonePlatform() {
  const arch = process.arch === 'arm64' ? 'arm64' : 'x64';
  if (process.platform === 'darwin') return `darwin-${arch}`;
  if (process.platform === 'win32') return 'windows-x64';
  let musl = false;
  try {
    musl = readdirSync('/lib').some((name) => name.startsWith('ld-musl-'));
  } catch {}
  return `linux-${arch}${musl ? '-musl' : ''}`;
}

/** 단일 실행 파일이면 새 버전을 받아 sha256을 확인한 뒤 자기 자신을 바꾼다. 소스 직접 실행이면 설치 명령을 안내한다 */
async function update(baseUrl) {
  const res = await fetch(`${baseUrl}/api/cli/latest`).catch(() => null);
  if (!res?.ok) throw new CliError('배포 정보를 받지 못했습니다');
  const latest = await res.json();
  if (latest.version === VERSION) return console.log(`이미 최신 버전입니다 (${VERSION})`);
  if (!STANDALONE) {
    console.log(`새 버전이 있습니다: ${VERSION} → ${latest.version}`);
    console.log(`단일 실행 파일 설치: curl -fsSL ${baseUrl}/install.sh | sh`);
    return;
  }
  const platform = standalonePlatform();
  const file = latest.files?.[platform];
  if (!file) throw new CliError(`${platform}용 파일이 없습니다`);
  const exe = process.execPath;
  const next = `${exe}.new`;
  const prev = `${exe}.old`;
  console.error(`${VERSION} → ${latest.version} 받는 중…`);
  const download = await fetch(`${baseUrl}/api/cli/download/${platform}?v=${latest.version}`);
  if (!download.ok || !download.body) throw new CliError(`다운로드 실패 (${download.status})`);
  const hash = createHash('sha256');
  await pipeline(
    Readable.fromWeb(download.body),
    async function* (source) {
      for await (const chunk of source) {
        hash.update(chunk);
        yield chunk;
      }
    },
    createWriteStream(next, { mode: 0o755 }),
  );
  if (hash.digest('hex') !== file.sha256) {
    await rm(next, { force: true });
    throw new CliError('받은 파일이 손상됐습니다(sha256 불일치). 다시 시도해 주세요');
  }
  await chmod(next, 0o755);
  // Windows는 실행 중인 파일을 덮어쓸 수 없어, 이름을 바꿔 비켜 두고 새 파일을 그 자리에 놓는다
  await rm(prev, { force: true }).catch(() => {});
  await rename(exe, prev);
  await rename(next, exe);
  await rm(prev, { force: true }).catch(() => {});
  console.log(`업데이트했습니다: ${latest.version}`);
}

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      key: { type: 'string' },
      take: { type: 'string' },
      out: { type: 'string' },
      format: { type: 'string' },
      events: { type: 'string' },
      'auth-header': { type: 'string' },
      disable: { type: 'boolean', default: false },
      force: { type: 'boolean', default: false },
      redo: { type: 'boolean', default: false },
      wait: { type: 'boolean', default: false },
      json: { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
      version: { type: 'boolean', short: 'v', default: false },
    },
  });
  const [command, ...rest] = positionals;
  if (values.version) return console.log(VERSION);
  if (values.help || !command || command === 'help') return console.log(HELP);

  const config = await loadConfig();
  const baseUrl = (process.env.ONAIR_URL || config.url || DEFAULT_URL).replace(/\/$/, '');
  const out = (data, human) => (values.json ? console.log(JSON.stringify(data, null, 2)) : human(data));

  if (command === 'login') {
    let apiKey = values.key?.trim();
    if (!apiKey) {
      if (!process.stdin.isTTY) throw new CliError('--key <API 키> 를 붙여 주세요');
      console.log(`API 키는 ${baseUrl}/dashboard/settings 의 "API 키"에서 발급합니다.`);
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      apiKey = (await rl.question('API 키 붙여넣기: ')).trim();
      rl.close();
    }
    if (!apiKey) throw new CliError('API 키가 비어 있습니다');
    const me = await makeClient(baseUrl, apiKey)('GET', '/me');
    await saveConfig({ ...config, apiKey, ...(process.env.ONAIR_URL ? { url: baseUrl } : {}) });
    console.log(`로그인했습니다: ${me.user.name} (${me.user.email})`);
    console.log(`키 저장 위치: ${CONFIG_FILE}`);
    return;
  }
  if (command === 'logout') {
    await rm(CONFIG_FILE, { force: true });
    console.log('저장한 키를 지웠습니다. 키 자체를 무효로 하려면 대시보드에서 폐기하세요.');
    return;
  }

  if (command === 'update') return update(baseUrl);

  const apiKey = process.env.ONAIR_API_KEY || config.apiKey;
  if (!apiKey) throw new CliError('API 키가 없습니다. 먼저 `onair login` 을 실행하거나 ONAIR_API_KEY 를 설정하세요');
  const call = makeClient(baseUrl, apiKey);
  const needId = (label = '회차 id') => {
    const id = rest[command === 'invite' ? 1 : 0];
    if (!id) throw new CliError(`${label}가 필요합니다. onair --help`);
    return encodeURIComponent(id);
  };
  const takeQuery = values.take ? `?takeId=${encodeURIComponent(values.take)}` : '';

  if (command === 'whoami') {
    out(await call('GET', '/me'), (me) => {
      console.log(`${me.user.name} (${me.user.email})`);
      console.log(`이번 달 회차 ${me.quota.usedThisMonth}/${me.quota.monthlyLimit} · 회차당 최대 ${me.quota.maxParticipants}명`);
    });
  } else if (command === 'list') {
    out(await call('GET', '/episodes'), (res) => {
      const episodes = [...res.episodes].sort((a, b) => b.episode.createdAtMs - a.episode.createdAtMs);
      if (!episodes.length) console.log('아직 만든 회차가 없습니다 → onair create "<이름>"');
      for (const { episode } of episodes) {
        console.log(`${pad(episode.id, 14)} ${pad(when(episode.createdAtMs), 22)} take ${episode.takes.length}  ${episode.name}`);
      }
      if (res.quota) console.log(`\n이번 달 ${res.quota.usedThisMonth}/${res.quota.monthlyLimit}회`);
    });
  } else if (command === 'create') {
    const name = rest.join(' ').trim();
    if (!name) throw new CliError('회차 이름이 필요합니다: onair create "EP03 · 주제"');
    out(await call('POST', '/episodes', { name }), (res) => {
      console.log(`회차를 만들었습니다: ${res.episode.name} (${res.episode.id})`);
      console.log(`진행자 입장 (로그인된 본인이 Chrome으로): ${res.hostUrl}`);
      console.log(`게스트 초대 링크 (7일 유효, 그대로 전달): ${res.guestUrl}`);
    });
  } else if (command === 'status') {
    out(await call('GET', `/episodes/${needId()}`), (res) => {
      console.log(`${res.episode.name} (${res.episode.id})`);
      console.log(`진행자: ${res.links.hostUrl}`);
      console.log(`게스트: ${res.links.guestUrl}`);
      console.log(`참가자 ${res.participants.length}명: ${res.participants.map((p) => `${p.displayName}(${p.role === 'host' ? '진행자' : '게스트'})`).join(', ') || '-'}`);
      if (!res.episode.takes.length) console.log('아직 녹화한 take가 없습니다');
      const names = new Map(res.participants.map((p) => [p.id, p.displayName]));
      for (const take of res.episode.takes) {
        console.log(`\n${takeLabel(take)}`);
        for (const track of res.tracks.filter((t) => t.takeId === take.id)) {
          const expected = track.meta?.chunkCount;
          const state = track.meta?.endedAtMs ? (expected === null || expected === undefined || track.uploadedChunks >= expected ? '업로드 완료' : '업로드 중') : '진행 중';
          console.log(`  ${pad(names.get(track.participantId) ?? track.participantId, 16)} ${pad(track.trackId, 10)} 조각 ${track.uploadedChunks}${expected ? `/${expected}` : ''}  ${pad(bytes(track.bytes), 8)} ${state}`);
        }
      }
    });
  } else if (command === 'invite' && rest[0] === 'rotate') {
    out(await call('POST', `/episodes/${needId()}/invite/rotate`), (res) => {
      console.log('게스트 링크를 재발급했습니다. 이전 링크는 더 이상 쓸 수 없습니다.');
      console.log(`새 게스트 초대 링크: ${res.guestUrl}`);
    });
  } else if (command === 'assemble') {
    const id = needId();
    let status;
    try {
      status = await call('POST', `/episodes/${id}/assemble`, { takeId: values.take, force: values.force || undefined, redo: values.redo || undefined });
    } catch (error) {
      if (error.body?.code === 'INCOMPLETE_UPLOADS' && !values.json) {
        console.error(error.message);
        for (const t of error.body.incompleteTracks ?? []) {
          console.error(`  ${t.displayName} ${t.trackId} — 조각 ${t.uploadedChunks}${t.expectedChunks ? `/${t.expectedChunks}` : ''} (${t.reason})`);
        }
        console.error('올라온 만큼으로 합치려면 --force 를 붙이세요.');
        process.exitCode = 1;
        return;
      }
      throw error;
    }
    if (values.wait) {
      let last = '';
      while (status.job && (status.job.state === 'queued' || status.job.state === 'running')) {
        const line = `${status.job.state === 'queued' ? `대기 중 (앞에 ${status.queuePosition}개)` : `합치는 중 ${status.job.progressText}`}`;
        if (line !== last && !values.json) console.error(line);
        last = line;
        await sleep(10_000);
        status = await call('GET', `/episodes/${id}/assemble?takeId=${encodeURIComponent(status.takeId)}`);
      }
    }
    out(status, printAssemble);
    if (status.job?.state === 'failed') process.exitCode = 1;
  } else if (command === 'download') {
    const id = needId();
    const status = await call('GET', `/episodes/${id}/assemble${takeQuery}`);
    if (status.job?.state !== 'succeeded') {
      if (!values.json) printAssemble(status);
      throw new CliError('합치기가 끝난 뒤에 받을 수 있습니다 → onair assemble <회차 id> --wait');
    }
    const episode = (await call('GET', `/episodes/${id}?light=1`)).episode;
    const outDir = resolve(values.out ?? `${safeName(episode.name)}-${status.takeId}`);
    const done = [];
    for (const file of status.files) {
      const target = resolve(outDir, file.path);
      if (!target.startsWith(outDir)) throw new CliError(`잘못된 파일 경로: ${file.path}`);
      if (existsSync(target) && statSync(target).size === file.size && (await sha256Of(target)) === file.sha256) {
        if (!values.json) console.error(`  ${pad(file.path, 36)} 이미 받음`);
        done.push(target);
        continue;
      }
      await mkdir(dirname(target), { recursive: true });
      const res = await fetch(new URL(file.downloadUrl, baseUrl));
      if (!res.ok || !res.body) throw new CliError(`${file.path} 다운로드 실패 (${res.status})`);
      const part = `${target}.part`;
      const hash = createHash('sha256');
      await pipeline(
        Readable.fromWeb(res.body),
        async function* (source) {
          for await (const chunk of source) {
            hash.update(chunk);
            yield chunk;
          }
        },
        createWriteStream(part),
      );
      if (hash.digest('hex') !== file.sha256) {
        await rm(part, { force: true });
        throw new CliError(`${file.path} 가 손상됐습니다(sha256 불일치). 다시 시도해 주세요`);
      }
      await rename(part, target);
      if (!values.json) console.error(`  ${pad(file.path, 36)} ${bytes(file.size)}`);
      done.push(target);
    }
    out({ outDir, files: done }, () => console.log(`결과 폴더: ${outDir}`));
  } else if (command === 'transcript') {
    const format = values.json ? 'json' : (values.format ?? 'md');
    if (!['md', 'srt', 'json'].includes(format)) throw new CliError('--format 은 md · srt · json 중 하나입니다');
    const query = new URLSearchParams({ format, ...(values.take ? { takeId: values.take } : {}) });
    let res;
    try {
      res = await fetch(`${baseUrl}/api/v1/episodes/${needId()}/transcript?${query}`, {
        headers: { authorization: `Bearer ${apiKey}`, 'user-agent': `onair-cli/${VERSION}` },
      });
    } catch (error) {
      throw new CliError(`${baseUrl} 에 연결하지 못했습니다: ${error instanceof Error ? error.message : error}`);
    }
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      const error = new CliError(data?.error ?? `요청 실패 (${res.status})`);
      error.status = res.status;
      throw error;
    }
    const body = await res.text();
    const state = format === 'json' ? JSON.parse(body).state : res.headers.get('x-onair-transcript-state');
    const notes = {
      recording: '녹화 중입니다. 지금까지 받아 적은 대본입니다.',
      processing: '녹화가 끝나 요약을 만드는 중입니다. 30초 뒤 다시 받으면 요약까지 들어 있습니다.',
      none: '이 take에는 대본이 없습니다(실시간 전사를 쓰지 않은 회차).',
    };
    if (notes[state]) console.error(notes[state]);
    if (values.out) {
      await writeFile(values.out, body);
      console.error(`저장했습니다: ${values.out}`);
    } else {
      process.stdout.write(body.endsWith('\n') ? body : `${body}\n`);
    }
  } else if (command === 'webhook') {
    const sub = rest[0];
    const printWebhook = (webhook) => {
      if (!webhook) return console.log('웹훅이 설정돼 있지 않습니다 → onair webhook set <url>');
      console.log(`URL: ${webhook.url} (${webhook.enabled ? '켜짐' : '일시 중지'})`);
      console.log(`이벤트: ${webhook.events.join(', ')}`);
      console.log(`서명 시크릿: ${webhook.signingSecret}`);
      if (webhook.hasAuthHeader) console.log(`Authorization 헤더: ${webhook.authHeaderHint}`);
    };
    const printDelivery = (d) =>
      console.log(`  ${pad(when(d.createdAtMs), 22)} ${pad(d.event, 20)} ${d.state === 'succeeded' ? '성공' : '실패'} ${d.httpStatus ?? ''} ${d.error ?? ''}`);
    if (sub === 'get' || !sub) {
      out(await call('GET', '/webhook'), (res) => {
        printWebhook(res.webhook);
        if (res.recentDeliveries.length) console.log('최근 전송:');
        res.recentDeliveries.forEach(printDelivery);
      });
    } else if (sub === 'set') {
      if (!rest[1]) throw new CliError('URL이 필요합니다: onair webhook set https://example.com/hook');
      const events = (values.events ?? 'assemble.succeeded').split(',').map((s) => s.trim()).filter(Boolean);
      const body = { url: rest[1], events, enabled: !values.disable };
      if (values['auth-header'] !== undefined) body.authHeader = values['auth-header'];
      out(await call('PUT', '/webhook', body), (res) => {
        console.log('웹훅을 저장했습니다.');
        printWebhook(res.webhook);
      });
    } else if (sub === 'test') {
      const res = await call('POST', '/webhook/test');
      out(res, (r) => printDelivery(r.delivery));
      if (res.delivery.state !== 'succeeded') process.exitCode = 1;
    } else if (sub === 'delete') {
      out(await call('DELETE', '/webhook'), () => console.log('웹훅 설정을 삭제했습니다.'));
    } else {
      throw new CliError(`모르는 명령입니다: webhook ${sub}. onair --help`);
    }
  } else {
    throw new CliError(`모르는 명령입니다: ${positionals.join(' ')}. onair --help`);
  }
}

main().catch((error) => {
  if (error instanceof CliError) {
    console.error(`오류: ${error.message}`);
    if (error.status === 401) console.error('키를 다시 확인하세요 → onair login');
  } else {
    console.error(error);
  }
  process.exitCode = 1;
});
