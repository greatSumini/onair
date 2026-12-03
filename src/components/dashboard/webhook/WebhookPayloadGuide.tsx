// 완료 웹훅 전송 헤더 · 페이로드 구조 · HMAC 서명 검증 코드 가이드.
import { Code2 } from 'lucide-react';

const PAYLOAD_SAMPLE = `{
  "version": 1,
  "event": "assemble.succeeded",
  "deliveryId": "whd_...",
  "episode": { "id": "261201-k3f9", "name": "EP03 · AI 커닝페이퍼" },
  "take": { "id": "t01", "startAtMs": 1733056000000, "stoppedAtMs": 1733059600000 },
  "job": { "id": "j_...", "state": "succeeded", "generation": 1 },
  "result": {
    "resultPageUrl": "https://onair.so/261201-k3f9/result",
    "retentionDays": 14,
    "downloadExpiresAtMs": 1733146400000,
    "totalBytes": 7123456789,
    "manifest": { "version": 1, "participants": [ ... ] },
    "files": [
      { "path": "manifest.json", "size": 1234, "sha256": "...", "downloadUrl": "https://..." },
      { "path": "진행자/mic.wav", "size": 350000000, "sha256": "...", "downloadUrl": "https://..." }
    ]
  }
}`;

const VERIFY_SAMPLE = `// Node.js 서명 검증 예시
import crypto from 'node:crypto';
const ts = req.headers['x-onair-timestamp'];
const sig = req.headers['x-onair-signature']; // "sha256=..."
const expected = 'sha256=' + crypto.createHmac('sha256', SECRET).update(\`\${ts}.\${rawBody}\`).digest('hex');
const valid = crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));`;

export function WebhookPayloadGuide() {
  return (
    <details className="mt-4 rounded-xl border border-white/[0.07] bg-[#0B0B0E] px-3.5 py-2.5">
      <summary className="flex cursor-pointer list-none items-center gap-2 text-xs font-medium text-zinc-400 hover:text-zinc-200">
        <Code2 className="h-3.5 w-3.5 text-zinc-500" />
        <span>전송 헤더 · 페이로드 구조 · 서명 검증 예시 보기</span>
      </summary>
      <div className="mt-3 space-y-3 text-[11px] text-zinc-400">
        <div>
          <div className="mb-1 font-medium text-zinc-300">전송 헤더</div>
          <ul className="space-y-0.5 font-mono text-zinc-400">
            <li>X-OnAir-Event: assemble.succeeded | assemble.failed | transcript.ready | webhook.test</li>
            <li>X-OnAir-Delivery: whd_... (중복 수신 방지용 고유 ID)</li>
            <li>X-OnAir-Timestamp: &lt;unix-seconds&gt;</li>
            <li>X-OnAir-Signature: sha256=&lt;HMAC-SHA256(secret, &quot;timestamp.rawBody&quot;)&gt;</li>
            <li>Authorization: (설정한 경우에만 포함)</li>
          </ul>
        </div>
        <div>
          <div className="mb-1 font-medium text-zinc-300">assemble.succeeded 페이로드</div>
          <pre className="overflow-x-auto rounded-lg border border-white/[0.06] bg-[#141418] p-3 font-mono text-[11px] leading-relaxed text-zinc-300">
            {PAYLOAD_SAMPLE}
          </pre>
        </div>
        <div>
          <div className="mb-1 font-medium text-zinc-300">서명 검증</div>
          <pre className="overflow-x-auto rounded-lg border border-white/[0.06] bg-[#141418] p-3 font-mono text-[11px] leading-relaxed text-zinc-300">
            {VERIFY_SAMPLE}
          </pre>
        </div>
      </div>
    </details>
  );
}
