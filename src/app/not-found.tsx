// 없는 주소의 404 화면. 회차 페이지는 id 형식이 아니면 notFound()로 여기로 온다.
import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteShell } from '@/components/site/SiteShell';
import { StateMessage } from '@/components/ui/StateMessage';

export const metadata: Metadata = { title: '페이지를 찾을 수 없습니다 — OnAir' };

export default function NotFound() {
  return (
    <SiteShell>
      <StateMessage
        kind="error"
        title="페이지를 찾을 수 없습니다"
        body="주소가 바뀌었거나 없는 페이지입니다. 초대 링크로 들어왔다면 진행자에게 링크를 다시 받아 주세요."
        action={
          <Link href="/" className="text-sm font-medium text-zinc-200 underline underline-offset-4 hover:text-white">
            OnAir 홈으로
          </Link>
        }
      />
    </SiteShell>
  );
}
