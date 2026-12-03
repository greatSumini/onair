// 수집한 원자료(collect.ts)를 OKR·현황 대시보드 데이터로 계산한다. 순수 함수 — 입출력 없음.
// 정의 원본: README.md 「OKR 데일리」. 정의를 바꾸면 여기와 README를 같이 고친다.
import type { RawData } from './collect';

const DAY = 86_400_000;
const KST = 9 * 3_600_000;

/** 활성화 판정 기간: 가입 후 이 안에 2명 이상 녹화한 take를 합치기 성공해야 활성화 */
export const ACTIVATION_WINDOW_DAYS = 7;
/** 재사용 판정 기간: 활성화 후 이 안에 다른 회차를 또 녹화하면 재사용 */
export const REUSE_WINDOW_DAYS = 30;
/** 퍼널 코호트: 최근 N일 가입자 */
export const COHORT_DAYS = 28;
/** Sean Ellis 판정 최소 응답 수 */
export const ELLIS_MIN_N = 20;
export const TREND_DAYS = 14;
export const MONTHLY_LIMIT = 10;
/** 게스트 → 가입 연결 기록을 남기기 시작한 시각(guest-origin.ts 배포). 이전 게스트·가입자는 O2에서 뺀다 — 날짜 단위로 자르면 배포 전 가입자가 '게스트 출신 아님'으로 잡힌다 */
export const GUEST_TRACKING_START = '2026-12-03T21:40:00+09:00';
/** O2-KR1 판정 기간: 게스트 참여 후 이 안에 가입 */
export const GUEST_SIGNUP_WINDOW_DAYS = 30;

export type Status = 'done' | 'warn' | 'bad' | 'pending';

export interface Kr {
  id: string;
  name: string;
  /** 큰 글씨 값 (예: `0%`) */
  value: string;
  /** 분자/분모 (예: `0/6명`) */
  count: string;
  goal: string;
  note: string;
  /** 목표 대비 0~1, 측정 전이면 null */
  pct: number | null;
  status: Status;
}

export interface Dashboard {
  asOf: string;
  dPlus: number;
  headline: string;
  objectives: { id: string; title: string; krs: Kr[] }[];
  funnel: { label: string; n: number }[];
  funnelNote: string;
  segments: { label: string; signups: number; activated: number; ellis: string }[];
  trend: { days: string[]; signups: number[]; minutes: number[]; guests: number[] };
  alerts: { level: 'bad' | 'warn'; text: string }[];
  /** 디스코드 본문 1줄째(어제와 달라진 것) */
  changes: string[];
}

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const kstDay = (ms: number) => new Date(ms + KST).toISOString().slice(0, 10);
const statusOf = (ratio: number): Status => (ratio >= 1 ? 'done' : ratio >= 0.5 ? 'warn' : 'bad');

/** 오픈베타 시작일(첫 가입이 아니라 공개 전환일) */
const BETA_START = '2026-12-01';

const PURPOSE_GROUP: Record<string, string> = {
  podcast_video: '팟캐스트·콘텐츠',
  lecture: '팟캐스트·콘텐츠',
  team_meeting: '미팅',
  external_meeting: '미팅',
  interview: '미팅',
  other: '기타',
};

export function buildDashboard(raw: RawData): Dashboard {
  const now = raw.nowMs;
  const today = kstDay(now);
  const admins = new Set(raw.users.filter((u) => u.isAdmin).map((u) => u.id));
  const people = raw.users.filter((u) => !u.isAdmin && u.status !== 'rejected');

  // ── 회차·take 가공 ──
  const takes = raw.episodes.flatMap((e) =>
    e.takes.map((t) => ({ ...t, takeId: t.id, episodeId: e.id, ownerId: e.ownerId })),
  );
  const okJobs = raw.jobs.filter((j) => j.state === 'succeeded');
  const takeOf = (episodeId: string, takeId: string) => takes.find((t) => t.episodeId === episodeId && t.takeId === takeId);

  /** 진행자 → 활성화 시각(2명 이상 녹화한 take의 합치기 성공 중 가장 이른 것) */
  const activatedAt = new Map<string, number>();
  for (const j of okJobs) {
    const t = takeOf(j.episodeId, j.takeId);
    if (!t || t.recorders.length < 2) continue;
    const prev = activatedAt.get(j.ownerId);
    if (prev === undefined || j.createdAtMs < prev) activatedAt.set(j.ownerId, j.createdAtMs);
  }
  const activationEpisode = (ownerId: string) => {
    const at = activatedAt.get(ownerId);
    return okJobs.find((j) => j.ownerId === ownerId && j.createdAtMs === at)?.episodeId;
  };

  // ── O1-KR1 활성화율 ──
  const cohort = people.filter((u) => now - u.createdAtMs <= COHORT_DAYS * DAY);
  const isActivated = (u: { id: string; createdAtMs: number }) => {
    const at = activatedAt.get(u.id);
    return at !== undefined && at - u.createdAtMs <= ACTIVATION_WINDOW_DAYS * DAY;
  };
  const activated = cohort.filter(isActivated);
  const judging = cohort.filter((u) => !isActivated(u) && now - u.createdAtMs < ACTIVATION_WINDOW_DAYS * DAY).length;
  // 7일이 안 지난 미활성 가입자는 아직 판정하지 않는다(분모에서 뺀다)
  const decided = cohort.length - judging;
  const actRate = decided ? activated.length / decided : 0;

  // ── O1-KR2 재사용 ──
  const activatedOwners = people.filter((u) => activatedAt.has(u.id));
  const reused = activatedOwners.filter((u) => {
    const at = activatedAt.get(u.id)!;
    const first = activationEpisode(u.id);
    return takes.some(
      (t) => t.ownerId === u.id && t.episodeId !== first && t.recorders.length > 0 && t.startAtMs > at && t.startAtMs - at <= REUSE_WINDOW_DAYS * DAY,
    );
  });
  const reuseRate = activatedOwners.length ? reused.length / activatedOwners.length : 0;

  // ── O1-KR3 Sean Ellis ──
  const ellis = raw.surveys.filter((s) => s.kind === 'value' && !s.skipped && s.answers && !admins.has(s.userId));
  const very = ellis.filter((s) => s.answers?.disappointment === 'very').length;
  const ellisRate = ellis.length ? very / ellis.length : 0;

  // ── O2 게스트 → 가입 ──
  const trackingStartMs = Date.parse(GUEST_TRACKING_START);
  const trackingLabel = GUEST_TRACKING_START.slice(5, 10).replace('-', '/');
  const trackedGuests = raw.episodes.flatMap((e) =>
    e.participants.filter((p) => p.role === 'guest' && p.joinedAtMs >= trackingStartMs).map((p) => ({ ...p, episodeId: e.id })),
  );
  const userCreated = new Map(raw.users.map((u) => [u.id, u.createdAtMs]));
  const convertedGuests = trackedGuests.filter((g) =>
    raw.guestOrigins.some(
      (o) =>
        o.episodeId === g.episodeId &&
        o.participantId === g.id &&
        (userCreated.get(o.userId) ?? Infinity) - o.joinedAtMs <= GUEST_SIGNUP_WINDOW_DAYS * DAY,
    ),
  );
  const guestRate = trackedGuests.length ? convertedGuests.length / trackedGuests.length : 0;
  const trackedSignups = people.filter((u) => u.createdAtMs >= trackingStartMs && now - u.createdAtMs <= COHORT_DAYS * DAY);
  const fromGuest = trackedSignups.filter((u) => raw.guestOrigins.some((o) => o.userId === u.id));
  const fromGuestRate = trackedSignups.length ? fromGuest.length / trackedSignups.length : 0;

  const objectives: Dashboard['objectives'] = [
    {
      id: 'O1',
      title: '진행자들이 OnAir를 다시 찾게 만든다',
      krs: [
        {
          id: 'KR1',
          name: '7일 안 활성화율',
          value: decided ? `${pct(activated.length, decided)}%` : '—',
          count: `${activated.length}/${decided}명`,
          goal: '목표 30%',
          note: `최근 ${COHORT_DAYS}일 가입자 · 2명 이상 녹화 후 합치기 성공${judging ? ` · 가입 7일 안 된 ${judging}명은 판정 대기` : ''}`,
          pct: decided ? actRate / 0.3 : null,
          status: decided ? statusOf(actRate / 0.3) : 'pending',
        },
        {
          id: 'KR2',
          name: '30일 안 재사용률',
          value: activatedOwners.length ? `${pct(reused.length, activatedOwners.length)}%` : '—',
          count: `${reused.length}/${activatedOwners.length}명`,
          goal: '목표 40%',
          note: '활성화한 진행자 중 다른 회차를 또 녹화',
          pct: activatedOwners.length ? reuseRate / 0.4 : null,
          status: activatedOwners.length ? statusOf(reuseRate / 0.4) : 'pending',
        },
        {
          id: 'KR3',
          name: "'많이 아쉬울 것' 비율",
          value: ellis.length ? `${pct(very, ellis.length)}%` : '—',
          count: `${very}/${ellis.length}명`,
          goal: '목표 40%',
          note: `가치 설문(Sean Ellis) · 응답 ${ELLIS_MIN_N}건부터 판정`,
          pct: ellis.length ? ellisRate / 0.4 : null,
          status: ellis.length >= ELLIS_MIN_N ? statusOf(ellisRate / 0.4) : 'pending',
        },
      ],
    },
    {
      id: 'O2',
      title: '회의 참여자들이 OnAir에 가입하게 만든다',
      krs: [
        {
          id: 'KR1',
          name: '게스트 → 가입 전환율',
          value: trackedGuests.length ? `${pct(convertedGuests.length, trackedGuests.length)}%` : '—',
          count: `${convertedGuests.length}/${trackedGuests.length}명`,
          goal: '목표 15%',
          note: `${trackingLabel} 배포 이후 게스트 참여(회차마다 1명) 중 ${GUEST_SIGNUP_WINDOW_DAYS}일 안에 같은 브라우저로 가입`,
          pct: trackedGuests.length ? guestRate / 0.15 : null,
          status: trackedGuests.length ? statusOf(guestRate / 0.15) : 'pending',
        },
        {
          id: 'KR2',
          name: '신규 가입 중 게스트 출신',
          value: trackedSignups.length ? `${pct(fromGuest.length, trackedSignups.length)}%` : '—',
          count: `${fromGuest.length}/${trackedSignups.length}명`,
          goal: '목표 30%',
          note: `${trackingLabel} 배포 이후 · 최근 ${COHORT_DAYS}일 가입자 중 게스트로 먼저 써 본 사람`,
          pct: trackedSignups.length ? fromGuestRate / 0.3 : null,
          status: trackedSignups.length ? statusOf(fromGuestRate / 0.3) : 'pending',
        },
      ],
    },
  ];

  // ── 퍼널 (최근 COHORT_DAYS일 가입자) ──
  const ownersWith = (pred: (t: (typeof takes)[number]) => boolean) => new Set(takes.filter(pred).map((t) => t.ownerId));
  const created = new Set(raw.episodes.map((e) => e.ownerId));
  const recorded2 = ownersWith((t) => t.recorders.length >= 2);
  const assembled = new Set(okJobs.map((j) => j.ownerId));
  const funnel = [
    { label: '가입', n: cohort.length },
    { label: '회차 생성', n: cohort.filter((u) => created.has(u.id)).length },
    { label: '2명 이상 녹화', n: cohort.filter((u) => recorded2.has(u.id)).length },
    { label: '합치기 성공', n: cohort.filter((u) => assembled.has(u.id) && recorded2.has(u.id)).length },
  ];

  // ── 용도별 ──
  const groupOf = (userId: string) => {
    const s = raw.surveys.find((x) => x.kind === 'onboarding' && x.userId === userId);
    const purpose = s?.answers?.purpose;
    return typeof purpose === 'string' ? (PURPOSE_GROUP[purpose] ?? '기타') : '응답 없음';
  };
  const segments = ['팟캐스트·콘텐츠', '미팅', '기타', '응답 없음'].map((label) => {
    const users = cohort.filter((u) => groupOf(u.id) === label);
    const e = ellis.filter((s) => groupOf(s.userId) === label);
    const v = e.filter((s) => s.answers?.disappointment === 'very').length;
    return { label, signups: users.length, activated: users.filter(isActivated).length, ellis: e.length ? `${pct(v, e.length)}% (${v}/${e.length})` : '—' };
  });

  // ── 14일 추이 (KST 날짜) ──
  const days = Array.from({ length: TREND_DAYS }, (_, i) => kstDay(now - (TREND_DAYS - 1 - i) * DAY));
  const signups = days.map((d) => people.filter((u) => kstDay(u.createdAtMs) === d).length);
  const minutes = days.map((d) =>
    Math.round(takes.filter((t) => kstDay(t.startAtMs) === d).reduce((a, t) => a + t.durationMs, 0) / 60_000),
  );
  const guests = days.map((d) =>
    raw.episodes.flatMap((e) => e.participants).filter((p) => p.role === 'guest' && kstDay(p.joinedAtMs) === d).length,
  );

  // ── 경보 ──
  const alerts: Dashboard['alerts'] = [];
  const failed24 = raw.jobs.filter((j) => j.state === 'failed' && now - j.createdAtMs <= DAY);
  if (failed24.length) alerts.push({ level: 'bad', text: `합치기 실패 ${failed24.length}건 (24시간)` });
  const stuck = raw.jobs.filter((j) => (j.state === 'queued' || j.state === 'running') && now - j.createdAtMs > 30 * 60_000);
  if (stuck.length) alerts.push({ level: 'bad', text: `합치기 30분 넘게 대기·진행 중 ${stuck.length}건 — 맥미니 워커 확인` });
  const monthStart = Date.parse(`${today.slice(0, 7)}-01T00:00:00+09:00`);
  const nearLimit = people.filter(
    (u) => raw.episodes.filter((e) => e.ownerId === u.id && e.createdAtMs >= monthStart).length >= MONTHLY_LIMIT * 0.8,
  );
  if (nearLimit.length) alerts.push({ level: 'warn', text: `월 회차 한도 80% 넘은 진행자 ${nearLimit.length}명 — 유료 수요 후보` });

  // ── 헤드라인: 퍼널에서 가장 많이 빠지는 단계 ──
  let headline = '아직 가입자가 없다.';
  if (cohort.length) {
    let worst = 1;
    for (let i = 1; i < funnel.length; i++) {
      if (funnel[i - 1].n - funnel[i].n > funnel[worst - 1].n - funnel[worst].n) worst = i;
    }
    const from = funnel[worst - 1], to = funnel[worst];
    headline =
      from.n === to.n
        ? `가입자 ${cohort.length}명이 퍼널에서 빠지지 않고 있다.`
        : `가입 ${cohort.length}명 중 '${to.label}'까지 온 사람이 ${to.n}명 — '${from.label}' → '${to.label}'에서 가장 많이 빠진다.`;
  }

  // ── 어제(KST 전날 0시 이후 24시간)와 달라진 것 ──
  const since = now - DAY;
  const changes = [
    `가입 +${people.filter((u) => u.createdAtMs >= since).length}`,
    `활성화 +${[...activatedAt.entries()].filter(([id, at]) => !admins.has(id) && at >= since).length}`,
    `녹화 ${Math.round(takes.filter((t) => t.startAtMs >= since).reduce((a, t) => a + t.durationMs, 0) / 60_000)}분`,
    `게스트 +${raw.episodes.flatMap((e) => e.participants).filter((p) => p.role === 'guest' && p.joinedAtMs >= since).length}`,
  ];

  const wd = '일월화수목금토'[new Date(now + KST).getUTCDay()];
  return {
    asOf: `${today}(${wd}) ${new Date(now + KST).toISOString().slice(11, 16)}`,
    dPlus: Math.round((Date.parse(today) - Date.parse(BETA_START)) / DAY),
    headline,
    objectives,
    funnel,
    funnelNote: `최근 ${COHORT_DAYS}일 가입자 ${cohort.length}명 기준 · 운영자 계정 제외`,
    segments,
    trend: { days: days.map((d) => d.slice(5).replace('-', '/')), signups, minutes, guests },
    alerts,
    changes,
  };
}
