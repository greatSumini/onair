// Developer Docs·가이드 본문 블록(DocBlock) 렌더러. 글 안의 `코드`와 [글자](주소)만 해석한다.
import Link from 'next/link';
import type { ReactNode } from 'react';
import type { DocBlock } from '@/content/developer-docs';

/** `코드`와 [글자](주소)만 해석하는 인라인 렌더러 */
function Inline({ text }: { text: string }) {
  const parts: ReactNode[] = [];
  const re = /`([^`]+)`|\[([^\]]+)\]\(([^)]+)\)/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    if (m[1] !== undefined) {
      parts.push(
        <code key={m.index} className="font-mono text-[12.5px] text-zinc-200">
          {m[1]}
        </code>,
      );
    } else {
      parts.push(
        <Link key={m.index} href={m[3]} className="text-zinc-200 underline underline-offset-4">
          {m[2]}
        </Link>,
      );
    }
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}

/** variant 'api'는 표의 앞 칸을 코드 글꼴로(Developer Docs), 'prose'는 모든 칸을 본문 글꼴로(가이드) 쓴다 */
export function DocBlockView({ block, variant = 'api' }: { block: DocBlock; variant?: 'api' | 'prose' }) {
  switch (block.kind) {
    case 'p':
      return (
        <p className="mt-2.5 text-sm leading-relaxed text-zinc-400 break-keep">
          <Inline text={block.text} />
        </p>
      );
    case 'label':
      return <div className="mt-4 text-xs font-medium text-zinc-300">{block.text}</div>;
    case 'code':
      return (
        <pre
          className={`mt-3 overflow-x-auto rounded-xl border border-white/[0.07] bg-[#0B0B0E] p-4 font-mono text-[12px] leading-relaxed text-zinc-300 ${variant === 'prose' ? 'whitespace-pre-wrap break-keep' : ''}`}
        >
          {block.text}
        </pre>
      );
    case 'list':
      return (
        <ul className="mt-3 list-disc space-y-2.5 pl-5 text-sm leading-relaxed text-zinc-400 marker:text-zinc-600">
          {block.items.map((item) => (
            <li key={item} className="break-keep">
              <Inline text={item} />
            </li>
          ))}
        </ul>
      );
    case 'table':
      return (
        <div className="mt-4 overflow-x-auto rounded-xl border border-white/[0.07] bg-[#0B0B0E]">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-white/[0.07] text-zinc-500">
                {block.head.map((h) => (
                  <th key={h} className="px-3.5 py-2.5 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {block.rows.map((row) => (
                <tr key={row.join('|')}>
                  {row.map((cell, i) => (
                    <td
                      key={i}
                      className={
                        variant === 'api' && i < row.length - 1
                          ? 'px-3.5 py-2.5 font-mono text-[11.5px] whitespace-nowrap text-zinc-200'
                          : 'px-3.5 py-2.5 leading-relaxed text-zinc-400 break-keep'
                      }
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
  }
}
