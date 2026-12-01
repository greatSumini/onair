import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { deriveTakeSummary, earliestTrackMeta, participantSkewMs } from './summary';
import type { Take, TrackKind, TrackMeta, TrackStatus } from './types';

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
