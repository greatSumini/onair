'use client';
// 루트 레이아웃에 한 번 두는 분석 스크립트 로더. 환경변수에 ID가 있는 도구만, 허용한 화면에서만 싣는다.
import Script from 'next/script';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { analyticsConfig, isTrackedPath, startPosthog } from '@/client/analytics';

export function Analytics() {
  const pathname = usePathname() ?? '/';
  const tracked = isTrackedPath(pathname);

  useEffect(() => {
    if (tracked) startPosthog();
  }, [tracked]);

  if (!tracked) return null;
  const { gaId, clarityId } = analyticsConfig;
  return (
    <>
      {gaId ? (
        <>
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`} strategy="afterInteractive" />
          <Script id="ga4-init" strategy="afterInteractive">
            {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}window.gtag=gtag;gtag('js',new Date());gtag('config','${gaId}');`}
          </Script>
        </>
      ) : null}
      {clarityId ? (
        <Script id="clarity-init" strategy="afterInteractive">
          {`(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);})(window,document,"clarity","script","${clarityId}");`}
        </Script>
      ) : null}
    </>
  );
}
