// Media Worker 오류 수집(Sentry). DSN(SENTRY_DSN 또는 NEXT_PUBLIC_SENTRY_DSN)이 없으면 아무것도 보내지 않는다.
// 웹과 같은 프로젝트(onair-web)에 runtime=worker 태그로 보내고, 새 이슈 알림은 웹과 같은 경로(Sentry → /api/sentry/webhook → #onair-dev)를 탄다.
// 보내는 것: 합치기 최종 실패(재시도 소진), 같은 루프 오류가 연달아 LOOP_ERROR_STREAK번 난 경우. 일시적인 네트워크 끊김은 보내지 않는다.
import * as Sentry from '@sentry/node';

export const LOOP_ERROR_STREAK = 5;

let enabled = false;

/** 오류 문구에 섞인 파일 경로·저장소 키(참가자 이름 폴더가 들어간다)를 지운다 */
export function scrubPaths(text: string): string {
  return text.replace(/[^\s'"`()<>,]*\/[^\s'"`()<>,]*/g, '<path>');
}

function scrubEvent<T extends Sentry.ErrorEvent>(event: T): T {
  if (event.message) event.message = scrubPaths(event.message);
  for (const ex of event.exception?.values ?? []) {
    if (ex.value) ex.value = scrubPaths(ex.value);
  }
  for (const crumb of event.breadcrumbs ?? []) {
    if (crumb.message) crumb.message = scrubPaths(crumb.message);
    crumb.data = undefined;
  }
  return event;
}

export function initWorkerSentry(): boolean {
  const dsn = process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN;
  if (!dsn) return false;
  Sentry.init({
    dsn,
    environment: process.env.SENTRY_ENVIRONMENT ?? 'production',
    serverName: 'media-worker',
    initialScope: { tags: { runtime: 'worker' } },
    tracesSampleRate: 0,
    dataCollection: { userInfo: false, cookies: false, httpBodies: [] },
    beforeSend: scrubEvent,
  });
  enabled = true;
  return true;
}

export interface FailedJobContext {
  id: string;
  episodeId: string;
  takeId: string;
  attempt: number;
}

/** 재시도를 다 쓰고 failed로 끝난 합치기만 보낸다 */
export function captureJobFailure(error: unknown, job: FailedJobContext): void {
  if (!enabled) return;
  Sentry.withScope((scope) => {
    scope.setTag('stage', 'assemble');
    scope.setTag('job_id', job.id);
    scope.setTag('episode_id', job.episodeId);
    scope.setContext('job', { takeId: job.takeId, attempt: job.attempt });
    Sentry.captureException(error);
  });
}

/** 같은 루프 오류가 연달아 날 때 연속 LOOP_ERROR_STREAK번째에 한 번만 보낸다. 성공(또는 다른 오류)이 끼면 다시 센다 */
export function createLoopErrorReporter(
  report: (error: unknown, streak: number) => void = (error, streak) => {
    if (!enabled) return;
    Sentry.withScope((scope) => {
      scope.setTag('stage', 'loop');
      scope.setContext('loop', { consecutiveFailures: streak });
      Sentry.captureException(error);
    });
  },
) {
  let lastKey = '';
  let streak = 0;
  return {
    failure(error: unknown) {
      const key = error instanceof Error ? `${error.name}:${error.message}` : String(error);
      streak = key === lastKey ? streak + 1 : 1;
      lastKey = key;
      if (streak === LOOP_ERROR_STREAK) report(error, streak);
    },
    success() {
      lastKey = '';
      streak = 0;
    },
  };
}

export async function captureFatal(error: unknown): Promise<void> {
  if (!enabled) return;
  Sentry.withScope((scope) => {
    scope.setTag('stage', 'fatal');
    Sentry.captureException(error);
  });
  await Sentry.flush(5_000);
}

/** 운영 데이터를 건드리지 않고 알림 경로만 확인하는 시험 이벤트 */
export async function sendTestEvent(): Promise<string | undefined> {
  if (!enabled) return undefined;
  const id = Sentry.withScope((scope) => {
    scope.setTag('stage', 'selftest');
    return Sentry.captureException(new Error(`Media Worker Sentry 연결 시험 ${new Date().toISOString()}`));
  });
  await Sentry.flush(5_000);
  return id;
}
