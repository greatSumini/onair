'use client';
// MediaStreamTrack 하나를 <video> 요소로 렌더링한다.
import { useTrackVideo } from '@/components/ui/useTrackVideo';

export interface StreamVideoProps {
  track: MediaStreamTrack;
  mirror?: boolean;
  fit?: 'cover' | 'contain';
}

export function StreamVideo({ track, mirror, fit = 'cover' }: StreamVideoProps): React.ReactNode {
  const ref = useTrackVideo(track);
  return (
    <video
      ref={ref}
      muted
      playsInline
      autoPlay
      className={`h-full w-full ${fit === 'cover' ? 'object-cover' : 'object-contain'} ${mirror ? '-scale-x-100' : ''}`}
    />
  );
}
