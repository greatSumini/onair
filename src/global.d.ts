// CSS 파일 및 Chrome File System Access API(lib.dom.d.ts 미내장 멤버) 전역 타입 선언.
declare module '*.css';

interface PodroomTestHook {
  /** 개발 환경 전용: 트랙을 실제로 stop(readyState='ended')한 뒤 ended 이벤트를 발생시켜 장치 뽑힘을 재현한다 */
  endTrack(kind: 'mic' | 'cam'): { readyState: MediaStreamTrackState; deviceId: string | null };
  /** 개발 환경 전용: 녹화기가 쓰는 원본 카메라 트랙 상태(배경 처리가 원본을 건드리지 않는지 확인용) */
  camState(): { readyState: MediaStreamTrackState; enabled: boolean; height: number | null };
}

interface Window {
  showDirectoryPicker?: (options?: {
    id?: string;
    mode?: 'read' | 'readwrite';
    startIn?: 'desktop' | 'documents' | 'downloads' | 'music' | 'pictures' | 'videos';
  }) => Promise<FileSystemDirectoryHandle>;
  __podroomTest?: PodroomTestHook;
}
