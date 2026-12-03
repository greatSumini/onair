import type { Guide } from './types';

export const zoomRecording: Guide = {
  slug: 'zoom-recording',
  metaTitle: '줌 녹화 방법: 저장 위치·소리 문제 해결 — OnAir',
  description:
    '줌 녹화 방법을 로컬·클라우드 비교부터 PC 녹화 절차, 저장 위치, 소리 안 남을 때 점검, 참가자별 오디오 분리, 모바일 제약까지 공식 도움말 기준으로 정리했어요.',
  keyword: '줌 녹화 방법',
  title: '줌 녹화 방법: PC 녹화 절차부터 저장 위치·소리 문제 해결까지',
  lead: 'Zoom 회의는 PC 데스크톱 앱에서 로컬 녹화(무료·유료 모두 가능)나 클라우드 녹화(유료 계정)로 저장할 수 있어요. PC 기준 줌 녹화 방법부터 참가자 녹화 권한 받기, 저장 위치와 변환, 소리가 안 남을 때 점검할 항목, 모바일 제약까지 Zoom 공식 도움말 기준으로 정리했어요.',
  updatedAt: '2026-12-03',
  sections: [
    {
      id: 'local-vs-cloud',
      nav: '녹화 방식 비교',
      title: '로컬 녹화와 클라우드 녹화, 뭐가 다른가요?',
      blocks: [
        {
          kind: 'p',
          text: '줌 녹화 방법은 크게 내 PC에 직접 저장하는 로컬(컴퓨터) 녹화와 Zoom 서버에 저장하는 클라우드 녹화로 나뉘어요. 무료 계정은 PC 로컬 녹화만 쓸 수 있고, 클라우드 녹화는 유료 라이선스 계정에서 이용할 수 있어요.',
        },
        {
          kind: 'table',
          head: ['항목', '로컬(컴퓨터) 녹화', '클라우드 녹화'],
          rows: [
            ['이용 가능한 요금제', '무료·유료 계정 모두 가능', 'Pro·Business·Education·Enterprise 등 유료 라이선스 계정'],
            ['저장 위치', '녹화를 실행한 PC의 로컬 폴더', 'Zoom 클라우드 서버'],
            ['녹화할 수 있는 사람', '호스트·공동 호스트·호스트가 권한을 준 참가자', '호스트·공동 호스트'],
            ['지원 기기', 'Windows·macOS·Linux 데스크톱 앱', '데스크톱 앱·모바일 앱(iOS·Android)·Zoom 웹 앱'],
            ['확인·공유 방식', '회의 종료 후 변환된 파일을 PC에서 직접 확인·전달', 'Zoom 웹 포털에서 스트리밍 재생·다운로드·링크 공유'],
          ],
        },
        {
          kind: 'p',
          text: '두 방식 모두 계정 설정에서 켜져 있어야 회의 중 줌 녹화 버튼이 보여요. Zoom 웹 포털(`zoom.us`)에 로그인해 `설정` > `녹화 및 트랜스크립트`에서 `컴퓨터 파일에 녹화` 또는 `클라우드 녹화`가 활성화돼 있는지 먼저 확인하세요. 조직 계정이라면 계정 소유자나 관리자가 잠가 둔 설정일 수 있어요.',
        },
      ],
    },
    {
      id: 'pc-steps',
      nav: 'PC 녹화 절차',
      title: 'PC(Windows·macOS)에서 녹화하는 절차와 참가자 권한 받기',
      blocks: [
        {
          kind: 'p',
          text: 'PC에서는 Zoom 데스크톱 앱으로 회의에 들어가 하단 도구 모음의 `기록(Record)` 버튼만 누르면 바로 녹화가 시작돼요. 진행자가 아닌 일반 참가자도 호스트에게 로컬 녹화 권한을 받으면 자기 컴퓨터에 저장할 수 있어요.',
        },
        { kind: 'label', text: '호스트·공동 호스트가 PC에서 줌 녹화 시작하기' },
        {
          kind: 'list',
          items: [
            'Windows 또는 macOS용 Zoom 데스크톱 앱으로 회의에 들어가요. 웹 브라우저로 접속하면 로컬 녹화를 쓸 수 없어요.',
            '하단 회의 도구 모음에서 `기록(Record)`을 눌러요. 클라우드 녹화도 함께 켜져 있다면 `이 컴퓨터에 기록(Record on this Computer)`과 `클라우드에 기록(Record to the Cloud)` 중 원하는 방식을 고르세요.',
            '녹화가 시작되면 화면 왼쪽 위에 녹화 표시가 떠요. 회의 중 하단 제어 막대에서 `일시중지(Pause)`·`다시 시작(Resume)`·`중지(Stop)`를 누를 수 있어요.',
            '로컬 녹화는 회의를 끝내면 Zoom이 자동으로 파일 변환을 시작해요. 클라우드 녹화는 서버 처리가 끝나면 웹 포털에 올라가요.',
          ],
        },
        { kind: 'label', text: '진행자가 아닌 참가자가 녹화 권한을 받는 방법' },
        {
          kind: 'list',
          items: [
            '호스트가 직접 허용하기: 호스트가 하단 `참가자(Participants)` 패널에서 해당 참가자 이름 옆 `더 보기(More)`를 누르고 `로컬 파일 기록 허용(Allow Record)`을 선택하면 그 참가자 화면에도 `기록` 버튼이 생겨요. 권한을 거둘 때는 같은 메뉴에서 금지(`Forbid Record`)를 누르면 돼요.',
            '참가자가 권한 요청하기: 호스트의 Zoom 웹 포털 `설정` > `녹화 및 트랜스크립트` > `컴퓨터 파일에 녹화`에서 참가자의 녹화 권한 요청 옵션이 켜져 있으면, 참가자가 회의 중 로컬 녹화 권한을 요청하고 호스트가 팝업에서 승인할 수 있어요.',
            '권한 범위: 일반 참가자에게 줄 수 있는 권한은 로컬 녹화뿐이에요. 클라우드 녹화는 호스트와 공동 호스트만 시작할 수 있어요.',
          ],
        },
      ],
    },
    {
      id: 'save-location',
      nav: '녹화 저장 위치',
      title: '줌 녹화 저장 위치와 파일 변환·클라우드 확인 방법',
      blocks: [
        {
          kind: 'p',
          text: '줌 녹화 저장 위치는 로컬 녹화의 경우 내 PC의 문서 폴더 아래 `Zoom` 폴더이고, 클라우드 녹화는 Zoom 웹 포털의 `기록` 메뉴예요. 로컬 파일은 회의가 끝난 뒤 변환 과정을 거쳐야 재생할 수 있는 `.mp4`·`.m4a` 파일로 만들어져요.',
        },
        { kind: 'label', text: '로컬 녹화 기본 저장 폴더와 파일 형식' },
        {
          kind: 'list',
          items: [
            'Windows: `C:\\Users\\[사용자 이름]\\Documents\\Zoom`',
            'macOS: `/Users/[사용자 이름]/Documents/Zoom`',
            'Linux: `/home/[사용자 이름]/Documents/Zoom`',
            '폴더 안에는 날짜·시각·회의 이름으로 하위 폴더가 자동 생성되고, 영상(`.mp4`), 오디오(`.m4a`), 채팅 기록(`.txt`) 파일이 함께 저장돼요.',
          ],
        },
        {
          kind: 'p',
          text: '저장 폴더를 바로 열거나 경로를 바꾸고 싶다면 Zoom 데스크톱 앱 오른쪽 위 프로필 사진 > `설정(Settings)` > `녹화(Recording)`에서 `로컬 녹화 저장 위치` 옆 `열기(Open)` 또는 `변경(Change)`을 누르세요. 로컬 녹화는 녹화를 실행한 PC에만 저장되므로 다른 컴퓨터로 로그인해도 자동 동기화되지 않아요.',
        },
        { kind: 'label', text: '회의 종료 후 변환이 멈췄을 때 수동으로 변환하기' },
        {
          kind: 'p',
          text: '회의 종료 뒤 컴퓨터를 끄거나 앱이 닫혀 변환이 중단되면 폴더 안에 `double_click_to_convert_01.zoom` 같은 원본 파일이 남아요. 이 파일 이름은 절대 바꾸지 말고, Zoom 데스크톱 앱의 `회의(Meetings)` > `기록됨(Recorded)`에서 해당 회의를 골라 `변환(Convert)`을 누르거나 `.zoom` 파일을 더블클릭해 변환하세요. PC 디스크 여유 공간이 부족하면 변환 오류(예: 오류 코드 614)가 날 수 있으니 저장 공간을 먼저 비워 두세요.',
        },
        { kind: 'label', text: '클라우드 녹화 찾는 곳' },
        {
          kind: 'p',
          text: '클라우드 녹화는 처리가 끝나면 Zoom 웹 포털(`zoom.us`)에 로그인해 왼쪽 메뉴 `기록(Recordings)` > `클라우드 기록(Cloud Recordings)`에서 확인할 수 있어요. 썸네일을 눌러 영상·오디오 파일을 내려받거나 `공유(Share)` 버튼으로 링크·암호·다운로드 허용 여부를 설정해 전달하면 돼요.',
        },
      ],
    },
    {
      id: 'audio-troubleshooting',
      nav: '소리 안 날 때',
      title: '줌 녹화 소리가 안 남거나 작을 때 점검할 5가지',
      blocks: [
        {
          kind: 'p',
          text: '줌 녹화 소리가 비어 있거나 너무 작게 줌 녹음이 됐다면, 재생 플레이어 문제·마이크 선택 오류·OS 권한 차단·자동 볼륨/소음 억제·화면 공유 소리 미체크 다섯 가지를 순서대로 확인하세요. 대부분 회의 전 `마이크 테스트`와 OS 권한 확인만으로 예방할 수 있어요.',
        },
        {
          kind: 'list',
          items: [
            '재생 플레이어와 시스템 출력 확인: 로컬 `.mp4` 파일에서 영상만 나오고 소리가 안 들릴 때는 기본 동영상 앱이 오디오 코덱을 제대로 못 읽는 경우가 있어요. VLC 같은 다른 미디어 플레이어로 열어 보고, Windows·macOS의 볼륨 믹서에서 플레이어나 출력 장치가 음소거돼 있지 않은지 확인하세요.',
            'Zoom 마이크 선택과 사전 테스트: 데스크톱 앱 프로필 사진 > `설정` > `오디오(Audio)`에서 실제 사용 중인 마이크가 선택돼 있는지 보고 `마이크 테스트(Test Mic)`로 녹음과 재생을 확인하세요. 헤드셋 케이블의 물리적 음소거 스위치나 다른 화상회의 앱·브라우저가 마이크를 점유하고 있는지도 함께 점검해요.',
            '운영체제 마이크 접근 권한: Windows는 `설정` > `개인 정보` > `마이크`에서 앱의 마이크 접근과 Zoom 허용을, macOS는 `시스템 설정` > `개인정보 보호 및 보안` > `마이크`에서 Zoom 스위치가 켜져 있는지 확인하세요.',
            '목소리가 작거나 끊겨 녹음될 때: Zoom `설정` > `오디오`에서 `자동으로 마이크 볼륨 조정(Automatically adjust microphone volume)` 체크를 끄고 입력 볼륨 슬라이더를 직접 올리세요. 배경 소음 억제(`Noise removal`)가 높으면 작은 목소리까지 소음으로 걸러질 수 있으니 `낮음(Low)`으로 내려 테스트해 보세요.',
            '화면 공유 중 재생한 영상·음악 소리가 빠질 때: 화면 공유 창 왼쪽 아래의 `소리 공유(Share Sound)`에 체크하고 공유해야 참가자와 녹화 파일에 컴퓨터 소리가 같이 들어가요. 이미 공유 중이라면 상단 도구 모음 `더 보기(More)` > `소리 공유`에서 켤 수 있어요.',
          ],
        },
      ],
    },
    {
      id: 'separate-audio',
      nav: '참가자별 오디오',
      title: '참가자별 오디오 파일을 따로 저장하는 Zoom 설정',
      blocks: [
        {
          kind: 'p',
          text: 'Zoom에는 말한 참가자마다 오디오 파일을 따로 줌 녹음으로 남겨 주는 기본 설정이 있어요. 로컬 녹화(호스트가 녹화할 때)와 클라우드 녹화 모두에서 켤 수 있어서, 두 사람이 겹쳐 말한 구간을 정리하거나 화자별 음량을 손볼 때 유용해요.',
        },
        { kind: 'label', text: '로컬 녹화에서 참가자별 오디오 따로 저장하기' },
        {
          kind: 'list',
          items: [
            '회의를 시작하기 전에 Zoom 데스크톱 앱에서 프로필 사진 > `설정(Settings)` > `녹화(Recording)` 탭을 열어요.',
            '`각 참가자의 별도 오디오 파일 기록(Record a separate audio file of each participant)` 체크박스를 켜세요. 무료·유료 계정 모두 PC 데스크톱 앱에서 쓸 수 있어요.',
            '`이 컴퓨터에 기록`으로 녹화를 마치고 변환이 끝나면, 해당 회의 폴더 안의 `Audio Record` 하위 폴더에 말한 참가자마다 이름으로 시작하는 개별 `.m4a` 파일이 저장돼요.',
          ],
        },
        { kind: 'label', text: '클라우드 녹화에서 참가자별 오디오 따로 저장하기' },
        {
          kind: 'p',
          text: '유료 계정의 클라우드 녹화에서도 같은 옵션을 쓸 수 있어요. Zoom 웹 포털 `설정` > `녹화`에서 클라우드 녹화 세부 옵션 중 `각 참가자의 별도 오디오 파일 기록`에 체크하고 저장하면, 회의 후 웹 포털에서 참가자별 오디오 트랙(Zoom 공식 도움말 기준 최대 200명)을 함께 내려받을 수 있어요.',
        },
      ],
    },
    {
      id: 'mobile-limits',
      nav: '모바일 녹화 제약',
      title: '모바일(iOS·Android)에서 녹화할 때 알아둘 제약',
      blocks: [
        {
          kind: 'p',
          text: 'iOS·Android용 Zoom 모바일 앱에서는 기기에 직접 저장하는 로컬 녹화를 지원하지 않아요. 모바일에서 Zoom 자체 녹화를 쓰려면 유료 라이선스 계정으로 로그인한 호스트 또는 공동 호스트가 클라우드 녹화를 시작해야 해요.',
        },
        {
          kind: 'list',
          items: [
            '로컬 녹화 미지원: 스마트폰이나 태블릿 저장 공간에 Zoom 로컬 녹화 파일을 남길 수 없어요.',
            '클라우드 녹화 조건: Pro·Business·Education·Enterprise 등 유료 라이선스 계정이고, 클라우드 녹화 설정이 켜져 있으며, 회의의 호스트 또는 공동 호스트여야 해요.',
            '모바일 시작·중지 절차: 회의 화면 하단 `더 보기(...)` > `기록(Record)`(또는 `클라우드에 기록`)을 눌러 시작하고, 같은 메뉴에서 일시중지하거나 중지해요. 녹화 파일은 회의 종료 후 처리가 끝나면 Zoom 웹 포털의 `기록` 메뉴에서 확인하고 내려받을 수 있어요.',
            '무료 계정 대안: 무료 계정으로 모바일 회의 내용을 남겨야 한다면 PC로 회의에 접속해 로컬 녹화를 켜 두는 편이 안정적이에요. 기기 기본 화면 녹화는 OS와 회의 앱의 오디오 정책에 따라 상대방 목소리나 내 마이크가 빠질 수 있으니 꼭 미리 짧게 시험해 보세요.',
          ],
        },
      ],
    },
    {
      id: 'original-track-recording',
      nav: '원본 트랙 녹화',
      title: '사람마다 자기 컴퓨터에서 원본을 따로 녹화해야 한다면',
      blocks: [
        {
          kind: 'p',
          text: 'Zoom의 로컬 녹화는 내 컴퓨터가 수신한 화면과 소리를 저장하는 구조예요. 내 마이크 소리는 내 컴퓨터에서 바로 들어가지만, 다른 참가자의 목소리는 인터넷을 거쳐 압축된 통화 음성이 내 컴퓨터에 도착한 뒤 저장돼요.',
        },
        {
          kind: 'p',
          text: '일반 팀 회의 기록이나 강의 복습에는 Zoom 녹화만으로 충분해요. 다만 팟캐스트·인터뷰를 나중에 편집하거나, 통화 품질이 흔들려도 한 사람의 목소리만 깨끗하게 다시 들어야 하는 작업이라면 각 참가자의 컴퓨터에서 원본을 따로 녹화하는 도구가 맞아요.',
        },
        {
          kind: 'p',
          text: 'OnAir는 Chrome 데스크톱 브라우저에서 바로 여는 온라인 미팅 도구예요. 진행자는 Google로 로그인하고, 게스트는 진행자가 보낸 링크를 Chrome에서 열면 설치나 가입 없이 들어와요. 녹화를 켜면 참가자마다 자기 브라우저에서 자기 마이크 음성(48kHz)·카메라 영상(최대 1080p)·공유 화면을 인터넷으로 압축되기 전 원본 그대로 각각 녹화해요.',
        },
        {
          kind: 'list',
          items: [
            '녹화는 조각 단위로 올라가고, 끝나면 시작 시각을 0초에 맞춘 사람별 결과 폴더로 받아요. 통화가 잠깐 끊겨도 각자 컴퓨터에서 녹화한 원본은 남아요.',
            '사람별 파일이 분리돼 있어 한 사람의 목소리만 따로 다시 듣거나 편집할 때 사람별로 음량을 조절하기 쉬워요.',
            '녹화 시작과 정지는 미팅방 안에서만 누를 수 있고, 참가자 목록에 녹음 봇이 들어오지 않아요.',
            '녹화 결과는 MCP(Claude·Cursor 등 AI 에이전트)·CLI·REST API로 꺼내 쓸 수 있고, 녹화가 끝나면 웹훅으로 알림을 받을 수 있어요. 실시간 자막과 AI 회의록 자동 정리는 현재 준비 중이에요.',
            '오픈베타 동안 무료로 월 10회, 미팅당 최대 4명까지 쓸 수 있고 원본은 7일, 결과 폴더는 14일 보관해요.',
          ],
        },
        {
          kind: 'p',
          text: '녹화한 회의를 문서로 정리하는 양식이 필요하면 [회의록 양식 가이드](/guides/meeting-minutes-template)를 참고하고, 사람별 원본 트랙 녹화 방식이 궁금하다면 [OnAir 기능 보기](/features)에서 자세히 확인하세요.',
        },
      ],
    },
  ],
  sources: [
    {
      label: 'Zoom Support — Getting started with computer and cloud recording',
      url: 'https://support.zoom.com/hc/en/article?id=zm_kb&sysparm_article=KB0059856',
    },
    {
      label: 'Zoom Support — Enabling or disabling computer recording',
      url: 'https://support.zoom.com/hc/en/article?id=zm_kb&sysparm_article=KB0063640',
    },
    {
      label: 'Zoom Support — Starting a computer recording',
      url: 'https://support.zoom.com/hc/en/article?id=zm_kb&sysparm_article=KB0076922',
    },
    {
      label: 'Zoom Support — Managing computer recordings',
      url: 'https://support.zoom.com/hc/en/article?id=zm_kb&sysparm_article=KB0063423',
    },
    {
      label: 'Zoom Support — Troubleshooting computer recording issues',
      url: 'https://support.zoom.com/hc/en/article?id=zm_kb&sysparm_article=KB0061761',
    },
    {
      label: 'Zoom Support — Starting a cloud recording',
      url: 'https://support.zoom.com/hc/en/article?id=zm_kb&sysparm_article=KB0062627',
    },
    {
      label: 'Zoom Support — Managing and sharing cloud recordings',
      url: 'https://support.zoom.com/hc/en/article?id=zm_kb&sysparm_article=KB0067567',
    },
    {
      label: 'Zoom Support — Changing basic and advanced cloud recording settings',
      url: 'https://support.zoom.com/hc/en/article?id=zm_kb&sysparm_article=KB0064676',
    },
    {
      label: 'Zoom Support — Starting a cloud recording on iOS and Android',
      url: 'https://support.zoom.com/hc/en/article?id=zm_kb&sysparm_article=KB0066238',
    },
    {
      label: 'Zoom Support — Troubleshooting audio issues',
      url: 'https://support.zoom.com/hc/en/article?id=zm_kb&sysparm_article=KB0061902',
    },
    {
      label: 'Zoom Support — Sharing background music or computer audio on Zoom',
      url: 'https://support.zoom.com/hc/en/article?id=zm_kb&sysparm_article=KB0063608',
    },
  ],
};
