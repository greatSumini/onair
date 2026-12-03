// 진행자 설문(가입 직후 온보딩 · 첫 결과 후 가치 설문)의 문항·보기와 검증 스키마. 화면 · POST /api/surveys가 함께 쓴다.
// 보기를 바꾸면 SURVEY_VERSION을 올린다 — 저장된 응답은 version으로 나눠 본다.
import { z } from 'zod';

export const SURVEY_VERSION = { onboarding: 1, value: 1 } as const;
export type SurveyKind = keyof typeof SURVEY_VERSION;
export const SURVEY_KINDS = Object.keys(SURVEY_VERSION) as SurveyKind[];

export const OTHER_TEXT_MAX = 80;
export const FREE_TEXT_MAX = 300;

/** 1. 주로 무엇을 녹화하나 (하나) */
export const PURPOSE_OPTIONS = [
  { value: 'podcast_video', label: '팟캐스트·영상 콘텐츠' },
  { value: 'team_meeting', label: '팀 회의' },
  { value: 'external_meeting', label: '고객 미팅 (영업·상담)' },
  { value: 'interview', label: '인터뷰 (채용·사용자 리서치·취재)' },
  { value: 'lecture', label: '강의·세미나' },
  { value: 'other', label: '기타' },
] as const;

/** 2. 녹화한 뒤 무엇을 하나 (여럿) */
export const AFTER_OPTIONS = [
  { value: 'edit_publish', label: '편집해서 올리기' },
  { value: 'transcript_summary', label: '녹취록·요약 정리' },
  { value: 'ai_automation', label: 'AI에 넘겨서 자동 처리 (API·MCP)' },
  { value: 'archive', label: '그냥 보관' },
] as const;

/** 3. 회의 기록에 쓰는 도구 (여럿). none은 다른 보기와 함께 고를 수 없다 */
export const TOOL_OPTIONS = [
  { value: 'zoom', label: 'Zoom 녹화 기능' },
  { value: 'meet', label: 'Google Meet 녹화 기능' },
  { value: 'teams', label: 'Teams 녹화 기능' },
  { value: 'clova_note', label: '클로바노트' },
  { value: 'notion', label: 'Notion' },
  { value: 'tiro', label: '티로' },
  { value: 'obs', label: 'OBS' },
  { value: 'none', label: '아직 따로 기록 안 해요' },
] as const;

/** 4. 어떤 환경에서 쓰나 (하나) */
export const ORG_OPTIONS = [
  { value: 'solo', label: '혼자 써요' },
  { value: 'small_team', label: '팀에서 써요 (2~10명)' },
  { value: 'company', label: '회사·기관에서 써요 (11명 이상)' },
] as const;

/** 5. (선택) 한 번에 몇 명 · 얼마나 자주 — 이전 베타 신청서와 같은 축 */
export const PEOPLE_OPTIONS = [
  { value: '2', label: '2명' },
  { value: '3', label: '3명' },
  { value: '4', label: '4명' },
  { value: '5+', label: '5명 이상' },
] as const;
export const FREQUENCY_OPTIONS = [
  { value: 'weekly', label: '주 1회' },
  { value: 'biweekly', label: '격주' },
  { value: 'monthly', label: '월 1~2회' },
  { value: 'adhoc', label: '수시' },
] as const;

/** 6. (선택) 어디서 알게 됐나 — UTM으로 안 잡히는 지인·커뮤니티 유입 보완 */
export const SOURCE_OPTIONS = [
  { value: 'referral', label: '지인 추천' },
  { value: 'community', label: '커뮤니티·단톡방' },
  { value: 'search', label: '검색' },
  { value: 'sns', label: 'SNS·유튜브' },
  { value: 'other', label: '기타' },
] as const;

/** 가치 설문: 더 쓸 수 없게 되면 얼마나 아쉬운가 (Sean Ellis) */
export const DISAPPOINTMENT_OPTIONS = [
  { value: 'very', label: '많이 아쉬울 것 같아요' },
  { value: 'somewhat', label: '조금 아쉬울 것 같아요' },
  { value: 'not', label: '별로 상관없어요' },
  { value: 'not_using', label: '지금은 안 써요' },
] as const;

type Values<T extends readonly { value: string }[]> = T[number]['value'];
const oneOf = <T extends readonly { value: string }[]>(options: T, message: string) =>
  z.enum(options.map((o) => o.value) as [Values<T>, ...Values<T>[]], { error: message });

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `${max}자까지 적을 수 있어요`)
    .optional()
    .transform((v) => (v ? v : undefined));

export const onboardingAnswersSchema = z
  .object({
    purpose: oneOf(PURPOSE_OPTIONS, '주로 녹화하는 걸 골라 주세요'),
    after: z.array(oneOf(AFTER_OPTIONS, '보기에서 골라 주세요')).min(1, '녹화한 다음에 하는 일을 골라 주세요'),
    tools: z.array(oneOf(TOOL_OPTIONS, '보기에서 골라 주세요')),
    toolsOther: optionalText(OTHER_TEXT_MAX),
    org: oneOf(ORG_OPTIONS, '누구와 쓰는지 골라 주세요'),
    people: oneOf(PEOPLE_OPTIONS, '보기에서 골라 주세요').optional(),
    frequency: oneOf(FREQUENCY_OPTIONS, '보기에서 골라 주세요').optional(),
    source: oneOf(SOURCE_OPTIONS, '보기에서 골라 주세요').optional(),
  })
  .superRefine((v, ctx) => {
    if (v.tools.length === 0 && !v.toolsOther) {
      ctx.addIssue({ code: 'custom', path: ['tools'], message: '회의 기록에 쓰는 도구를 골라 주세요' });
    }
    if (v.tools.includes('none') && (v.tools.length > 1 || v.toolsOther)) {
      ctx.addIssue({ code: 'custom', path: ['tools'], message: "'아직 따로 기록 안 해요'는 다른 도구와 같이 고를 수 없어요" });
    }
  })
  .transform((v) => ({ ...v, after: [...new Set(v.after)], tools: [...new Set(v.tools)] }));

export const valueAnswersSchema = z.object({
  disappointment: oneOf(DISAPPOINTMENT_OPTIONS, '하나를 골라 주세요'),
  alternative: optionalText(FREE_TEXT_MAX),
});

export type OnboardingAnswers = z.output<typeof onboardingAnswersSchema>;
export type ValueAnswers = z.output<typeof valueAnswersSchema>;

/** POST /api/surveys — answers가 null이면 건너뛰기 */
export const submitSurveySchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('onboarding'), answers: onboardingAnswersSchema.nullable() }),
  z.object({ kind: z.literal('value'), answers: valueAnswersSchema.nullable() }),
]);
export type SubmitSurveyRequest = z.input<typeof submitSurveySchema>;
