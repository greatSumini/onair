'use client';
// 결과 페이지의 회의 요약 · 대본. 녹화 중 실시간 전사를 쓴 take에만 보인다. 녹화 중·마무리 중이면 10초마다 다시 읽는다.
import { useEffect, useState } from 'react';
import { Download, FileText, Loader2, Sparkles } from 'lucide-react';
import { transcriptApi } from '@/client/transcript-api';
import { formatDuration } from '@/shared/summary';
import { transcriptToSrt, type TranscriptView } from '@/shared/transcript';

const POLL_MS = 10_000;
const PREVIEW = 8;

function SummaryBody({ markdown }: { markdown: string }): React.ReactNode {
  const blocks: React.ReactNode[] = [];
  let list: string[] = [];
  const flush = () => {
    if (list.length) {
      blocks.push(
        <ul key={`ul-${blocks.length}`} className="mb-3 list-disc space-y-1 pl-5">
          {list.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>,
      );
    }
    list = [];
  };
  for (const raw of markdown.split('\n')) {
    const line = raw.trim().replace(/\*\*(.+?)\*\*/g, '$1');
    if (!line) {
      flush();
      continue;
    }
    const heading = /^#{1,6}\s+(.*)$/.exec(line);
    const bullet = /^[-*]\s+(.*)$/.exec(line);
    if (heading) {
      flush();
      blocks.push(
        <div key={`h-${blocks.length}`} className="mb-1.5 mt-4 text-[13px] font-semibold text-zinc-100 first:mt-0">
          {heading[1]}
        </div>,
      );
    } else if (bullet) {
      list.push(bullet[1]);
    } else {
      flush();
      blocks.push(
        <p key={`p-${blocks.length}`} className="mb-3">
          {line}
        </p>,
      );
    }
  }
  flush();
  return <div className="text-[13px] leading-relaxed text-zinc-300 break-keep">{blocks}</div>;
}

function download(name: string, body: string, type: string): void {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function TranscriptPanel({ episodeId, takeId, episodeName }: { episodeId: string; takeId: string; episodeName: string }): React.ReactNode {
  const [view, setView] = useState<TranscriptView | null>(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    setView(null);
    setExpanded(false);
    const load = async () => {
      try {
        const next = await transcriptApi.view(episodeId, takeId);
        if (cancelled) return;
        setView(next);
        if (next.state === 'recording' || next.state === 'processing') timer = setTimeout(load, POLL_MS);
      } catch {
        // 대본이 없는 회차·권한 문제면 패널을 띄우지 않는다
      }
    };
    void load();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [episodeId, takeId]);

  if (!view || view.state === 'none' || (view.state !== 'processing' && view.segments.length === 0)) return null;

  const shown = expanded ? view.segments : view.segments.slice(0, PREVIEW);
  const base = `${episodeName}-${takeId}`.replace(/[\\/:*?"<>|]+/g, '_');
  const mdBody = view.summary ? `${view.markdown}\n---\n\n## 요약\n\n${view.summary}\n` : view.markdown;

  return (
    <section data-testid="transcript-panel" className="rounded-2xl border border-white/[0.08] bg-[#111114] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
          <FileText className="h-4 w-4 text-zinc-400" />
          회의 요약 · 대본
          <span className="text-xs font-normal text-zinc-500">
            {view.speakers.join(', ')} · {view.segments.length}문장
          </span>
        </div>
        {view.segments.length > 0 && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => download(`${base}.md`, mdBody, 'text/markdown;charset=utf-8')}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.09] bg-white/[0.03] px-3 text-xs font-medium text-zinc-300 transition-colors hover:bg-white/[0.07] hover:text-zinc-100"
            >
              <Download className="h-3.5 w-3.5" />
              대본 .md
            </button>
            <button
              type="button"
              onClick={() => download(`${base}.srt`, transcriptToSrt(view.segments), 'application/x-subrip;charset=utf-8')}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.09] bg-white/[0.03] px-3 text-xs font-medium text-zinc-300 transition-colors hover:bg-white/[0.07] hover:text-zinc-100"
            >
              <Download className="h-3.5 w-3.5" />
              자막 .srt
            </button>
          </div>
        )}
      </div>

      <div className="mt-4 rounded-xl border border-white/[0.07] bg-[#0B0B0E] p-4">
        <div className="mb-2 flex items-center gap-1.5 text-[11px] font-medium text-zinc-400">
          <Sparkles className="h-3.5 w-3.5" />
          요약
        </div>
        {view.summary ? (
          <div data-testid="transcript-summary">
            <SummaryBody markdown={view.summary} />
          </div>
        ) : view.state === 'recording' ? (
          <p className="text-xs text-zinc-500">녹화가 끝나면 요약을 만듭니다.</p>
        ) : view.state === 'processing' ? (
          <p className="inline-flex items-center gap-1.5 text-xs text-zinc-500">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            요약을 만드는 중입니다
          </p>
        ) : (
          <p className="text-xs text-zinc-500">이 take는 요약을 만들지 못했어요. 대본은 아래에서 볼 수 있어요.</p>
        )}
      </div>

      {view.segments.length > 0 && (
        <ul className="mt-4 space-y-2.5">
          {shown.map((s) => (
            <li key={`${s.participantId}-${s.startMs}`} className="flex gap-3 text-[13px] leading-relaxed">
              <span className="w-14 shrink-0 pt-0.5 font-mono text-[11px] tabular-nums text-zinc-500">{formatDuration(s.startMs)}</span>
              <span className="min-w-0 break-keep text-zinc-300">
                <span className="mr-1.5 font-semibold text-zinc-100">{s.speaker}</span>
                {s.text}
              </span>
            </li>
          ))}
        </ul>
      )}
      {view.segments.length > PREVIEW && (
        <button type="button" onClick={() => setExpanded((v) => !v)} className="mt-3 text-xs font-medium text-zinc-400 hover:text-zinc-200">
          {expanded ? '접기' : `전체 대본 보기 (${view.segments.length - PREVIEW}문장 더)`}
        </button>
      )}
      <p className="mt-4 text-[11px] text-zinc-500">대본은 녹화 후 14일 동안 보관됩니다. 에이전트는 MCP get_transcript · onair transcript로 받습니다.</p>
    </section>
  );
}
