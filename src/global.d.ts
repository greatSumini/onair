// CSS 파일 및 Chrome File System Access API(lib.dom.d.ts 미내장 멤버) 전역 타입 선언.
declare module '*.css';

interface Window {
  showDirectoryPicker?: (options?: {
    id?: string;
    mode?: 'read' | 'readwrite';
    startIn?: 'desktop' | 'documents' | 'downloads' | 'music' | 'pictures' | 'videos';
  }) => Promise<FileSystemDirectoryHandle>;
}
