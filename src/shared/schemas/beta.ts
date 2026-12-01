// 오픈베타 신청서 폼·API 공통 검증 스키마 (클라이언트 RHF + 서버 POST /api/beta/apply 단일 소스).
import { z } from 'zod';

export const BETA_CHANNEL_NAME_MAX = 80;
export const BETA_FREQUENCY_MAX = 40;
export const BETA_NOTE_MAX = 500;
export const BETA_PEOPLE_MIN = 1;
export const BETA_PEOPLE_MAX = 12;

export const BETA_PEOPLE_OPTIONS = [2, 3, 4, 5, 6] as const;
export const BETA_FREQUENCY_OPTIONS = ['주 1회', '격주', '월 1~2회', '수시'] as const;

const channelNameField = z
  .string({ error: '채널/프로그램 이름은 1~80자로 적어 주세요' })
  .trim()
  .min(1, '채널 또는 팟캐스트 이름을 입력해 주세요.')
  .max(BETA_CHANNEL_NAME_MAX, `채널/프로그램 이름은 1~${BETA_CHANNEL_NAME_MAX}자로 적어 주세요`);

const peopleCountField = z
  .number({ error: `참여 인원은 ${BETA_PEOPLE_MIN}~${BETA_PEOPLE_MAX} 사이의 정수로 입력해 주세요` })
  .int(`참여 인원은 ${BETA_PEOPLE_MIN}~${BETA_PEOPLE_MAX} 사이의 정수로 입력해 주세요`)
  .min(BETA_PEOPLE_MIN, `참여 인원은 ${BETA_PEOPLE_MIN}~${BETA_PEOPLE_MAX} 사이의 정수로 입력해 주세요`)
  .max(BETA_PEOPLE_MAX, `참여 인원은 ${BETA_PEOPLE_MIN}~${BETA_PEOPLE_MAX} 사이의 정수로 입력해 주세요`);

const frequencyField = z
  .string({ error: `녹음 빈도는 1~${BETA_FREQUENCY_MAX}자로 적어 주세요` })
  .trim()
  .min(1, `녹음 빈도는 1~${BETA_FREQUENCY_MAX}자로 적어 주세요`)
  .max(BETA_FREQUENCY_MAX, `녹음 빈도는 1~${BETA_FREQUENCY_MAX}자로 적어 주세요`);

const noteField = z
  .string({ error: '메모 형식이 올바르지 않습니다' })
  .trim()
  .max(BETA_NOTE_MAX, `메모는 ${BETA_NOTE_MAX}자 이내로 입력해 주세요.`);

const websiteHoneypotField = z.string({ error: '잘못된 요청입니다' }).max(0, '잘못된 요청입니다');

/** 클라이언트 오픈베타 신청 폼 스키마 */
export const betaApplyFormSchema = z.object({
  channelName: channelNameField,
  peopleCount: peopleCountField,
  frequency: frequencyField,
  note: noteField,
  website: websiteHoneypotField,
});

export type BetaApplyFormValues = z.input<typeof betaApplyFormSchema>;

/** 서버 POST /api/beta/apply 요청 스키마 (선택/null 필드 정규화 포함) */
export const betaApplyRequestSchema = z.object({
  channelName: channelNameField,
  peopleCount: peopleCountField,
  frequency: frequencyField,
  note: noteField
    .nullish()
    .transform((value) => value ?? ''),
  website: websiteHoneypotField
    .nullish()
    .transform((value) => value ?? ''),
});

export type BetaApplyParsedRequest = z.output<typeof betaApplyRequestSchema>;
