// POST /api/episodes/[id]/assemble/webhook — 완료/실패된 합치기 작업의 웹훅을 새 24시간 다운로드 링크로 수동 재전송한다.
import { HttpError, assertSameOrigin, handle, json, readJson, requireEpisodeOwner } from '@/server/http';
import { getLatestAssembleJob } from '@/server/jobs';
import { getStorage } from '@/server/storage';
import { dispatchAssembleFailedWebhook, dispatchAssembleSucceededWebhook } from '@/server/webhook';
import { isSafeId } from '@/shared/keys';
import type { ResendAssembleWebhookRequest, ResendAssembleWebhookResponse } from '@/shared/types';

export const dynamic = 'force-dynamic';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  return handle(async () => {
    assertSameOrigin(request);
    const { id } = await context.params;
    if (!isSafeId(id)) throw new HttpError(404, '회차가 없습니다');
    await requireEpisodeOwner(request, id);

    const body = await readJson<ResendAssembleWebhookRequest>(request);
    if (!isSafeId(body?.takeId)) throw new HttpError(400, 'takeId가 올바르지 않습니다');

    const job = await getLatestAssembleJob(id, body.takeId);
    if (!job) throw new HttpError(404, '합치기 작업이 없습니다');
    if (job.state !== 'succeeded' && job.state !== 'failed') {
      throw new HttpError(409, '합치기가 완료되거나 실패한 뒤에만 웹훅을 다시 보낼 수 있습니다');
    }

    const storage = getStorage();
    const delivery =
      job.state === 'succeeded'
        ? await dispatchAssembleSucceededWebhook({ storage, job, force: true, maxAttempts: 1 })
        : await dispatchAssembleFailedWebhook({ storage, job, force: true, maxAttempts: 1 });

    if (!delivery) {
      throw new HttpError(400, '먼저 대시보드에서 웹훅 URL을 설정해 주세요');
    }

    return json<ResendAssembleWebhookResponse>({ delivery });
  });
}
