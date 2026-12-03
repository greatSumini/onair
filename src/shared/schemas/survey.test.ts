import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { onboardingAnswersSchema, submitSurveySchema, valueAnswersSchema } from './survey';

const base = { purpose: 'team_meeting', after: ['transcript_summary'], tools: ['zoom'], org: 'small_team' };

describe('shared/schemas/survey 설문 응답 검증', () => {
  it('1~4번만 답해도 통과하고 중복 선택은 하나로 합친다', () => {
    const r = onboardingAnswersSchema.parse({ ...base, tools: ['zoom', 'zoom', 'clova_note'] });
    assert.deepEqual(r.tools, ['zoom', 'clova_note']);
    assert.equal(r.people, undefined);
  });

  it('회의 기록 도구는 보기나 직접 입력 중 하나가 있어야 한다', () => {
    assert.equal(onboardingAnswersSchema.safeParse({ ...base, tools: [] }).success, false);
    assert.equal(onboardingAnswersSchema.safeParse({ ...base, tools: [], toolsOther: '  ' }).success, false);
    assert.equal(onboardingAnswersSchema.parse({ ...base, tools: [], toolsOther: ' Otter ' }).toolsOther, 'Otter');
  });

  it("'아직 따로 기록 안 해요'는 다른 도구·직접 입력과 함께 고를 수 없다", () => {
    assert.equal(onboardingAnswersSchema.safeParse({ ...base, tools: ['none'] }).success, true);
    assert.equal(onboardingAnswersSchema.safeParse({ ...base, tools: ['none', 'zoom'] }).success, false);
    assert.equal(onboardingAnswersSchema.safeParse({ ...base, tools: ['none'], toolsOther: 'Otter' }).success, false);
  });

  it('보기에 없는 값은 막는다', () => {
    assert.equal(onboardingAnswersSchema.safeParse({ ...base, purpose: 'dating' }).success, false);
    assert.equal(onboardingAnswersSchema.safeParse({ ...base, after: [] }).success, false);
  });

  it('가치 설문은 아쉬운 정도가 필수이고 대안은 선택이다', () => {
    assert.equal(valueAnswersSchema.safeParse({ alternative: 'Zoom' }).success, false);
    assert.equal(valueAnswersSchema.parse({ disappointment: 'very', alternative: '' }).alternative, undefined);
  });

  it('answers가 null이면 건너뛰기로 받는다', () => {
    assert.deepEqual(submitSurveySchema.parse({ kind: 'value', answers: null }), { kind: 'value', answers: null });
    assert.equal(submitSurveySchema.safeParse({ kind: 'nps', answers: null }).success, false);
  });
});
