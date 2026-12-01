// POST/GET /api/episodes/[id]/assemble — 회차 소유자의 합치기 작업 등록(멱등) · 상태 및 완성본 Presigned GET URL 조회.
import { getUserWebhook, listJobWebhookDeliveries } from '@/server/db';
import { loadEnv } from '@/server/env';
import { findIncompleteTracks, getEpisode, listParticipants, listTrackStatus } from '@/server/episodes';
import { HttpError, assertSameOrigin, handle, json, readJson, requireEpisodeOwner } from '@/server/http';
import { JobConflictError, enqueueAssembleJob, getLatestAssembleJob, getQueuePosition } from '@/server/jobs';
import { getStorage, type Storage } from '@/server/storage';
import { isSafeId } from '@/shared/keys';
import type {
  ApiError,
  AssembleJob,
  AssembleRequest,
  AssembleStatusResponse,
  WebhookDelivery,
} from '@/shared/types';

export const dynamic = 'force-dynamic';

async function loadWebhookMeta(
  ownerId: string,
  jobId: string | null,
): Promise<{ webhookConfigured: boolean; webhookDeliveries: WebhookDelivery[] }> {
  try {
    const [config, deliveries] = await Promise.all([
      getUserWebhook(ownerId),
      jobId ? listJobWebhookDeliveries(jobId, 5) : Promise.resolve([]),
    ]);
    return {
      webhookConfigured: Boolean(config),
      webhookDeliveries: deliveries,
    };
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
  if (!job) {
    return { job: null, queuePosition: 0, files: [], retentionDays, ...webhookMeta };
  }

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

export async function GET(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  return handle(async () => {
    const { id } = await context.params;
    if (!isSafeId(id)) throw new HttpError(404, '회차가 없습니다');
    const { access } = await requireEpisodeOwner(request, id);

    const takeId = new URL(request.url).searchParams.get('takeId');
    if (!isSafeId(takeId)) throw new HttpError(400, 'takeId가 올바르지 않습니다');

    const job = await getLatestAssembleJob(id, takeId);
    return json<AssembleStatusResponse>(await buildAssembleStatus(getStorage(), job, access.ownerId));
  });
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  return handle(async () => {
    assertSameOrigin(request);
    const { id } = await context.params;
    if (!isSafeId(id)) throw new HttpError(404, '회차가 없습니다');
    const { user, access } = await requireEpisodeOwner(request, id);

    const body = await readJson<AssembleRequest>(request);
    if (!isSafeId(body?.takeId)) throw new HttpError(400, 'takeId가 올바르지 않습니다');
    const rawIdem = typeof body.idempotencyKey === 'string' ? body.idempotencyKey.trim() : undefined;
    if (rawIdem !== undefined && rawIdem.length > 128) {
      throw new HttpError(400, 'idempotencyKey가 너무 깁니다');
    }

    const storage = getStorage();
    const episode = await getEpisode(storage, id);
    const take = episode?.takes.find((t) => t.id === body.takeId);
    if (!episode || !take) throw new HttpError(404, 'take가 없습니다');
    if (take.stoppedAtMs === null) {
      throw new HttpError(409, '녹화가 끝난 뒤에 합치기를 시작할 수 있습니다');
    }

    if (body.force !== true) {
      const [participants, tracks] = await Promise.all([
        listParticipants(storage, id),
        listTrackStatus(storage, id, body.takeId),
      ]);
      const incompleteTracks = findIncompleteTracks(take, participants, tracks);
      if (tracks.length === 0 || incompleteTracks.length > 0) {
        return json<ApiError>(
          {
            error:
              tracks.length === 0
                ? '아직 업로드된 녹화 트랙이 없습니다. 업로드가 끝난 뒤 다시 시도해 주세요'
                : '업로드가 완료되지 않은 트랙이 있습니다. 모두 올라올 때까지 기다리거나 강제 합치기를 선택해 주세요',
            code: 'INCOMPLETE_UPLOADS',
            incompleteTracks,
          },
          409,
        );
      }
    }

    let job: AssembleJob;
    try {
      ({ job } = await enqueueAssembleJob({
        episodeId: id,
        takeId: body.takeId,
        ownerId: user.id,
        idempotencyKey: rawIdem || undefined,
      }));
    } catch (error) {
      if (error instanceof JobConflictError) throw new HttpError(429, error.message);
      throw error;
    }
    if (job.episodeId !== id || job.takeId !== body.takeId) {
      throw new HttpError(409, '이미 다른 작업에 사용된 idempotencyKey입니다');
    }

    return json<AssembleStatusResponse>(await buildAssembleStatus(storage, job, access.ownerId));
  });
}
