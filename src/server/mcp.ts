// 원격 MCP 서버(/api/mcp)의 도구 정의. 도구는 service.ts 함수만 부르는 얇은 입구이고, 응답은 에이전트가 읽기 좋게 줄인다.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { HttpError } from './http';
import { WEBHOOK_SUBSCRIBABLE_EVENTS } from '@/shared/schemas/webhook';
import { getTranscriptForUser } from './transcripts';
import {
  createEpisodeForUser,
  getAssembleStatusForUser,
  getCalendarEventForUser,
  getEpisodeStatusForOwner,
  getWebhookSettingsForUser,
  listEpisodesForUser,
  requestAssembleForUser,
  rotateInviteForUser,
  saveWebhookSettingsForUser,
  testWebhookForUser,
} from './service';
import { toIsoString } from '@/shared/date';
import type {
  AssembleStatusResponse,
  EpisodeWithLinks,
  Take,
  User,
  WebhookConfigPublic,
  WebhookDelivery,
} from '@/shared/types';

const INSTRUCTIONS = `OnAir(onair.so)는 원격 팟캐스트 분리 녹화실입니다. 사람마다 마이크·카메라·화면 공유를 따로 원본 화질로 녹화합니다.
이 서버로 할 수 있는 일은 녹화 앞(회차 만들기·게스트 초대 링크)과 뒤(결과물 합치기·다운로드 주소·완료 웹훅)입니다.
녹화 자체는 사람이 Chrome으로 방에 들어가 진행자가 화면에서 시작·정지합니다. 이 서버로는 녹화를 켜거나 끌 수 없습니다.
일정이 정해졌으면 create_calendar_event로 그 시각까지 유효한 guestUrl과 캘린더 링크·.ics를 받아, 사용자의 캘린더(예: Google Calendar 도구)에 그대로 넣으세요.
흐름: create_episode → hostUrl은 진행자(로그인된 본인)가 열고 guestUrl은 게스트에게 전달 → 녹화 종료 → request_assemble → get_assemble_status가 succeeded가 되면 files[].downloadUrl로 받기.
녹화 중 실시간 전사가 켜진 회차는 녹화가 끝나고 약 30초 뒤 get_transcript로 말한 사람이 붙은 대본과 회의 요약을 받습니다(합치기와 무관).
합치기는 대기열에서 순서대로 처리되어 몇 분 걸립니다. 짧은 간격으로 반복 조회하지 말고 30초 이상 간격을 두세요.`;

type ToolResult = { content: { type: 'text'; text: string }[]; isError?: boolean };

const ok = (value: unknown): ToolResult => ({ content: [{ type: 'text', text: JSON.stringify(value, null, 2) }] });

/** 서비스 함수의 HttpError를 도구 오류 응답으로 바꾼다(프로토콜 오류로 올리지 않아 에이전트가 사유를 읽고 대응한다) */
async function run(fn: () => Promise<unknown>): Promise<ToolResult> {
  try {
    return ok(await fn());
  } catch (error) {
    if (error instanceof HttpError) {
      return {
        isError: true,
        content: [{ type: 'text', text: JSON.stringify({ error: error.message, status: error.status, ...error.extra }, null, 2) }],
      };
    }
    console.error(error);
    return { isError: true, content: [{ type: 'text', text: JSON.stringify({ error: '서버 오류', status: 500 }) }] };
  }
}

const iso = (ms: number | null) => (ms === null ? null : toIsoString(ms));

const takeView = (take: Take) => ({
  id: take.id,
  startedAt: iso(take.startAtMs),
  stoppedAt: iso(take.stoppedAtMs),
  recording: take.stoppedAtMs === null,
});

const episodeView = ({ episode, hostUrl, guestUrl }: EpisodeWithLinks) => ({
  id: episode.id,
  name: episode.name,
  createdAt: iso(episode.createdAtMs),
  takes: episode.takes.map(takeView),
  hostUrl,
  guestUrl,
});

const assembleView = (status: AssembleStatusResponse & { takeId: string }) => ({
  takeId: status.takeId,
  state: status.job?.state ?? 'not-requested',
  queuePosition: status.queuePosition,
  progress: status.job?.progressText || null,
  error: status.job?.error ?? null,
  requestedAt: status.job ? iso(status.job.createdAtMs) : null,
  finishedAt: status.job ? iso(status.job.finishedAtMs) : null,
  retentionDays: status.retentionDays,
  webhookConfigured: status.webhookConfigured ?? false,
  files: status.files.map((file) => ({
    path: file.path,
    size: file.size,
    sha256: file.sha256,
    downloadUrl: file.downloadUrl,
  })),
});

const webhookView = (webhook: WebhookConfigPublic | null) =>
  webhook && {
    url: webhook.url,
    enabled: webhook.enabled,
    events: webhook.events,
    signingSecret: webhook.signingSecret,
    hasAuthHeader: webhook.hasAuthHeader,
  };

const deliveryView = (delivery: WebhookDelivery) => ({
  event: delivery.event,
  state: delivery.state,
  httpStatus: delivery.httpStatus,
  error: delivery.error,
  sentAt: iso(delivery.createdAtMs),
});

const episodeId = z.string().describe('회차 id (예: 261201-k3f9). list_episodes나 create_episode 응답의 id');
const takeId = z.string().optional().describe('take id (예: t01). 빼면 마지막 take');

/** 인증이 끝난 유저 한 명에게 묶인 MCP 서버를 만든다(요청마다 새로 만드는 무상태 서버) */
export function buildMcpServer(user: User): McpServer {
  const server = new McpServer({ name: 'onair', version: '1.0.0' }, { instructions: INSTRUCTIONS });

  server.registerTool(
    'list_episodes',
    {
      title: '내 회차 목록',
      description: '내가 만든 회차 목록(최신순)과 이번 달 회차 생성 한도를 돌려준다. 회차마다 진행자·게스트 링크와 take 목록이 들어 있다.',
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    () =>
      run(async () => {
        const res = await listEpisodesForUser(user);
        return {
          quota: res.quota,
          episodes: [...res.episodes].sort((a, b) => b.episode.createdAtMs - a.episode.createdAtMs).map(episodeView),
        };
      }),
  );

  server.registerTool(
    'create_episode',
    {
      title: '회차 만들기',
      description:
        '새 녹화 회차(방)를 만든다. 월간 한도 1회를 쓴다. hostUrl은 로그인된 진행자 본인이 Chrome으로 여는 주소, guestUrl은 게스트에게 그대로 전달하는 초대 링크(7일 유효, 로그인·설치 없음)다.',
      inputSchema: { name: z.string().describe('회차 이름, 1~80자 (예: EP03 · AI 커닝페이퍼)') },
    },
    ({ name }) => run(async () => episodeView(await createEpisodeForUser(user, { name }))),
  );

  server.registerTool(
    'get_episode_status',
    {
      title: '회차 현황',
      description: '회차의 take(녹화 중인지 포함), 입장한 참가자, 트랙별 업로드된 조각 수를 돌려준다. 녹화가 끝났는지·업로드가 다 됐는지 확인할 때 쓴다.',
      inputSchema: { episodeId },
      annotations: { readOnlyHint: true },
    },
    ({ episodeId: id }) =>
      run(async () => {
        const status = await getEpisodeStatusForOwner(user, id);
        const names = new Map(status.participants.map((p) => [p.id, p.displayName]));
        return {
          id: status.episode.id,
          name: status.episode.name,
          hostUrl: status.links.hostUrl,
          guestUrl: status.links.guestUrl,
          takes: status.episode.takes.map(takeView),
          participants: status.participants.map((p) => ({ name: p.displayName, role: p.role, joinedAt: iso(p.joinedAtMs) })),
          tracks: status.tracks.map((track) => ({
            takeId: track.takeId,
            participant: names.get(track.participantId) ?? track.participantId,
            trackId: track.trackId,
            uploadedChunks: track.uploadedChunks,
            expectedChunks: track.meta?.chunkCount ?? null,
            ended: track.meta ? track.meta.endedAtMs !== null : false,
            bytes: track.bytes,
          })),
        };
      }),
  );

  server.registerTool(
    'rotate_guest_invite',
    {
      title: '게스트 초대 링크 재발급',
      description:
        '게스트 초대 링크를 새로 발급한다. 이전 링크는 즉시 무효가 되어 새 게스트가 못 들어온다(이미 입장한 사람은 유지). 링크가 새어 나갔을 때만 쓰고, 새 guestUrl을 게스트에게 다시 전달해야 한다.',
      inputSchema: { episodeId },
      annotations: { destructiveHint: true },
    },
    ({ episodeId: id }) => run(() => rotateInviteForUser(user, id).then(({ guestUrl, inviteVersion }) => ({ guestUrl, inviteVersion }))),
  );

  server.registerTool(
    'create_calendar_event',
    {
      title: '캘린더 일정 만들기',
      description:
        '회차를 캘린더에 넣을 재료를 돌려준다: 일정 끝 + 1일까지 유효한 guestUrl(최소 7일), 열면 채워져 있는 Google Calendar 작성 주소, Apple·Outlook용 .ics 본문, 일정 본문(description). 진행자가 대시보드에서 Google 캘린더를 연결해 뒀으면 addToGoogleCalendar: true로 그 캘린더에 바로 일정을 만든다(googleEvent.htmlLink). 아니면 캘린더 도구가 있을 때 title·startAt·endAt·description을 그대로 넣고, 없으면 googleCalendarUrl을 사용자에게 준다. 60일 안의 일정만 된다.',
      inputSchema: {
        episodeId,
        startAt: z.string().describe('시작 시각, 시간대 포함 ISO-8601 (예: 2026-12-06T20:00:00+09:00)'),
        durationMinutes: z.number().int().optional().describe('길이(분) 15~480, 기본 60'),
        addToGoogleCalendar: z
          .boolean()
          .optional()
          .describe('true면 대시보드에서 연결해 둔 진행자 Google 캘린더에 일정을 바로 만든다(같은 회차는 고친다). 연결이 없으면 CALENDAR_NOT_CONNECTED'),
        guestEmails: z
          .array(z.string())
          .optional()
          .describe('addToGoogleCalendar와 함께 쓸 때만. 적은 주소로 Google이 진행자 이름으로 초대 메일을 보낸다 — 사람이 원할 때만 넣는다'),
      },
    },
    ({ episodeId: id, startAt, durationMinutes, addToGoogleCalendar, guestEmails }) =>
      run(async () => {
        const { startAtMs, endAtMs, guestExpiresAtMs, ...rest } = await getCalendarEventForUser(user, id, {
          startAt,
          durationMinutes,
          addToGoogleCalendar,
          guestEmails,
        });
        return { ...rest, startAt: iso(startAtMs), endAt: iso(endAtMs), guestExpiresAt: iso(guestExpiresAtMs) };
      }),
  );

  server.registerTool(
    'request_assemble',
    {
      title: '결과물 합치기 요청',
      description:
        '끝난 take의 조각들을 사람별 mic.wav · cam.mp4 · screen-NN.mp4와 manifest.json으로 합치는 작업을 대기열에 넣는다(같은 take는 다시 불러도 같은 작업). 녹화 중이거나 업로드가 덜 됐으면 오류(INCOMPLETE_UPLOADS)를 돌려준다. 업로드가 안 끝난 채로 합치려면 사람에게 확인받은 뒤 force를 쓴다. 이미 합치기가 끝난 take는 끝난 결과를 그대로 돌려준다.',
      inputSchema: {
        episodeId,
        takeId,
        force: z.boolean().optional().describe('업로드가 덜 된 트랙이 있어도 올라온 만큼으로 합친다. 기본 false'),
        redo: z.boolean().optional().describe('이미 끝난 결과를 버리고 처음부터 다시 합친다(끝날 때까지 기존 다운로드 주소가 안 보인다). 기본 false'),
      },
    },
    ({ episodeId: id, takeId: take, force, redo }) =>
      run(async () =>
        assembleView(await requestAssembleForUser(user, id, { takeId: take, force }, { reuseSucceeded: redo !== true })),
      ),
  );

  server.registerTool(
    'get_assemble_status',
    {
      title: '합치기 상태 · 다운로드 주소',
      description:
        '합치기 작업 상태(not-requested · queued · running · succeeded · failed)를 돌려준다. succeeded면 files에 파일별 downloadUrl(잠깐만 유효한 서명 주소 — 받을 때마다 새로 조회)이 들어 있다. 30초 이상 간격으로 조회한다.',
      inputSchema: { episodeId, takeId },
      annotations: { readOnlyHint: true },
    },
    ({ episodeId: id, takeId: take }) => run(async () => assembleView(await getAssembleStatusForUser(user, id, take))),
  );

  server.registerTool(
    'get_transcript',
    {
      title: '회의 대본 · 요약',
      description:
        '녹화 중 실시간 전사로 받아 적은 take 대본(말한 사람 이름 · 녹화 0초 기준 시각)과 회의 후 요약을 돌려준다. state가 recording이면 녹화 중(지금까지의 대본), processing이면 녹화가 끝나 요약을 만드는 중(30초 뒤 다시), ready면 끝, none이면 이 take에는 대본이 없다(전사를 쓰지 않은 회차). 대본은 14일 보관된다.',
      inputSchema: { episodeId, takeId },
      annotations: { readOnlyHint: true },
    },
    ({ episodeId: id, takeId: take }) =>
      run(async () => {
        const view = await getTranscriptForUser(user, id, take);
        return {
          episodeId: view.episodeId,
          takeId: view.takeId,
          state: view.state,
          speakers: view.speakers,
          summary: view.summary,
          transcript: view.markdown,
          resultPageUrl: view.resultPageUrl,
        };
      }),
  );

  server.registerTool(
    'get_webhook',
    {
      title: '완료 웹훅 설정 보기',
      description: '합치기 완료·실패 때 호출되는 웹훅 설정과 최근 전송 기록을 돌려준다.',
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    () =>
      run(async () => {
        const res = await getWebhookSettingsForUser(user);
        return { webhook: webhookView(res.webhook), recentDeliveries: res.recentDeliveries.map(deliveryView) };
      }),
  );

  server.registerTool(
    'set_webhook',
    {
      title: '완료 웹훅 설정',
      description:
        '합치기가 끝나면 manifest와 24시간 유효한 다운로드 링크를 JSON POST로 받을 URL을 저장한다(계정당 1개, 덮어쓴다). https 공개 주소만 된다. 응답의 signingSecret으로 X-OnAir-Signature를 검증한다.',
      inputSchema: {
        url: z.string().describe('웹훅을 받을 https URL'),
        events: z
          .array(z.enum(WEBHOOK_SUBSCRIBABLE_EVENTS))
          .optional()
          .describe('받을 이벤트. 기본 ["assemble.succeeded"]. transcript.ready는 녹화가 끝나 대본·요약이 준비됐을 때(대본 전문 포함)'),
        enabled: z.boolean().optional().describe('false면 설정은 두고 발송만 멈춘다. 기본 true'),
        authHeader: z.string().optional().describe('웹훅 요청에 실을 Authorization 헤더 값(예: Bearer xxx). 빼면 기존 값 유지'),
      },
    },
    ({ url, events, enabled, authHeader }) =>
      run(async () => {
        const res = await saveWebhookSettingsForUser(user, {
          url,
          events: events ?? ['assemble.succeeded'],
          enabled: enabled ?? true,
          ...(authHeader !== undefined ? { authHeader } : {}),
        });
        return { webhook: webhookView(res.webhook) };
      }),
  );

  server.registerTool(
    'test_webhook',
    {
      title: '웹훅 테스트 발송',
      description: '저장된 웹훅 URL로 샘플 페이로드(event: webhook.test)를 바로 한 번 보내고 결과를 돌려준다.',
      inputSchema: {},
    },
    () => run(async () => deliveryView(await testWebhookForUser(user))),
  );

  return server;
}
