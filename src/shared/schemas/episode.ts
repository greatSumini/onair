// 회차 생성 요청·폼 공통 검증 스키마 (클라이언트 RHF + 서버 POST /api/episodes 단일 소스).
import { z } from 'zod';

export const EPISODE_NAME_MAX = 80;

export const createEpisodeSchema = z.object({
  name: z
    .string({ error: '회차 이름은 1~80자로 적어 주세요' })
    .trim()
    .min(1, '회차 이름은 1~80자로 적어 주세요')
    .max(EPISODE_NAME_MAX, '회차 이름은 1~80자로 적어 주세요'),
});

export type CreateEpisodeFormValues = z.input<typeof createEpisodeSchema>;
