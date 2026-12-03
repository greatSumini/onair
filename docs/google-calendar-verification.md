# Google Calendar 민감 범위 심사 준비 (`calendar.events.owned`)

Google 심사를 통과하기 전까지는 연결 기능을 운영자에게만 연다(`CALENDAR_SYNC_ADMIN_ONLY`). 심사를 통과하면 이 값을 `false`로 바꾸고 PLAN.md 결정표를 고친다.

## 상태 (2026-12-03)

- [x] 구현·배포: 대시보드 'Google 캘린더 연결'(운영자만) · 모달 '내 Google 캘린더에 바로 넣기' · API·MCP `addToGoogleCalendar`·`guestEmails`
- [x] Cloud 프로젝트 `able-imprint-516412-f4`에서 Google Calendar API 사용 설정
- [x] 운영(onair.so)에서 운영자 계정으로 연결 → 일정 만들기 → 시각 고치기(같은 일정 id) → 초대 메일 1건을 실제로 확인했다. 시험 일정과 DB 기록은 지웠고, 연결은 남겨 두었다
- [x] 동의 화면에 'Google에서 확인하지 않은 앱'이 떠서 이 범위가 민감 범위임을 확인했다
- [x] 개인정보처리방침 v1.4 게시(이후 전사 기능으로 v1.5, 캘린더 문구 유지) (2026-12-03, 최수민 승인) — 캘린더 수집 항목·이용 목적·Limited Use·파기. 실제로는 일정 제목·본문·게스트 이메일을 Google에 넘기기만 하고 저장하지 않아 초안보다 저장 항목을 좁혀 적었다
- [x] 동의 화면(Google Auth Platform → 데이터 액세스)에 범위 추가 · 정당화 문안(아래 2번) 저장 (2026-12-03). 콘솔이 '민감한 범위 — 확인 필요'로 표시한다. 영상 링크 칸(`videoLink`)에 아래 YouTube 링크를 넣었다
- [x] 영어 시연 영상 1차본 (2026-12-03, 71초, 자막 달린 화면 16장 + 표지) — `~/Movies/onair-calendar-demo.mp4`. 대시보드는 `?lang=en`으로 캘린더 부분만 영어, Google 동의 화면은 `hl=en`. 다른 사람 이름이 든 회차가 화면에 안 나오게 운영 계정(cursormatfia)을 녹화하는 동안만 운영자로 바꿨다가 되돌렸고, 시연 일정·기록을 지우고 화면에 찍힌 게스트 링크는 재발급했다. 시연 회차 `261203-00a0`은 회차 삭제 기능이 없어 운영 계정에 남아 있다
- [x] YouTube 일부 공개 업로드 (2026-12-03) — https://youtu.be/tjoiLCoKFWI (바이브마피아 채널, 수익 창출 사용 안함, 아동용 아님)
- [x] 브랜딩 인증·게시 (2026-12-03) — 인증 센터가 데이터 액세스 심사 전에 요구했다. 동의 화면에 앱 이름 OnAir와 홈페이지·개인정보처리방침·약관 링크가 보인다. 앱 로고는 비워 뒀다(넣으면 다시 심사)
- [x] 심사 제출 (2026-12-03, 최수민 승인). 설문은 개인용·내부용·개발용·WordPress SMTP 모두 '아니요'. 인증 센터 상태 '앱의 데이터 액세스를 검토하는 중'. 안내상 민감 범위는 약 10영업일, 보장 아님. Google 연락은 담당자 이메일(greatsumini@gmail.com)로 온다
- [ ] 통과하면 `CALENDAR_SYNC_ADMIN_ONLY = false` · PLAN.md 결정표 갱신

## 1. 개인정보처리방침 v1.4 초안 (`src/app/privacy/page.tsx`)

지금 v1.3의 2번 항목에는 "캘린더 등 기타 Google 데이터에는 접근하지 않습니다"라고 적혀 있어서, 공개 전에 반드시 고쳐야 한다.

- **2. 수집 항목**에 추가 — "Google 캘린더 일정 (진행자가 대시보드에서 'Google 캘린더 연결'을 직접 켠 경우에만): OnAir가 만든 회차 일정의 제목·시작/종료 시각·본문(입장 링크)·진행자가 입력한 게스트 이메일, Google 일정 식별자, 캘린더 접근용 갱신 토큰(암호화 저장). 연결하지 않으면 캘린더에 접근하지 않습니다."
- **3. 이용 목적**에 추가 — "진행자가 요청한 회차 일정을 진행자 본인의 Google 캘린더에 만들고 고치며, 진행자가 원할 때 게스트에게 Google 초대 메일을 보내기 위해"
- **Limited Use 문단**에 범위 명시 — "Google Calendar API(`calendar.events.owned`)로 받은 정보는 위 목적에만 쓰며, 광고·제3자 판매·AI 모델 학습에 쓰지 않고 사람이 열람하지 않습니다(보안 사고 조사·법령 준수·사용자 요청 제외)."
- **보관·파기**에 추가 — "'연결 끊기'를 누르거나 Google 계정에서 권한을 취소하면 저장한 토큰을 즉시 지우고 Google에도 권한 취소를 요청합니다. 회차와 일정의 연결 기록은 회차와 함께 지웁니다."
- **위탁·제공**에 Google LLC 항목 범위를 "Google OIDC 로그인, Google Calendar API(진행자가 연결한 경우)"로 넓힌다
- 버전 v1.4, 시행일은 게시하는 날

## 2. 범위 정당화 문안 (영어, 동의 화면 입력용)

> OnAir is an online meeting and podcast recording app. When a host chooses "Connect Google Calendar" on the dashboard, OnAir creates the calendar event for a recording session in the host's own calendar and, only if the host asks, invites the guests by email. The event contains the guest join link, which OnAir signs to stay valid until the event ends. If the host changes the time, OnAir updates the same event.
>
> We request `calendar.events.owned` because we must create and update events on calendars the user owns. `calendar.app.created` would put sessions on a separate secondary calendar instead of the host's main calendar, where hosts keep their other meetings and from which guest invitations are expected to come. `calendar.events` would grant access to calendars the user does not own, which we do not need. Calendar access is requested separately from sign-in (incremental authorization) and can be removed with "Disconnect", which revokes the token.

## 3. 시연 영상 대본 (영어 UI·영어 자막, 3분 안)

1. `onair.so` 홈 → Sign in with Google (로그인 범위만 요청하는 장면)
2. 대시보드 → "Connect Google Calendar" → 동의 화면을 끝까지 보여 준다. **브라우저 언어 English**, 요청 범위 문구가 화면에 보이게. client ID가 주소창에 보이게
3. 회차 만들기 → "Calendar" → 시각 고르기 → "Send Google invite to guests" 체크 → 게스트 이메일 → "Add to my Google Calendar"
4. Google Calendar에서 일정·본문의 입장 링크·게스트를 보여 준다 → 게스트 메일함의 초대 메일
5. OnAir에서 시각을 바꿔 다시 넣기 → Google Calendar에서 같은 일정이 바뀐 것
6. "Disconnect" → Google 계정 → 타사 연결 앱에서 OnAir 권한이 사라진 것

영상에 맞춰 UI 영어 문구가 필요하다. 지금 대시보드는 한국어만 있어서, 영상 녹화 전에 브라우저 언어만 영어로 바꾸면 Google 동의 화면은 영어가 되지만 OnAir 화면은 한국어로 남는다 — 심사 안내는 동의 화면 언어만 영어를 요구한다(미검증: OnAir 화면도 영어여야 하는지).
