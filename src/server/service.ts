// 진행자가 하는 일(회차 · 초대 링크 · 합치기 · 웹훅)의 업무 로직 한 곳.
// 웹 라우트(/api/*, 세션 쿠키) · 공개 API(/api/v1/*, API 키) · MCP(/api/mcp)가 모두 이 함수만 부른다.
// 인증은 부르는 쪽이 끝내고, 확인된 유저를 넘긴다. 회차 소유권·한도 검사는 여기서 한다.
import type { CalendarConsentOptions, GoogleProfile } from './auth';
import {
  bumpEpisodeInviteVersion,
  deleteCalendarConnection,
  getCalendarConnection,
  getEpisodeCalendarEvent,
  saveCalendarConnection,
  saveEpisodeCalendarEvent,
  countOwnerEpisodesSince,
  createEpisodeAccess,
  deleteUserWebhook,
  getUserWebhook,
  listJobWebhookDeliveries,
  listOwnerEpisodeAccess,
  listUserWebhookDeliveries,
  toPublicWebhookConfig,
  upsertUserWebhook,
} from './db';
import { trackServerEvent } from './analytics';
import { notifyOps } from './ops-alert';
import { getAutoAssembleDeadline } from './auto-assemble';
import { loadEnv } from './env';
import {
  createEpisode,
  deleteEpisodeMeta,
  findIncompleteTracks,
  getEpisode,
  listParticipants,
  listTrackStatus,
} from './episodes';
import {
  CALENDAR_SCOPE,
  CalendarDisconnectedError,
  decryptRefreshToken,
  encryptRefreshToken,
  hasCalendarScope,
  refreshAccessToken,
  revokeRefreshToken,
  upsertGoogleEvent,
} from './google-calendar';
import { HttpError, assertEpisodeOwner, parseBody } from './http';
import { JobConflictError, enqueueAssembleJob, getLatestAssembleJob, getQueuePosition } from './jobs';
import { getStorage, type Storage } from './storage';
import { GUEST_INVITE_TTL_MS, guestInvitePath } from './token';
import {
  dispatchAssembleFailedWebhook,
  dispatchAssembleSucceededWebhook,
  sendTestWebhook,
  validateAuthHeader,
  validateWebhookEvents,
  validateWebhookUrl,
} from './webhook';
import {
  CALENDAR_MAX_DAYS_AHEAD,
  CALENDAR_SYNC_ADMIN_ONLY,
  buildIcs,
  calendarEventDescription,
  calendarEventRequestSchema,
  googleCalendarUrl,
  type CalendarEventInput,
} from '@/shared/calendar';
import { startOfCurrentMonthKstMs } from '@/shared/date';
import { isSafeId } from '@/shared/keys';
import { createEpisodeSchema } from '@/shared/schemas/episode';
import { updateWebhookSettingsRequestSchema } from '@/shared/schemas/webhook';
import type {
  AssembleJob,
  AssembleStatusResponse,
  CalendarConnectionResponse,
  CalendarEventResponse,
  Episode,
  EpisodeStatus,
  EpisodeWithLinks,
  ListEpisodesResponse,
  RotateInviteResponse,
  UpdateWebhookSettingsResponse,
  User,
  WebhookDelivery,
  WebhookSettingsResponse,
} from '@/shared/types';

type Quota = NonNullable<ListEpisodesResponse['quota']>;

function withLinks(episode: Episode, inviteVersion: number): EpisodeWithLinks {
  const origin = loadEnv().appOrigin;
  const hostPath = `/${episode.id}`;
  const guestPath = guestInvitePath(episode.id, inviteVersion);
  return { episode, hostPath, guestPath, hostUrl: `${origin}${hostPath}`, guestUrl: `${origin}${guestPath}` };
}

function assertEpisodeId(episodeId: unknown): asserts episodeId is string {
  if (!isSafeId(episodeId)) throw new HttpError(404, '회차가 없습니다');
}

/** 이번 달(KST) 회차 생성 수와 베타 한도 */
export async function getQuota(user: User): Promise<Quota> {
  const env = loadEnv();
  return {
    usedThisMonth: await countOwnerEpisodesSince(user.id, startOfCurrentMonthKstMs()),
    monthlyLimit: env.beta.monthlyEpisodeLimit,
    maxParticipants: env.beta.maxParticipants,
  };
}

/** 회차를 만들고 진행자·게스트 링크를 돌려준다. 월간 한도 초과 시 429, 이름이 1~80자가 아니면 400 */
export async function createEpisodeForUser(user: User, rawBody: unknown): Promise<EpisodeWithLinks> {
  const env = loadEnv();
  const usedThisMonth = await countOwnerEpisodesSince(user.id, startOfCurrentMonthKstMs());
  if (!user.isAdmin && usedThisMonth >= env.beta.monthlyEpisodeLimit) {
    throw new HttpError(429, `이번 달 회차 생성 한도(${env.beta.monthlyEpisodeLimit}개)에 도달했습니다`, {
      code: 'MONTHLY_LIMIT_REACHED',
    });
  }
  const { name } = parseBody(createEpisodeSchema, rawBody);

  const storage = getStorage();
  const episode = await createEpisode(storage, name);
  try {
    const access = await createEpisodeAccess({
      episodeId: episode.id,
      ownerId: user.id,
      maxParticipants: env.beta.maxParticipants,
    });
    trackServerEvent(user.id, 'episode_created', { episode_id: episode.id, used_this_month: usedThisMonth + 1 });
    notifyOps({ kind: 'episode_created', user, episodeId: episode.id, episodeName: episode.name, usedThisMonth: usedThisMonth + 1 });
    return withLinks(episode, access.inviteVersion);
  } catch (error) {
    await deleteEpisodeMeta(storage, episode.id).catch(() => undefined);
    throw error;
  }
}

/** 내가 소유한 회차 목록(최신순)과 이번 달 한도 */
export async function listEpisodesForUser(user: User): Promise<ListEpisodesResponse> {
  const storage = getStorage();
  const [accesses, quota] = await Promise.all([listOwnerEpisodeAccess(user.id), getQuota(user)]);
  const loaded = await Promise.all(
    accesses.map(async (access): Promise<EpisodeWithLinks | null> => {
      const episode = await getEpisode(storage, access.episodeId);
      return episode ? withLinks(episode, access.inviteVersion) : null;
    }),
  );
  return { episodes: loaded.filter((item): item is EpisodeWithLinks => item !== null), quota };
}

/** 회차 소유자가 보는 현황(take · 참가자 · 트랙별 업로드 수). light면 tracks를 비운다 */
export async function getEpisodeStatusForOwner(
  user: User,
  episodeId: string,
  options: { light?: boolean } = {},
): Promise<EpisodeStatus & { links: Omit<EpisodeWithLinks, 'episode'> }> {
  assertEpisodeId(episodeId);
  const access = await assertEpisodeOwner(user, episodeId);
  const storage = getStorage();
  const episode = await getEpisode(storage, episodeId);
  if (!episode) throw new HttpError(404, '회차가 없습니다');
  const [participants, tracks] = await Promise.all([
    listParticipants(storage, episodeId),
    options.light ? Promise.resolve([]) : listTrackStatus(storage, episodeId),
  ]);
  const { episode: _episode, ...links } = withLinks(episode, access.inviteVersion);
  return { episode, role: 'host', participants, tracks, serverNowMs: Date.now(), links };
}

/** 게스트 초대 링크 재발급 — 이전 링크는 즉시 무효. 이미 입장한 참가자의 세션은 만료 전까지 유지된다 */
export async function rotateInviteForUser(user: User, episodeId: string): Promise<RotateInviteResponse> {
  assertEpisodeId(episodeId);
  const access = await assertEpisodeOwner(user, episodeId);
  const updated = await bumpEpisodeInviteVersion(episodeId, access.ownerId);
  if (!updated) throw new HttpError(404, '회차 소유권 정보가 없습니다');
  const guestPath = guestInvitePath(episodeId, updated.inviteVersion);
  return { guestPath, guestUrl: `${loadEnv().appOrigin}${guestPath}`, inviteVersion: updated.inviteVersion };
}

/**
 * 회차 일정을 캘린더에 넣을 링크·.ics를 만든다. 게스트 링크는 일정 끝 + 1일까지(최소 기본 7일) 살아 있게 새로 서명한다.
 * 초대 버전은 그대로라 재발급하면 이 링크도 함께 무효가 된다.
 */
export async function getCalendarEventForUser(
  user: User,
  episodeId: string,
  rawBody: unknown,
  nowMs = Date.now(),
): Promise<CalendarEventResponse> {
  assertEpisodeId(episodeId);
  const { startAt, durationMinutes, addToGoogleCalendar, guestEmails } = parseBody(calendarEventRequestSchema, rawBody);
  if (guestEmails.length > 0 && !addToGoogleCalendar) {
    throw new HttpError(400, '게스트 초대 메일은 Google 캘린더에 바로 넣을 때만 보낼 수 있습니다');
  }
  const startMs = Date.parse(startAt);
  const endMs = startMs + durationMinutes * 60_000;
  if (endMs <= nowMs) throw new HttpError(400, '이미 지난 시각입니다');
  if (startMs > nowMs + CALENDAR_MAX_DAYS_AHEAD * 86_400_000) {
    throw new HttpError(400, `${CALENDAR_MAX_DAYS_AHEAD}일 안의 일정만 만들 수 있습니다`);
  }
  const access = await assertEpisodeOwner(user, episodeId);
  const episode = await getEpisode(getStorage(), episodeId);
  if (!episode) throw new HttpError(404, '회차가 없습니다');

  const expMs = Math.max(nowMs + GUEST_INVITE_TTL_MS, endMs + 86_400_000);
  const guestUrl = `${loadEnv().appOrigin}${guestInvitePath(episodeId, access.inviteVersion, expMs)}`;
  const event: CalendarEventInput = { episodeId, title: episode.name, guestUrl, startMs, endMs };
  const description = calendarEventDescription(guestUrl);
  const googleEvent = addToGoogleCalendar
    ? await syncGoogleEvent(user, episodeId, { title: episode.name, description, location: guestUrl, startMs, endMs, guestEmails })
    : null;
  trackServerEvent(user.id, 'calendar_event_created', {
    episode_id: episodeId,
    days_ahead: Math.floor((startMs - nowMs) / 86_400_000),
    google_sync: Boolean(googleEvent),
    invited_count: googleEvent?.invitedCount ?? 0,
  });
  return {
    title: episode.name,
    startAtMs: startMs,
    endAtMs: endMs,
    guestUrl,
    guestExpiresAtMs: expMs,
    description,
    googleCalendarUrl: googleCalendarUrl(event),
    ics: buildIcs(event, nowMs),
    googleEvent,
  };
}

// ── Google Calendar 정식 연동 ──

function calendarSyncAvailable(user: User): boolean {
  return !CALENDAR_SYNC_ADMIN_ONLY || user.isAdmin;
}

/** 연결된 진행자 캘린더에 회차 일정을 만들거나 고친다. 연결이 없거나 끊겼으면 409 */
async function syncGoogleEvent(
  user: User,
  episodeId: string,
  input: { title: string; description: string; location: string; startMs: number; endMs: number; guestEmails: string[] },
): Promise<NonNullable<CalendarEventResponse['googleEvent']>> {
  // API 키 유저는 isAdmin이 꺼져 있어 '연결이 있는가'로만 본다 — 연결은 운영자 화면에서만 만들어진다
  const connection = await getCalendarConnection(user.id);
  if (!connection) {
    throw new HttpError(409, 'Google 캘린더가 연결되어 있지 않습니다. 대시보드에서 먼저 연결해 주세요', {
      code: 'CALENDAR_NOT_CONNECTED',
    });
  }
  const existing = await getEpisodeCalendarEvent(episodeId);
  const guestEmails = [...new Set(input.guestEmails.map((e) => e.toLowerCase()))];
  try {
    const accessToken = await refreshAccessToken(decryptRefreshToken(connection.refreshTokenEnc));
    const result = await upsertGoogleEvent(
      accessToken,
      { ...input, guestEmails, sourceUrl: `${loadEnv().appOrigin}/dashboard` },
      existing && existing.userId === user.id ? existing.googleEventId : null,
    );
    await saveEpisodeCalendarEvent({
      episodeId,
      userId: user.id,
      googleEventId: result.id,
      htmlLink: result.htmlLink,
      startAtMs: input.startMs,
      endAtMs: input.endMs,
      invitedCount: guestEmails.length,
    });
    return { id: result.id, htmlLink: result.htmlLink, invitedCount: guestEmails.length };
  } catch (error) {
    if (error instanceof CalendarDisconnectedError) {
      await deleteCalendarConnection(user.id);
      throw new HttpError(409, 'Google 캘린더 연결이 끊겼습니다. 대시보드에서 다시 연결해 주세요', { code: 'CALENDAR_NOT_CONNECTED' });
    }
    console.error('[calendar] Google 일정 동기화 실패:', error);
    throw new HttpError(502, 'Google 캘린더에 일정을 넣지 못했습니다. 잠시 뒤 다시 시도해 주세요');
  }
}

export async function getCalendarConnectionForUser(user: User): Promise<CalendarConnectionResponse> {
  const connection = await getCalendarConnection(user.id);
  return {
    available: calendarSyncAvailable(user) || Boolean(connection),
    connected: Boolean(connection),
    googleEmail: connection?.googleEmail ?? null,
    connectedAtMs: connection?.connectedAtMs ?? null,
  };
}

/** 캘린더 연결 동의 화면에 넘길 옵션. 쓸 수 없는 계정이면 403 */
export function calendarConsentFor(user: User): CalendarConsentOptions {
  if (!calendarSyncAvailable(user)) throw new HttpError(403, 'Google 캘린더 연결은 아직 준비 중입니다');
  return { userId: user.id, loginHint: user.email, scope: CALENDAR_SCOPE };
}

/** OAuth 콜백에서 캘린더 연결을 마무리한다. 대시보드 쿼리(?calendar=)에 실을 결과를 돌려준다 */
export async function finishCalendarConnect(
  user: User,
  exchanged: { profile: GoogleProfile; refreshToken: string | null; scope: string },
): Promise<'connected' | 'account_mismatch' | 'scope_missing' | 'failed'> {
  if (!calendarSyncAvailable(user)) return 'failed';
  if (exchanged.profile.googleSub !== user.googleSub) return 'account_mismatch';
  if (!hasCalendarScope(exchanged.scope)) return 'scope_missing';
  if (!exchanged.refreshToken) return 'failed';
  await saveCalendarConnection({
    userId: user.id,
    googleEmail: exchanged.profile.email,
    refreshTokenEnc: encryptRefreshToken(exchanged.refreshToken),
    scope: exchanged.scope,
  });
  trackServerEvent(user.id, 'calendar_connected');
  return 'connected';
}

/** 연결 끊기 — Google 쪽 권한도 거두고 저장한 토큰을 지운다 */
export async function disconnectCalendarForUser(user: User): Promise<CalendarConnectionResponse> {
  const connection = await getCalendarConnection(user.id);
  if (connection) {
    try {
      await revokeRefreshToken(decryptRefreshToken(connection.refreshTokenEnc));
    } catch {
      // 이미 풀 수 없는 토큰이면 지우기만 한다
    }
    await deleteCalendarConnection(user.id);
    trackServerEvent(user.id, 'calendar_disconnected');
  }
  return getCalendarConnectionForUser(user);
}

async function loadWebhookMeta(
  ownerId: string,
  jobId: string | null,
): Promise<{ webhookConfigured: boolean; webhookDeliveries: WebhookDelivery[] }> {
  try {
    const [config, deliveries] = await Promise.all([
      getUserWebhook(ownerId),
      jobId ? listJobWebhookDeliveries(jobId, 5) : Promise.resolve([]),
    ]);
    return { webhookConfigured: Boolean(config), webhookDeliveries: deliveries };
  } catch {
    return { webhookConfigured: false, webhookDeliveries: [] };
  }
}

async function buildAssembleStatus(
  storage: Storage,
  job: AssembleJob | null,
  ownerId: string,
): Promise<AssembleStatusResponse> {
  const retentionDays = loadEnv().beta.resultRetentionDays;
  const webhookMeta = await loadWebhookMeta(job?.ownerId ?? ownerId, job?.id ?? null);
  if (!job) return { job: null, queuePosition: 0, files: [], retentionDays, ...webhookMeta };

  const queuePosition = job.state === 'queued' ? await getQueuePosition(job.id) : 0;
  const files =
    job.state === 'succeeded'
      ? await Promise.all(
          job.files.map(async (file) => ({
            ...file,
            downloadUrl: await storage.presignGet(file.key, file.path.split('/').pop()),
          })),
        )
      : [];
  return {
    job: job.state === 'succeeded' ? { ...job, files } : { ...job, files: [] },
    queuePosition,
    files,
    retentionDays,
    ...webhookMeta,
  };
}

/** takeId가 없으면 마지막 take를 고른다. 형식이 틀리면 400, take가 없으면 404 */
function pickTake(episode: Episode | null, takeId: unknown) {
  if (takeId !== undefined && takeId !== null && takeId !== '' && !isSafeId(takeId)) {
    throw new HttpError(400, 'takeId가 올바르지 않습니다');
  }
  const take = takeId ? episode?.takes.find((t) => t.id === takeId) : episode?.takes.at(-1);
  if (!episode || !take) throw new HttpError(404, takeId ? 'take가 없습니다' : '아직 녹화한 take가 없습니다');
  return take;
}

/** 합치기 작업 상태. 끝났으면 files에 다운로드 주소(Presigned GET)가 붙는다 */
export async function getAssembleStatusForUser(
  user: User,
  episodeId: string,
  takeId?: string | null,
): Promise<AssembleStatusResponse & { takeId: string }> {
  assertEpisodeId(episodeId);
  const access = await assertEpisodeOwner(user, episodeId);
  const storage = getStorage();
  let resolved: string;
  if (isSafeId(takeId)) resolved = takeId;
  else resolved = pickTake(await getEpisode(storage, episodeId), takeId).id;
  const job = await getLatestAssembleJob(episodeId, resolved);
  const autoAssembleAtMs = job ? null : await getAutoAssembleDeadline(episodeId, resolved).catch(() => null);
  return { ...(await buildAssembleStatus(storage, job, access.ownerId)), autoAssembleAtMs, takeId: resolved };
}

/**
 * 합치기 작업 등록(멱등). 녹화가 안 끝났으면 409, 업로드가 덜 됐으면 409 INCOMPLETE_UPLOADS(force로 무시),
 * 대기열이 찼으면 429. 이미 끝난 take를 다시 요청하면 새로 합친다 — reuseSucceeded면 끝난 결과를 그대로 돌려준다.
 */
export async function requestAssembleForUser(
  user: User,
  episodeId: string,
  body: { takeId?: unknown; idempotencyKey?: unknown; force?: unknown } | null | undefined,
  options: { reuseSucceeded?: boolean } = {},
): Promise<AssembleStatusResponse & { takeId: string }> {
  assertEpisodeId(episodeId);
  const access = await assertEpisodeOwner(user, episodeId);
  const rawIdem = typeof body?.idempotencyKey === 'string' ? body.idempotencyKey.trim() : undefined;
  if (rawIdem !== undefined && rawIdem.length > 128) throw new HttpError(400, 'idempotencyKey가 너무 깁니다');

  const storage = getStorage();
  const take = pickTake(await getEpisode(storage, episodeId), body?.takeId);
  if (take.stoppedAtMs === null) throw new HttpError(409, '녹화가 끝난 뒤에 합치기를 시작할 수 있습니다');

  // API·MCP·CLI의 재시도가 수 GB 합치기를 처음부터 다시 돌리지 않게, 이미 끝난 결과가 있으면 그대로 돌려준다
  if (options.reuseSucceeded) {
    const latest = await getLatestAssembleJob(episodeId, take.id);
    if (latest?.state === 'succeeded') {
      return { ...(await buildAssembleStatus(storage, latest, access.ownerId)), takeId: take.id };
    }
  }

  if (body?.force !== true) {
    const [participants, tracks] = await Promise.all([
      listParticipants(storage, episodeId),
      listTrackStatus(storage, episodeId, take.id),
    ]);
    const incompleteTracks = findIncompleteTracks(take, participants, tracks);
    if (tracks.length === 0 || incompleteTracks.length > 0) {
      throw new HttpError(
        409,
        tracks.length === 0
          ? '아직 업로드된 녹화 트랙이 없습니다. 업로드가 끝난 뒤 다시 시도해 주세요'
          : '업로드가 완료되지 않은 트랙이 있습니다. 모두 올라올 때까지 기다리거나 강제 합치기를 선택해 주세요',
        { code: 'INCOMPLETE_UPLOADS', incompleteTracks },
      );
    }
  }

  let job: AssembleJob;
  try {
    ({ job } = await enqueueAssembleJob({
      episodeId,
      takeId: take.id,
      ownerId: user.id,
      idempotencyKey: rawIdem || undefined,
    }));
  } catch (error) {
    if (error instanceof JobConflictError) throw new HttpError(429, error.message);
    throw error;
  }
  if (job.episodeId !== episodeId || job.takeId !== take.id) {
    throw new HttpError(409, '이미 다른 작업에 사용된 idempotencyKey입니다');
  }
  trackServerEvent(user.id, 'assemble_requested', { episode_id: episodeId, take_id: take.id });
  return { ...(await buildAssembleStatus(storage, job, access.ownerId)), takeId: take.id };
}

/** 끝난(성공·실패) 합치기 작업의 웹훅을 새 24시간 다운로드 링크로 다시 보낸다 */
export async function resendAssembleWebhookForUser(
  user: User,
  episodeId: string,
  takeId?: unknown,
): Promise<WebhookDelivery> {
  assertEpisodeId(episodeId);
  await assertEpisodeOwner(user, episodeId);
  const storage = getStorage();
  const resolved = isSafeId(takeId) ? takeId : pickTake(await getEpisode(storage, episodeId), takeId).id;
  const job = await getLatestAssembleJob(episodeId, resolved);
  if (!job) throw new HttpError(404, '합치기 작업이 없습니다');
  if (job.state !== 'succeeded' && job.state !== 'failed') {
    throw new HttpError(409, '합치기가 완료되거나 실패한 뒤에만 웹훅을 다시 보낼 수 있습니다');
  }
  const delivery =
    job.state === 'succeeded'
      ? await dispatchAssembleSucceededWebhook({ storage, job, force: true, maxAttempts: 1 })
      : await dispatchAssembleFailedWebhook({ storage, job, force: true, maxAttempts: 1 });
  if (!delivery) throw new HttpError(400, '먼저 웹훅 URL을 설정해 주세요');
  return delivery;
}

export async function getWebhookSettingsForUser(user: User): Promise<WebhookSettingsResponse> {
  const [config, recentDeliveries] = await Promise.all([
    getUserWebhook(user.id),
    listUserWebhookDeliveries(user.id, 10),
  ]);
  return { webhook: config ? toPublicWebhookConfig(config) : null, recentDeliveries };
}

/** 웹훅 URL·이벤트·Authorization 헤더 저장. 사설 IP·비 https 주소는 400 */
export async function saveWebhookSettingsForUser(user: User, rawBody: unknown): Promise<UpdateWebhookSettingsResponse> {
  const parsed = parseBody(updateWebhookSettingsRequestSchema, rawBody);
  const target = await validateWebhookUrl(parsed.url);
  const events = validateWebhookEvents(parsed.events);
  const authHeader = validateAuthHeader(parsed.authHeader);
  const saved = await upsertUserWebhook({
    userId: user.id,
    url: target.normalizedUrl,
    enabled: parsed.enabled,
    events,
    authHeader,
    rotateSecret: parsed.rotateSecret,
  });
  trackServerEvent(user.id, 'webhook_saved', { enabled: parsed.enabled, events });
  return { webhook: toPublicWebhookConfig(saved) };
}

export async function deleteWebhookSettingsForUser(user: User): Promise<{ ok: true }> {
  await deleteUserWebhook(user.id);
  return { ok: true };
}

/** 저장된 웹훅 URL로 샘플 페이로드(webhook.test)를 바로 보낸다 */
export async function testWebhookForUser(user: User): Promise<WebhookDelivery> {
  return sendTestWebhook(user.id);
}
