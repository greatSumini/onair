'use client';
// MediaStreamTrack 하나를 <video> 요소의 srcObject에 안전하게 연결·해제하는 공통 훅.
import { useEffect, useRef, type RefObject } from 'react';

export function useTrackVideo(
  track: MediaStreamTrack | null | undefined,
  enabled = true,
): RefObject<HTMLVideoElement | null> {
  const ref = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    if (track && enabled) {
      video.srcObject = new MediaStream([track]);
      void video.play().catch(() => undefined);
    } else {
      video.srcObject = null;
    }
    return () => {
      video.srcObject = null;
    };
  }, [track, enabled]);

  return ref;
}
