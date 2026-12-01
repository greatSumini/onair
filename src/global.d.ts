// CSS 파일 및 Chrome File System Access API(lib.dom.d.ts 미내장 멤버) 전역 타입 선언.
declare module '*.css';

interface PodroomTestHook {
  /** 개발 환경 전용: 트랙을 실제로 stop(readyState='ended')한 뒤 ended 이벤트를 발생시켜 장치 뽑힘을 재현한다 */
  endTrack(kind: 'mic' | 'cam'): { readyState: MediaStreamTrackState; deviceId: string | null };
}

interface Window {
  showDirectoryPicker?: (options?: {
    id?: string;
    mode?: 'read' | 'readwrite';
    startIn?: 'desktop' | 'documents' | 'downloads' | 'music' | 'pictures' | 'videos';
  }) => Promise<FileSystemDirectoryHandle>;
  __podroomTest?: PodroomTestHook;
}
