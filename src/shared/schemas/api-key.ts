// API 키 발급 요청·폼 공통 검증 스키마.
import { z } from 'zod';

export const API_KEY_NAME_MAX = 40;

export const createApiKeySchema = z.object({
  name: z
    .string({ error: '키 이름은 1~40자로 적어 주세요' })
    .trim()
    .min(1, '키 이름은 1~40자로 적어 주세요')
    .max(API_KEY_NAME_MAX, '키 이름은 1~40자로 적어 주세요'),
});
