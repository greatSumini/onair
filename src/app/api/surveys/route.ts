// POST /api/surveys — 진행자 설문(온보딩 · 가치) 응답 또는 건너뛰기를 저장한다. 종류마다 처음 한 번만 남는다.
// 원본은 D1 user_surveys. 세그먼트별 퍼널을 보려고 같은 값을 PostHog 사용자 속성(survey_*)에도 싣는다.
import { trackServerEvent } from '@/server/analytics';
import { saveSurveyResponse } from '@/server/db';
import { assertSameOrigin, handle, json, parseBody, readJson, requireApprovedUser } from '@/server/http';
import { SURVEY_VERSION, submitSurveySchema } from '@/shared/schemas/survey';

export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<Response> {
  return handle(async () => {
    assertSameOrigin(request);
    const user = await requireApprovedUser(request);
    const body = parseBody(submitSurveySchema, await readJson<unknown>(request));
    const version = SURVEY_VERSION[body.kind];
    const saved = await saveSurveyResponse({ userId: user.id, kind: body.kind, version, answers: body.answers });

    if (saved) {
      if (body.answers === null) {
        trackServerEvent(user.id, 'survey_skipped', { kind: body.kind, version });
      } else {
        const traits = Object.fromEntries(
          Object.entries(body.answers)
            .filter(([, v]) => v !== undefined)
            .map(([k, v]) => [`survey_${k}`, v]),
        );
        trackServerEvent(user.id, 'survey_answered', { kind: body.kind, version, ...traits, $set: traits });
      }
    }
    return json({ ok: true as const, saved });
  });
}
