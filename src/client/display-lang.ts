// 화면 표시 언어(ko 기본). Google 민감 범위 심사용 영어 시연 영상을 위해 `?lang=en`을 한 번 열면 이 브라우저에 기억한다(`?lang=ko`로 되돌림).
// 지금은 캘린더 연결 카드·캘린더 모달·캘린더 버튼만 영어 문구가 있다.
import { useEffect, useState } from 'react';

const STORAGE_KEY = 'onair_lang';

export function useEnglish(): boolean {
  const [english, setEnglish] = useState(false);
  useEffect(() => {
    const param = new URLSearchParams(location.search).get('lang');
    try {
      if (param === 'en') localStorage.setItem(STORAGE_KEY, 'en');
      if (param === 'ko') localStorage.removeItem(STORAGE_KEY);
      setEnglish(localStorage.getItem(STORAGE_KEY) === 'en');
    } catch {
      setEnglish(param === 'en');
    }
  }, []);
  return english;
}

/** `const L = pick(english)` → `L('한국어', 'English')` */
export const pick =
  (english: boolean) =>
  (ko: string, en: string): string =>
    english ? en : ko;
