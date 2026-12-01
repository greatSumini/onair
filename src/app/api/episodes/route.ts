// POST /api/episodes — 승인된 진행자의 회차 생성(월간 한도 적용), GET /api/episodes — 내 회차 목록과 한도 조회.
import { countOwnerEpisodesSince, createEpisodeAccess, listOwnerEpisodeAccess } from '@/server/db';
import { loadEnv } from '@/server/env';
import { createEpisode, deleteEpisodeMeta, getEpisode } from '@/server/episodes';
import { HttpError, assertSameOrigin, handle, json, parseBody, readJson, requireApprovedUser } from '@/server/http';
import { getStorage } from '@/server/storage';
import { guestInvitePath } from '@/server/token';
import { startOfCurrentMonthKstMs } from '@/shared/date';
import { createEpisodeSchema } from '@/shared/schemas/episode';
import type { EpisodeWithLinks, ListEpisodesResponse } from '@/shared/types';

export const dynamic = 'force-dynamic';

/** 승인된 진행자 세션으로 회차를 만든다. 월간 한도 초과 시 429, 이름이 1~80자가 아니면 400 */
export async function POST(request: Request): Promise<Response> {
  return handle(async () => {
    assertSameOrigin(request);
    const user = await requireApprovedUser(request);
    const env = loadEnv();

    const usedThisMonth = await countOwnerEpisodesSince(user.id, startOfCurrentMonthKstMs());
    if (!user.isAdmin && usedThisMonth >= env.beta.monthlyEpisodeLimit) {
      throw new HttpError(429, `이번 달 회차 생성 한도(${env.beta.monthlyEpisodeLimit}개)에 도달했습니다`);
    }

    const raw = await readJson<unknown>(request);
    const { name } = parseBody(createEpisodeSchema, raw);

    const storage = getStorage();
    const episode = await createEpisode(storage, name);
    let access;
    try {
      access = await createEpisodeAccess({
        episodeId: episode.id,
        ownerId: user.id,
        maxParticipants: env.beta.maxParticipants,
      });
    } catch (error) {
      await deleteEpisodeMeta(storage, episode.id).catch(() => undefined);
      throw error;
    }

    return json<EpisodeWithLinks>({
      episode,
      hostPath: `/${episode.id}`,
      guestPath: guestInvitePath(episode.id, access.inviteVersion),
    });
  });
}

/** 로그인된 진행자가 소유한 회차 목록과 이번 달 사용 한도를 돌려준다 */
export async function GET(request: Request): Promise<Response> {
  return handle(async () => {
    const user = await requireApprovedUser(request);
    const env = loadEnv();
    const storage = getStorage();

    const [accesses, usedThisMonth] = await Promise.all([
      listOwnerEpisodeAccess(user.id),
      countOwnerEpisodesSince(user.id, startOfCurrentMonthKstMs()),
    ]);

    const loaded = await Promise.all(
      accesses.map(async (access): Promise<EpisodeWithLinks | null> => {
        const episode = await getEpisode(storage, access.episodeId);
        if (!episode) return null;
        return {
          episode,
          hostPath: `/${episode.id}`,
          guestPath: guestInvitePath(episode.id, access.inviteVersion),
        };
      }),
    );
    const episodes = loaded.filter((item): item is EpisodeWithLinks => item !== null);

    return json<ListEpisodesResponse>({
      episodes,
      quota: {
        usedThisMonth,
        monthlyLimit: env.beta.monthlyEpisodeLimit,
        maxParticipants: env.beta.maxParticipants,
      },
    });
  });
}
