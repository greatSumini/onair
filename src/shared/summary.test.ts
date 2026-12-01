import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  STOP_GRACE_MS,
  buildTakeRows,
  deriveTakeSummary,
  earliestTrackMeta,
  formatBytes,
  formatDateTime,
  participantSkewMs,
  trackCellState,
} from './summary';
import type { EpisodeStatus, Take, TrackKind, TrackMeta, TrackStatus } from './types';

function makeMeta(
  overrides: Partial<TrackMeta> & { participantId: string; trackId: string; kind: TrackKind; startedAtMs: number },
): TrackMeta {
  return {
    episodeId: 'ep-1',
    takeId: 't01',
    mimeType: overrides.kind === 'mic' ? 'audio/webm;codecs=opus' : 'video/webm;codecs=vp9',
    endedAtMs: overrides.startedAtMs + 10_000,
    chunkCount: 3,
    timesliceMs: 4_000,
    hasAudio: overrides.kind === 'mic',
    width: overrides.kind === 'mic' ? null : 1280,
    height: overrides.kind === 'mic' ? null : 720,
    ...overrides,
  };
}

function makeTrack(
  participantId: string,
  trackId: string,
  kind: TrackKind,
  startedAtMs: number | null,
  options?: { takeId?: string; bytes?: number },
): TrackStatus {
  const takeId = options?.takeId ?? 't01';
  return {
    takeId,
    participantId,
    trackId,
    meta: startedAtMs === null ? null : makeMeta({ takeId, participantId, trackId, kind, startedAtMs }),
    uploadedChunks: 3,
    bytes: options?.bytes ?? 1_000,
  };
}

describe('summary skew 계산 및 earliestTrackMeta', () => {
  const take: Take = { id: 't01', startAtMs: 10_000, stoppedAtMs: 70_000 };

  it('정상 -01 트랙들의 maxSkewMs, durationMs, totalBytes를 정확히 계산한다', () => {
    const tracks: TrackStatus[] = [
      makeTrack('p1', 'mic-01', 'mic', 10_050, { bytes: 2_000 }),
      makeTrack('p1', 'cam-01', 'cam', 10_120, { bytes: 5_000 }),
      makeTrack('p2', 'mic-01', 'mic', 9_850, { bytes: 3_000 }),
      makeTrack('p2', 'cam-01', 'cam', 10_080, { bytes: 6_000 }),
    ];
    const summary = deriveTakeSummary(take, tracks);
    assert.equal(summary.durationMs, 60_000);
    assert.equal(summary.maxSkewMs, 150);
    assert.equal(summary.totalBytes, 16_000);
  });

  it('-01 없이 -02만 있는 경우에도 -02의 유효 meta로 skew를 계산한다', () => {
    const tracks: TrackStatus[] = [
      makeTrack('p1', 'mic-02', 'mic', 10_240),
      makeTrack('p1', 'cam-02', 'cam', 10_180),
    ];
    assert.equal(earliestTrackMeta(tracks, 't01', 'p1', 'mic')?.trackId, 'mic-02');
    assert.equal(deriveTakeSummary(take, tracks).maxSkewMs, 240);
    assert.equal(participantSkewMs(take, tracks, 'p1'), 240);
  });

  it('다중 구간(mic-01 + mic-02)에서 후속 구간이 훨씬 늦게 시작해도 가장 이른 구간 기준으로 계산한다', () => {
    const tracks: TrackStatus[] = [
      makeTrack('p1', 'mic-02', 'mic', 45_000),
      makeTrack('p1', 'mic-01', 'mic', 10_090),
      makeTrack('p1', 'cam-01', 'cam', 10_110),
    ];
    assert.equal(earliestTrackMeta(tracks, 't01', 'p1', 'mic')?.trackId, 'mic-01');
    assert.equal(deriveTakeSummary(take, tracks).maxSkewMs, 110);
    assert.equal(participantSkewMs(take, tracks, 'p1'), 90);
  });

  it('startedAtMs가 동점이면 trackId 사전순으로 앞선 meta를 선택하고, meta가 null인 트랙은 건너뛴다', () => {
    const tracks: TrackStatus[] = [
      makeTrack('p1', 'mic-01', 'mic', null),
      makeTrack('p1', 'mic-03', 'mic', 10_200),
      makeTrack('p1', 'mic-02', 'mic', 10_200),
    ];
    const earliest = earliestTrackMeta(tracks, 't01', 'p1', 'mic');
    assert.equal(earliest?.trackId, 'mic-02');
  });

  it('screen 트랙은 maxSkewMs 계산에서 제외하고 totalBytes에는 포함한다', () => {
    const tracks: TrackStatus[] = [
      makeTrack('p1', 'mic-01', 'mic', 10_040, { bytes: 1_000 }),
      makeTrack('p1', 'screen-01', 'screen', 55_000, { bytes: 9_000 }),
    ];
    const summary = deriveTakeSummary(take, tracks);
    assert.equal(summary.maxSkewMs, 40);
    assert.equal(summary.totalBytes, 10_000);
  });

  it('participantSkewMs는 mic 우선, 없으면 cam 폴백, 둘 다 없거나 다른 take면 null을 반환한다', () => {
    const tracks: TrackStatus[] = [
      makeTrack('p1', 'mic-01', 'mic', 9_920),
      makeTrack('p1', 'cam-01', 'cam', 10_300),
      makeTrack('p2', 'cam-02', 'cam', 10_175),
      makeTrack('p3', 'screen-01', 'screen', 12_000),
      makeTrack('p4', 'mic-01', 'mic', 10_050, { takeId: 't02' }),
    ];
    assert.equal(participantSkewMs(take, tracks, 'p1'), -80);
    assert.equal(participantSkewMs(take, tracks, 'p2'), 175);
    assert.equal(participantSkewMs(take, tracks, 'p3'), null);
    assert.equal(participantSkewMs(take, tracks, 'p4'), null);
  });
});

describe('formatBytes / formatDateTime', () => {
  it('formatBytes는 0 이하를 0KB로 표시하고 KB/MB/GB 단위를 반올림한다', () => {
    assert.equal(formatBytes(0), '0KB');
    assert.equal(formatBytes(-512), '0KB');
    assert.equal(formatBytes(100), '1KB');
    assert.equal(formatBytes(12_400), '12KB');
    assert.equal(formatBytes(1_500_000), '2MB');
    assert.equal(formatBytes(2_500_000_000), '2.5GB');
  });

  it('formatDateTime은 로컬 시계 기준 YYYY.MM.DD HH:MM 형식을 반환한다', () => {
    assert.equal(formatDateTime(new Date(2026, 11, 1, 23, 5).getTime()), '2026.12.01 23:05');
    assert.equal(formatDateTime(new Date(2026, 0, 9, 4, 7).getTime()), '2026.01.09 04:07');
  });
});

describe('trackCellState / buildTakeRows', () => {
  const stoppedTake: Take = { id: 't01', startAtMs: 10_000, stoppedAtMs: 70_000 };
  const liveTake: Take = { id: 't01', startAtMs: 10_000, stoppedAtMs: null };

  it('trackCellState는 완료 · 올리는 중 · 유예 초과 끊김 상태를 구분한다', () => {
    const doneTrack: TrackStatus = {
      takeId: 't01',
      participantId: 'p1',
      trackId: 'mic-01',
      meta: makeMeta({ participantId: 'p1', trackId: 'mic-01', kind: 'mic', startedAtMs: 10_010, chunkCount: 3 }),
      uploadedChunks: 3,
      bytes: 4_000,
    };
    const partialTrack: TrackStatus = { ...doneTrack, uploadedChunks: 2 };
    const noChunkCountTrack: TrackStatus = {
      ...doneTrack,
      meta: makeMeta({ participantId: 'p1', trackId: 'mic-01', kind: 'mic', startedAtMs: 10_010, chunkCount: null, endedAtMs: null }),
      uploadedChunks: 2,
    };
    const missingMetaTrack: TrackStatus = { ...doneTrack, meta: null, uploadedChunks: 1 };

    assert.equal(trackCellState(doneTrack, stoppedTake, 75_000), 'done');
    assert.equal(trackCellState(partialTrack, stoppedTake, 120_000), 'uploading');
    assert.equal(trackCellState(noChunkCountTrack, liveTake, 120_000), 'uploading');
    assert.equal(trackCellState(noChunkCountTrack, stoppedTake, 70_000 + STOP_GRACE_MS), 'uploading');
    assert.equal(trackCellState(noChunkCountTrack, stoppedTake, 70_000 + STOP_GRACE_MS + 1), 'broken');
    assert.equal(trackCellState(missingMetaTrack, stoppedTake, 70_000 + STOP_GRACE_MS + 1), 'broken');
  });

  it('buildTakeRows는 참가자 순서를 유지하고 다중 구간을 합산하며 더 심각한 상태를 우선한다', () => {
    const status: EpisodeStatus = {
      episode: { id: 'ep-1', name: 'EP01', createdAtMs: 1_000, takes: [stoppedTake] },
      role: 'host',
      participants: [
        { id: 'p1', displayName: '진행자', role: 'host', joinedAtMs: 1_000 },
        { id: 'p2', displayName: '게스트', role: 'guest', joinedAtMs: 2_000 },
      ],
      tracks: [
        // p2가 먼저 나와도 participants 순서(p1 → p2 → 미등록 p3)대로 정렬되어야 함
        {
          takeId: 't01',
          participantId: 'p2',
          trackId: 'cam-01',
          meta: makeMeta({ participantId: 'p2', trackId: 'cam-01', kind: 'cam', startedAtMs: 10_080, chunkCount: 4 }),
          uploadedChunks: 2,
          bytes: 8_000,
        },
        {
          takeId: 't01',
          participantId: 'p1',
          trackId: 'mic-01',
          meta: makeMeta({ participantId: 'p1', trackId: 'mic-01', kind: 'mic', startedAtMs: 10_020, chunkCount: 3 }),
          uploadedChunks: 3,
          bytes: 2_000,
        },
        {
          takeId: 't01',
          participantId: 'p1',
          trackId: 'mic-02',
          meta: null,
          uploadedChunks: 1,
          bytes: 500,
        },
        // 다른 take의 트랙은 제외되어야 함
        makeTrack('p1', 'cam-01', 'cam', 10_050, { takeId: 't02', bytes: 9_999 }),
        // participants 목록에 없는 참가자는 participantId를 이름으로 폴백
        makeTrack('p3', 'screen-01', 'screen', 12_000, { bytes: 3_000 }),
      ],
      serverNowMs: 70_000 + STOP_GRACE_MS + 5_000,
    };

    const rows = buildTakeRows(status, stoppedTake);
    assert.deepEqual(
      rows.map((r) => r.participantId),
      ['p1', 'p2', 'p3'],
    );

    assert.equal(rows[0].name, '진행자');
    assert.equal(rows[0].skewMs, 20);
    assert.deepEqual(rows[0].cells.mic, { state: 'broken', pieces: 2, chunks: 4, bytes: 2_500 });
    assert.equal(rows[0].cells.cam, undefined);

    assert.equal(rows[1].name, '게스트');
    assert.equal(rows[1].skewMs, 80);
    assert.deepEqual(rows[1].cells.cam, { state: 'uploading', pieces: 1, chunks: 2, bytes: 8_000 });

    assert.equal(rows[2].name, 'p3');
    assert.equal(rows[2].skewMs, null);
    assert.deepEqual(rows[2].cells.screen, { state: 'done', pieces: 1, chunks: 3, bytes: 3_000 });
  });
});
