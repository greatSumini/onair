---
author_id: choesumin
created_at: 2026-12-01T21:00:00+09:00
status: completed
project: podcast-room
project_docs_id: research-notes
---

# 조사 노트 — 녹화 형식 · 조각 이어붙이기 · ffmpeg · LiveKit · 화면 공유

조사 트랙 R(`docs/ORCHESTRATION.md`)의 결과. 잎 A(녹화)·C(통화)·E(CLI 합치기)와 selftest가 그대로 쓰는 것을 목표로 한다.

- **실측 환경**: macOS(Darwin 25.3) · Google Chrome **158.0.8127.38** · playwright-core 1.65.1 · ffmpeg 9.0.2 · livekit-client 2.25.0 · livekit-server-sdk 2.20.1
- 실측 스크립트·원본 조각: 이 맥의 `/tmp/pr-research/` (`rec.mjs` 녹화, `conv-audio.sh`·`conv-video.sh` 변환, `display.mjs` 화면 공유, `mute.mjs` 음소거, `token.mjs` 토큰). 레포에는 넣지 않았다.
- 표기: **[실측]** 이 맥에서 직접 돌려 확인 · **[코드]** 설치된 패키지의 타입·소스를 읽어 확인(실행은 안 함) · **[미검증]** 추측

## 0. 한눈에 (구현자가 고를 값)

| 항목 | 권장값 | 근거 |
|---|---|---|
| 마이크 녹화 | `audio/webm;codecs=opus`, `audioBitsPerSecond: 128000`, `start(4000)` | [실측] 4초마다 조각, 이어 붙이면 재생 |
| 카메라 녹화 | `video/webm;codecs=h264` + **`videoKeyFrameIntervalDuration: 2000`**, `start(4000)` | [실측] 4초마다 조각. 키프레임 간격을 정해야 조각이 빠졌을 때 2초 안에 복구 |
| mp4 직접 녹화 | 가능하지만 **`videoKeyFrameIntervalDuration` 없이는 4초 조각이 안 나온다** | [실측] 아래 §2 |
| 화면 공유 | `getDisplayMedia({ video: true, audio: true, monitorTypeSurfaces: 'exclude', selfBrowserSurface: 'exclude', surfaceSwitching: 'include' })` | [실측] exclude가 받아들여지고 자동 선택이 탭으로 감 |
| 음소거·카메라 끄기 | 우리가 만든 MediaStreamTrack을 `publishTrack`으로 올리고 `publication.mute()` 또는 `track.enabled=false` | [실측] enabled=false 동안 녹화는 무음·검은 화면으로 이어짐 / [코드] 직접 올린 트랙은 LiveKit이 stop하지 않음 |
| CLI 변환 | 오디오 `aresample=async=1:first_pts=0`, 영상 `fps=30` | [실측] 조각이 빠져도 길이가 안 줄어듦 |
| 시험 자동화 | `--use-fake-ui-for-media-stream --use-fake-device-for-media-stream` (+탭 고르기는 `--auto-select-tab-capture-source-by-title=<탭 제목>`) | [실측] §6 |

## 1. `MediaRecorder.isTypeSupported` — Chrome 158 [실측]

| mimeType | 결과 |
|---|---|
| `video/mp4;codecs=avc1.640028` | true |
| `video/mp4;codecs=avc1.640028,mp4a.40.2` | true |
| `video/webm;codecs=h264` | true |
| `video/webm;codecs=vp9` | true |
| `video/webm;codecs=vp8` | true |
| `audio/webm;codecs=opus` | true |
| `audio/mp4;codecs=mp4a.40.2` | true |
| `video/x-matroska;codecs=avc1` | true |
| (참고) `video/mp4;codecs=avc1`, `video/mp4`, `avc3.640028`, `av01`, `video/webm;codecs=av1`, `audio/webm;codecs=pcm`, `audio/mp4;codecs=opus`, `video/x-matroska;codecs=avc1,opus` | 모두 true |
| (참고) `video/mp4;codecs=hvc1` | **false** |

- `new MediaRecorder(s, { mimeType: 'video/webm;codecs=h264' })`의 `recorder.mimeType`과 Blob type은 **`video/x-matroska;codecs=avc1`**로 바뀌어 나온다. ffprobe는 `matroska,webm`으로 읽는다. 업로드 메타·확장자를 `recorder.mimeType`으로 정하면 `.mkv`가 맞다(내용은 같다).
- 다른 mimeType은 요청한 문자열 그대로 `recorder.mimeType`에 나온다.
- PLAN의 미검증 "Chrome이 처음부터 mp4로 녹화할 수 있는지" → **할 수 있다**(H.264, H.264+AAC, AAC 단독 모두). 단 조각 나오는 방식이 다르다(§2).

## 2. `recorder.start(4000)` 조각 이어붙이기 [실측]

가짜 장치(`--use-fake-device-for-media-stream`)로 20~30초 녹화, `ondataavailable`의 Blob을 순서대로 파일로 저장해 `cat chunk-* > full` 후 ffprobe/ffmpeg.

### 조각이 나오는 시각 (녹화 시작부터 ms)

| 형식 | 조각 시각 | 조각 크기 |
|---|---|---|
| `audio/webm;codecs=opus` 128k | 4011, 8031, 12050, 16071, 20011(stop) | 56K, 65K, 65K, 65K, 64K |
| `audio/mp4;codecs=mp4a.40.2` | 4030, 8041, 12051, 16060, 20011 | **667B(헤더만)**, 66K, 44K … |
| `video/webm;codecs=h264` | 4185, 8295, 12471, 16473, 20003 | 108K, 69K, … |
| `video/webm;codecs=vp9` | 4173, 8292, 12464, 16466, 20080 | 정상 |
| **`video/mp4;codecs=avc1.640028` (옵션 없음)** | **18951, 20080** (30초 녹화 땐 19038, 30067) | 754B, 나머지 전부 |
| `video/mp4;codecs=avc1.640028` + `videoKeyFrameIntervalDuration: 2000` | 4377, 8580, 12746, 16905, 21056, 25244, 29517, 30067 | 754B(헤더만), 94K, 69K … |
| `video/mp4;codecs=avc1.640028` + `videoKeyFrameIntervalCount: 60` | 11410, 22960, 30068 | 키프레임마다 |
| `video/mp4;codecs=avc1.640028,mp4a.40.2` (옵션 없음) | 18856, 20015 | 영상과 같은 문제 |

- **mp4 영상은 timeslice를 무시하고 키프레임이 올 때만 조각을 낸다.** 기본 키프레임 간격이 길어(이번 실측: 첫 키프레임 0초, 다음 17~19초. 약 100프레임으로 보임 — 실제 웹캠 30fps에서의 간격은 [미검증]) 그대로 쓰면 탭이 죽을 때 최대 수십 초를 잃는다. **mp4로 녹화한다면 `videoKeyFrameIntervalDuration`을 반드시 준다.** 이 옵션은 Chrome 158에서 동작한다(키프레임 2.1초 간격 확인).
- mp4 조각 구조: 0번 조각 = `ftyp`+`moov`(754B, 미디어 없음), 1번부터 = `moof`+`mdat` 조각(fragmented MP4). 조각 경계가 fragment 경계와 맞는다.
- webm 조각은 Cluster 경계와 **맞지 않는다**(1번 조각이 블록 중간 바이트로 시작). 첫 조각에만 EBML 헤더가 있다. 즉 **0번 조각이 없으면 나머지는 단독 재생 불가** — 0번 조각은 반드시 확보(OPFS 먼저 쓰기, 업로드 재시도)해야 한다. (0번 없이 읽어 보는 시험은 안 함 [미검증]이지만 헤더가 0번에만 있는 것은 확인)
- `videoKeyFrameIntervalDuration`은 webm(h264)에도 먹는다: 키프레임 0, 2.10, 4.17, 6.25 … 초.

### 이어 붙인 파일 (ffprobe)

| 파일 | format duration | 마지막 패킷 pts | start_time |
|---|---|---|---|
| webm h264 / vp9 / opus | **N/A** (헤더에 길이 없음) | 19.76 / 19.76 / 19.92 | 0 |
| mp4 h264 / h264+aac / aac | 19.81 / 20.01 / 19.99 | 19.76 / 19.99 / 19.97 | 0 |

- 모두 ffmpeg로 끝까지 디코드된다. webm은 길이가 비어 있으므로 **길이는 마지막 패킷 pts로 구하거나 변환 후 파일에서 읽는다**:
  `ffprobe -v error -show_entries packet=pts_time -of csv=p=0 in.webm | tail -1`
- mp4(h264)를 `-f null`로 디코드하면 `non monotonically increasing dts to muxer` 경고가 몇 줄 나오지만 프레임은 다 나온다(변환 결과 정상). 무해한 것으로 보임.
- 가짜 장치 + headless에서 1080p 영상이 실제로는 약 5~6fps, 프레임 간격이 일정하지 않다(VFR). 실제 웹캠 fps는 [미검증]. 어쨌든 **결과는 CFR로 다시 만들어야 한다**(§3).

### 중간 조각 하나(2번)가 빠졌을 때

| 형식 | 결과 |
|---|---|
| webm h264 (kf 2s) | 열림. pts가 8.15 → 12.53으로 **건너뛴 채 시간축 유지**, 마지막 pts 그대로 29.70 |
| mp4 h264 (kf 2s) | 열림. 6.06 → 10.45 건너뜀, 마지막 pts 그대로. format duration도 그대로 29.75 |
| webm opus | 열림. 7.98 → 12.06 건너뜀, 마지막 pts 그대로 19.92 |
| webm h264 (kf 옵션 없음) | 열림. 8.02 → 12.34 건너뜀 |

- 즉 빠진 조각은 "그 구간이 비는" 것으로 끝나고 뒤쪽 시각이 당겨지지 않는다 — **단, 변환할 때 빈 구간을 채우지 않으면 WAV가 짧아진다**(§3a). 빠진 조각 뒤 첫 키프레임 전까지의 영상 프레임은 디코드가 깨질 수 있다[미검증 — 이번엔 오류 출력 없었음]. 키프레임 2초 간격이면 최대 2초.
- 녹화기를 새로 만들면(탭 재입장 등) 새 헤더가 붙은 별도 스트림이 된다. 두 세션의 조각을 그냥 바이트로 이으면 안 되고 세션별 파일로 만든 뒤 ffmpeg로 붙여야 한다[미검증 — 원리상].

### 녹화기 코드 예시 (실측한 형태)

```ts
const stream = await navigator.mediaDevices.getUserMedia({
  audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, sampleRate: 48000 },
});
// [실측] getSettings(): channelCount 1, sampleRate 48000, sampleSize 16
const rec = new MediaRecorder(new MediaStream(stream.getAudioTracks()), {
  mimeType: 'audio/webm;codecs=opus',
  audioBitsPerSecond: 128_000, // 4초 조각 약 65KB → 1시간 약 58MB
});
let seq = 0;
rec.ondataavailable = (e) => { if (e.data.size > 0) saveChunk(seq++, e.data); }; // 0번 = 헤더 포함
rec.start(4000);

// 카메라 (소리 없음)
const cam = new MediaRecorder(new MediaStream([videoTrack]), {
  mimeType: 'video/webm;codecs=h264',          // recorder.mimeType = 'video/x-matroska;codecs=avc1'
  videoBitsPerSecond: 8_000_000,               // 값은 [미검증] — 1080p30 목표
  videoKeyFrameIntervalDuration: 2000,         // Chrome 158 동작 [실측]. TS lib에 없으면 as any
} as MediaRecorderOptions);
cam.start(4000);
```

- stop 직후 마지막 `dataavailable`이 한 번 더 온다(크기 0일 수 있음 — mp4 30초 녹화에서 0바이트 조각 관측). 0바이트는 버린다.
- **음소거 [실측]**: 녹화 중 `track.enabled = false`를 4초 동안 하면 오디오는 무음(silencedetect 3.09~7.02초), 영상은 검은 화면(blackdetect 2.89~6.99초)으로 **패킷이 끊기지 않고** 이어진다. PLAN의 "음소거·카메라 끄기는 무음·검은 화면으로 잇는다"는 `enabled=false`로 된다. `track.stop()`을 하면 녹화가 끝나므로 쓰면 안 된다.

## 3. ffmpeg 변환 명령 [실측]

### (a) opus webm → 48kHz WAV

```bash
# 기본 (빈 구간을 무음으로 채우고 0초부터 시작)
ffmpeg -y -i mic.webm -af "aresample=async=1:first_pts=0" -ar 48000 -ac 1 -c:a pcm_s16le mic.wav
# 앞에 N ms 무음 (예: 500ms) — 늦게 시작한 트랙을 0초에 맞출 때
ffmpeg -y -i mic.webm -af "aresample=async=1:first_pts=0,adelay=500:all=1" -ar 48000 -ac 1 -c:a pcm_s16le mic.wav
```

| 입력 | 결과 길이 |
|---|---|
| 전체 조각 | 19.98s |
| 2번 조각 빠짐 + `aresample=async=1` | **19.98s** (8.04~12.06초가 무음, silencedetect 확인) |
| 2번 조각 빠짐, 필터 없음 | **15.96s** — 뒤쪽이 4초 당겨져 싱크가 깨진다 |
| `adelay=500:all=1` | 20.48s, 앞 0.5초 무음 확인 |

- **`aresample=async=1` 없이 변환하면 조각 손실이 곧 싱크 어긋남이 된다.** 반드시 넣는다.
- 24bit가 필요하면 `pcm_s24le`(인코더 있음 확인). 원본이 opus라 이득은 없다.

### (b) 영상 → CFR 30fps mp4 (h264_videotoolbox)

```bash
ffmpeg -y -i cam.mkv -an -vf "fps=30" \
  -c:v h264_videotoolbox -b:v 8M -pix_fmt yuv420p -movflags +faststart cam.mp4
# 앞에 N ms 검은 화면 (예: 500ms). fps 다음에 tpad
ffmpeg -y -i cam.mkv -an -vf "fps=30,tpad=start_duration=0.5:color=black" \
  -c:v h264_videotoolbox -b:v 8M -pix_fmt yuv420p -movflags +faststart cam.mp4
```

| 입력 | 결과 |
|---|---|
| webm h264 30초 | 30/1fps, 897프레임, 29.90s, 변환 4.0초 |
| 같은 파일 2번 조각 빠짐 | **29.90s, 897프레임** — 빈 구간은 직전 프레임 반복(정지 화면, 검은 화면 아님) |
| mp4 h264 30초 | 892프레임, 29.73s, 3.9초 |
| webm vp9 20초 | 598프레임, 19.93s, 2.6초 |
| `tpad=start_duration=0.5` | blackdetect `black_start:0 black_end:0.5` |
| `-fps_mode cfr -r 30` (필터 대신) | 896프레임, 29.87s — 같은 효과 |

- 속도: 1080p 30초가 약 4초(약 7배속) → 1시간 트랙 하나 약 8~9분 [추정, 1시간 실측 안 함]. 사람 3명 × 캠이면 병렬 여부 결정 필요.
- 화질은 `-b:v` 고정 비트레이트. videotoolbox는 `-q:v`(1~100)도 받지만 이번엔 시험 안 함[미검증].
- 앞을 잘라야 하는 경우(트랙이 기준보다 먼저 시작)는 `-ss`가 아니라 `atrim/trim`이 정확하다[미검증].

## 4. LiveKit (livekit-client 2.25.0 / livekit-server-sdk 2.20.1) [코드]

로컬에 `livekit-server` 1.13.11이 설치돼 있다(`pnpm livekit`). 이번 조사에서 서버를 띄워 통화까지 해 보지는 않았다 — 아래는 타입 정의·번들 소스 확인이고, **토큰 발급만 실행 확인**했다.

### 연결

```ts
import { Room, RoomEvent, Track, ConnectionState } from 'livekit-client';
const room = new Room({ adaptiveStream: true, dynacast: true });
await room.connect(url, token);           // connect(url: string, token: string, opts?: RoomConnectOptions)
room.prepareConnection(url, token);       // 페이지 로드 직후 미리 부르면 연결이 빨라진다 (선택)
```

### 직접 만든 MediaStreamTrack 올리기

`publishTrack(track: LocalTrack | MediaStreamTrack, options?: TrackPublishOptions): Promise<LocalTrackPublication>`

```ts
const [mic] = micStream.getAudioTracks();
const [camTrack] = camStream.getVideoTracks();
const micPub = await room.localParticipant.publishTrack(mic, {
  source: Track.Source.Microphone, name: 'mic',
  // 기본값: audioPreset music, dtx true, red true, stopMicTrackOnMute false
});
const camPub = await room.localParticipant.publishTrack(camTrack, {
  source: Track.Source.Camera, name: 'cam',
  simulcast: true,                        // 기본값 true (최대 3단)
  // videoEncoding: { maxBitrate: 1_500_000, maxFramerate: 30 }, videoSimulcastLayers: [VideoPresets.h360, VideoPresets.h180]
});
const [scr] = displayStream.getVideoTracks();
await room.localParticipant.publishTrack(scr, {
  source: Track.Source.ScreenShare, name: 'screen',
  // screenShareEncoding: ScreenSharePresets.h1080fps15.encoding, screenShareSimulcastLayers: [...]
});
const [scrAudio] = displayStream.getAudioTracks();
if (scrAudio) await room.localParticipant.publishTrack(scrAudio, { source: Track.Source.ScreenShareAudio });
await room.localParticipant.unpublishTrack(scr, /*stopOnUnpublish*/ false); // 녹화가 같은 트랙을 쓰면 false
```

- `Track.Source` = `'camera' | 'microphone' | 'screen_share' | 'screen_share_audio' | 'unknown'`. 원시 MediaStreamTrack에 source를 안 주면 Unknown이 될 것으로 보인다[미검증] — 항상 명시한다.
- **중요 [코드]**: 원시 MediaStreamTrack을 넘기면 내부에서 `new LocalAudioTrack(track, constraints, userProvidedTrack=true)`로 감싼다(`livekit-client.esm.mjs` 약 26244행). `isUserProvided`인 트랙은 mute 때 **stop·재획득하지 않고 `mediaStreamTrack.enabled=false`만** 한다(LocalVideoTrack.mute 약 31983행, 마이크 약 24348행). 반대로 `setCameraEnabled(false)`로 LiveKit이 만든 카메라는 **track.stop()** 된다 → 같은 트랙을 녹화 중이면 녹화가 끊긴다. 그래서 장치는 우리가 getUserMedia로 잡고 `publishTrack`으로 올린 뒤 `micPub.mute()` / `micPub.unmute()`를 쓴다. 이때 녹화는 §2 실측대로 무음·검은 화면으로 이어진다.
- `RoomOptions.stopLocalTrackOnUnpublish`(기본 true로 보임[미검증])도 녹화 중 트랙을 죽일 수 있으니 unpublish할 때 두 번째 인자 `false`.

### 데이터 메시지 (녹화 시작·정지 신호 등)

```ts
// publishData(data: Uint8Array, options?: { reliable?: boolean; destinationIdentities?: string[]; topic?: string }): Promise<void>
await room.localParticipant.publishData(
  new TextEncoder().encode(JSON.stringify({ t: 'rec-start', at: serverNowMs })),
  { reliable: true, topic: 'rec' },
);
room.on(RoomEvent.DataReceived, (payload, participant, kind, topic) => {
  // (payload: Uint8Array, participant?: RemoteParticipant, kind?: DataPacket_Kind, topic?: string, encryptionType?, participantIdentity?: string)
  if (topic !== 'rec') return;
  const msg = JSON.parse(new TextDecoder().decode(payload));
});
```

- 자기 자신에게는 오지 않는다[미검증 — 일반적인 LiveKit 동작]. 늦게 들어온 사람은 이전 메시지를 못 받으므로 "녹화 중" 상태는 서버 API나 room metadata로 다시 읽어야 한다[미검증·설계 판단].

### 말하는 사람

```ts
room.on(RoomEvent.ActiveSpeakersChanged, (speakers: Participant[]) => { /* 테두리 */ });
participant.on(ParticipantEvent.IsSpeakingChanged, (speaking: boolean) => {});
// participant.isSpeaking, participant.audioLevel 도 있음
```

### 원격 트랙 붙이기

```ts
room.on(RoomEvent.TrackSubscribed, (track, publication, participant) => {
  // (track: RemoteTrack, publication: RemoteTrackPublication, participant: RemoteParticipant)
  if (track.kind === Track.Kind.Video) track.attach(videoEl);   // attach(): HTMLMediaElement 를 만들어 주기도 함
  if (track.kind === Track.Kind.Audio) track.attach();          // <audio> 생성 → document에 붙인다
});
room.on(RoomEvent.TrackUnsubscribed, (track) => track.detach());
// 자동재생 막힘
room.on(RoomEvent.AudioPlaybackStatusChanged, (playing) => { if (!room.canPlaybackAudio) showButton(() => room.startAudio()); });
```

- 반향 제거가 상대 소리를 지우려면 상대 소리를 **브라우저가 `<audio>`로 재생**해야 한다(PLAN 결정 근거와 같음). attach가 그 방식이다. 실제 제거 정도는 [미검증].

### 연결·재연결 이벤트

| 이벤트 | 시그니처 |
|---|---|
| `RoomEvent.Connected` | `() => void` |
| `RoomEvent.Reconnecting` | `() => void` (미디어 연결 재시도) |
| `RoomEvent.SignalReconnecting` | `() => void` (신호 연결만 재시도) |
| `RoomEvent.Reconnected` | `() => void` |
| `RoomEvent.Disconnected` | `(reason?: DisconnectReason) => void` |
| `RoomEvent.ConnectionStateChanged` | `(state: ConnectionState)` — `disconnected / connecting / connected / reconnecting / signalReconnecting` |
| `RoomEvent.ParticipantConnected` / `ParticipantDisconnected` | `(participant: RemoteParticipant, reason?)` |
| `RoomEvent.ConnectionQualityChanged` | `(quality, participant)` |
| `RoomEvent.MediaDevicesError` | `(error, kind?)` |

- 녹화(MediaRecorder)는 LiveKit 연결과 무관하게 로컬 트랙에서 돌아가므로 재연결 중에도 끊기지 않는다[미검증 — 원리상. 트랙을 LiveKit이 재획득하지 않는 한].

### 서버: AccessToken [실행 확인]

```ts
import { AccessToken, TrackSource } from 'livekit-server-sdk';
const at = new AccessToken(process.env.LIVEKIT_API_KEY, process.env.LIVEKIT_API_SECRET, {
  identity: 'host-1', name: '진행자', ttl: '6h', metadata: JSON.stringify({ role: 'host' }),
});
at.addGrant({
  roomJoin: true, room: 'ep03', canPublish: true, canSubscribe: true, canPublishData: true,
  canPublishSources: [TrackSource.MICROPHONE, TrackSource.CAMERA, TrackSource.SCREEN_SHARE, TrackSource.SCREEN_SHARE_AUDIO],
});
const jwt = await at.toJwt(); // Promise<string> — 2.x는 async
```

- 실행 결과 payload: `{"metadata":"{\"role\":\"host\"}","name":"진행자","video":{"roomJoin":true,"room":"ep03",…,"canPublishSources":["microphone","camera","screen_share","screen_share_audio"]},"iss":"devkey","sub":"host-1",…}`. `livekit-server --dev`의 키는 `devkey` / `secret`.
- 기타 grant: `roomAdmin`, `roomCreate`, `hidden`, `canUpdateOwnMetadata`, `attributes`(토큰 옵션).

## 5. 화면 공유: 창·탭만 고르기 [실측 + 일부 미검증]

```ts
const display = await navigator.mediaDevices.getDisplayMedia({
  video: { frameRate: 30 },                  // displaySurface: 'window' 를 주면 피커가 창 탭을 먼저 보여 준다(힌트)
  audio: true,                               // 탭 소리. 창·화면에서는 macOS가 시스템 소리를 주지 않음[미검증]
  monitorTypeSurfaces: 'exclude',            // 화면 전체 선택지 제거
  selfBrowserSurface: 'exclude',             // 녹화실 탭 자신 제외 (자동 시험에서는 'include' 필요할 수 있음)
  surfaceSwitching: 'include',               // 공유 중 "이 탭 공유" 바꾸기 버튼
  systemAudio: 'exclude',                    // 맥은 어차피 미지원[미검증]
} as DisplayMediaStreamOptions);
const [v] = display.getVideoTracks();
v.getSettings().displaySurface;              // 'browser' | 'window' | 'monitor' — 실측에서 'browser'·'monitor' 값 확인
v.addEventListener('ended', onShareStop);    // 사용자가 "공유 중지" 누를 때[미검증 동작이지만 표준]
```

- [실측] `getSupportedConstraints()`에 `displaySurface`, `suppressLocalAudioPlayback`, `restrictOwnAudio`가 true.
- [실측] `{ video: { displaySurface: 'monitor' }, monitorTypeSurfaces: 'exclude' }` → **TypeError "Self-contradictory configuration"**. 즉 Chrome 158이 `monitorTypeSurfaces`를 인식한다.
- [실측] `--use-fake-ui-for-media-stream`(피커 자동 통과)에서 옵션 없이 부르면 화면 전체를 잡으려다 `NotReadableError: Could not start video source`(이 맥에서 Chrome에 화면 기록 권한 없음)인데, **`monitorTypeSurfaces: 'exclude'`를 주면 자동 선택이 탭(`displaySurface: 'browser'`)으로 바뀌어 성공**한다 — exclude가 실제로 화면 전체를 빼는 근거.
- [실측] 탭을 고르면 `audio: true`로 **"Tab audio"** 오디오 트랙이 같이 온다. 창을 고를 때 소리는 [미검증](Chrome 문서상 맥 창 소리는 없음).
- 사람이 피커에서 "창" 탭을 고를 때 맥 "화면 및 시스템 오디오 기록" 권한이 필요하다(PLAN 화면 2의 화면 공유 시험). 탭 공유는 OS 권한이 필요 없다(위 실측: 권한 없이 탭 공유 성공).
- 녹화: 화면 공유 트랙도 §2와 같은 MediaRecorder로 녹화하면 된다. 탭 크기가 바뀌면 해상도가 바뀌는데(headed 실측에서 1280x1920 세로 탭), VFR·해상도 변경이 있는 입력의 CFR 변환은 [미검증] — CLI에서 `scale=...:force_original_aspect_ratio=decrease,pad=...`를 붙일지 시험 녹화로 정한다.

## 6. 자동 시험: getDisplayMedia를 사람 없이 통과시키는 Chrome 플래그 [실측]

playwright-core `chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless, args })`, 버튼 클릭(사용자 활성화) 뒤 호출, 8초 안에 안 끝나면 "피커가 사람을 기다림"으로 판정.

| 플래그 | 옵션 없음 `{video:true}` | `monitorTypeSurfaces:'exclude'` (+탭 소리) | `preferCurrentTab: true` |
|---|---|---|---|
| `--use-fake-ui-for-media-stream` + `--use-fake-device-for-media-stream` | **성공**: 가짜 화면 `screen:-3:0`, `monitor`, 1280x720 | **성공**: 탭, `browser` + "Fake audio" | 성공(가짜 화면 + Fake audio) |
| `--use-fake-ui-for-media-stream`만 | 실패 NotReadableError (진짜 화면 권한 없음) | **성공**: 탭 | 실패(오디오) |
| `--auto-select-tab-capture-source-by-title=<탭 제목>` | 대기(피커) | **성공**: 그 탭 + "Tab audio" | 성공(현재 탭) |
| `--auto-select-desktop-capture-source=<제목>` (창 제목 지정) | 대기 | 성공(탭이 잡힘 — 제목이 탭에 매칭) | 성공 |
| `--auto-accept-this-tab-capture` | 대기 | 대기 | **성공**: `current-web-contents-media-stream`, "Tab audio" |
| `--auto-select-desktop-capture-source=Entire screen` | 대기 | 대기 | 대기 |
| 없음 | 대기 | — | — |

- headless·headed(창 띄움) 결과 같음(headed에서는 탭이 1280x1920으로 잡힘).
- **selftest 권장**: `--use-fake-ui-for-media-stream --use-fake-device-for-media-stream`. 마이크·카메라 가짜 장치 + 화면 공유까지 한 번에 통과하고, 실제 앱 옵션(`monitorTypeSurfaces: 'exclude'`)을 그대로 써도 탭이 잡힌다. 특정 탭을 공유시키고 싶으면 `--auto-select-tab-capture-source-by-title=<제목>`을 더한다.
- 가짜 장치 fps 지정: `--use-fake-device-for-media-stream=fps=30`(getSettings frameRate 30 확인. 기본은 20). 가짜 오디오는 1초마다 삐 소리라 silencedetect로 싱크 측정에 쓸 수 있다.
- `Entire screen` 자동 선택이 안 되는 이유(플래그 문자열 불일치인지 맥 화면 기록 권한인지)는 [미검증]. 앱은 화면 전체를 막으므로 시험에 필요 없다.
- 1080p 가짜 카메라를 headless 탭 여러 개에서 동시에 녹화하면 실제 fps가 5~6으로 떨어졌다. 부하 시험 수치로 쓰면 안 된다.
