import { readFileSync, writeFileSync } from 'node:fs';
// 사용: node scripts/stt-compare.mjs <deepgram|soniox|assemblyai> <16kHz mono s16 wav> <out.json>
// 실시간 속도로 흘려 보내 최종 문장·지연(p50/p90)을 잰다. 키는 DEEPGRAM_API_KEY·SONIOX_API_KEY·ASSEMBLYAI_API_KEY 환경변수.
const [vendor, file, out] = process.argv.slice(2);
const wav = readFileSync(file).subarray(44);
const CH = 3200; // 100ms @16k s16
const E = process.env;
let url, opts = {}, init = null, endMsg;
if (vendor === 'deepgram') {
  url = 'wss://api.deepgram.com/v1/listen?model=nova-3&language=ko&encoding=linear16&sample_rate=16000&channels=1&punctuate=true&smart_format=true&interim_results=true';
  opts = { protocols: ['token', E.DEEPGRAM_API_KEY] }; endMsg = JSON.stringify({ type: 'CloseStream' });
} else if (vendor === 'soniox') {
  url = 'wss://stt-rt.soniox.com/transcribe-websocket';
  init = JSON.stringify({ api_key: E.SONIOX_API_KEY, model: 'stt-rt-v6', audio_format: 'pcm_s16le', sample_rate: 16000, num_channels: 1, language_hints: ['ko'], enable_endpoint_detection: true }); endMsg = '';
} else {
  url = 'wss://streaming.assemblyai.com/v3/ws?sample_rate=16000&encoding=pcm_s16le&speech_model=assemblyai-stt-3-7-realtime&language_codes=ko&format_turns=true';
  opts = { headers: { Authorization: E.ASSEMBLYAI_API_KEY } }; endMsg = JSON.stringify({ type: 'Terminate' });
}
const ws = new WebSocket(url, opts); ws.binaryType = 'arraybuffer';
let t0 = 0; const finals = []; const lat = []; const errs = [];
const rec = (text, endSec) => { if (!text) return; finals.push(text); if (endSec != null) lat.push((performance.now() - t0) / 1000 - endSec); };
ws.onmessage = (ev) => {
  const m = JSON.parse(typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString());
  if (vendor === 'deepgram') { if (m.type === 'Results' && m.is_final) rec(m.channel.alternatives[0].transcript, m.start + m.duration); else if (m.type==='Error'||m.err_code) errs.push(m); }
  else if (vendor === 'soniox') { if (m.error_code) errs.push(m); const fs = (m.tokens || []).filter(t => t.is_final && t.text !== '<end>'); if (fs.length) rec(fs.map(t => t.text).join(''), fs.at(-1).end_ms / 1000); if (m.finished) ws.close(); }
  else { if (m.type === 'Turn' && m.end_of_turn && (m.turn_is_formatted ?? true)) rec(m.transcript, m.words?.length ? m.words.at(-1).end / 1000 : null); else if (m.type === 'Termination') ws.close(); else if (m.error) errs.push(m); }
};
ws.onerror = (e) => errs.push(String(e.message || e));
ws.onclose = (e) => {
  lat.sort((a, b) => a - b);
  const q = (p) => lat.length ? +lat[Math.min(lat.length - 1, Math.floor(p * lat.length))].toFixed(2) : null;
  const text = vendor === 'soniox' ? finals.join('') : finals.join(' ');
  writeFileSync(out, JSON.stringify({ vendor, file, close: e.code, errs, p50: q(0.5), p90: q(0.9), n: lat.length, text }, null, 1));
  console.log(vendor, file, 'close', e.code, 'errs', JSON.stringify(errs).slice(0, 300), 'p50', q(0.5), 'p90', q(0.9), 'chars', text.length);
  process.exit(0);
};
ws.onopen = async () => {
  if (init !== null) ws.send(init);
  t0 = performance.now();
  for (let i = 0, k = 0; i < wav.length; i += CH, k++) {
    ws.send(wav.subarray(i, i + CH));
    const wait = t0 + (k + 1) * 100 - performance.now(); if (wait > 0) await new Promise(r => setTimeout(r, wait));
  }
  ws.send(endMsg);
};
setTimeout(() => { console.log(vendor, file, 'TIMEOUT'); ws.close(); }, 420000);
