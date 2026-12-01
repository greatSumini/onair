'use client';
// 디스크 여유 표시 — 조각을 올리기 전 탭 안 저장소에 잠깐 두므로 여유가 필요하다.
import { useEffect, useState } from 'react';
import { diskFreeBytes } from '@/client/devices';

const GB = 1e9;
const MIN_BYTES = 5 * GB;

/** "디스크 여유 약 NNN GB". 5GB 미만이면 경고 색과 "여유가 부족합니다" 문구. 알 수 없으면 "확인 불가" */
export function DiskSpace(): React.ReactNode {
  /** undefined: 재는 중, null: 알 수 없음 */
  const [free, setFree] = useState<number | null | undefined>(undefined);

  // 마운트 후에만 잰다(서버 렌더에는 navigator가 없다)
  useEffect(() => {
    let alive = true;
    void diskFreeBytes().then((bytes) => {
      if (alive) setFree(bytes);
    });
    return () => {
      alive = false;
    };
  }, []);

  if (free === undefined) {
    return (
      <div className="check">
        <span className="dot" style={{ background: '#3a3c44' }} />
        <span className="what">디스크 여유</span>
        <span className="muted small">확인 중</span>
      </div>
    );
  }

  if (free === null) {
    return (
      <div className="check">
        <span className="dot" style={{ background: '#3a3c44' }} />
        <span className="what">디스크 여유</span>
        <span className="muted small">확인 불가</span>
      </div>
    );
  }

  const gb = Math.floor(free / GB);
  const low = free < MIN_BYTES;
  return (
    <div className="check" data-testid="disk-space">
      <span className={low ? 'dot warn' : 'dot ok'} />
      <span className="what">
        디스크 여유 약 {gb}GB <span className="muted small">(필요 약 5GB)</span>
        {low && (
          <>
            <br />
            <span className="warn small">여유가 부족합니다. 파일을 정리한 뒤 입장해 주세요</span>
          </>
        )}
      </span>
      {low ? <span className="warn small">부족</span> : <span className="ok small">OK</span>}
    </div>
  );
}
