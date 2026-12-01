'use client';
// 화면 1 — 회차 만들기(진행자). 시안: mockups/1-new.html
import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiCallError, api } from '@/client/api';
import type { EpisodeWithLinks } from '@/shared/types';

const ADMIN_KEY = 'podcast-room:admin-key';

const STYLE = `
button.btn, a.btn { cursor: pointer; font-family: inherit; text-decoration: none; }
button.btn:disabled { opacity: .45; cursor: default; }
.home-link { word-break: break-all; }
.home-actions { display: flex; gap: 8px; justify-content: flex-end; flex-wrap: wrap; }
`;

/** `/id?t=…` → `/id/result?t=…` */
function resultPath(hostPath: string): string {
  const url = new URL(hostPath, 'http://x');
  return `${url.pathname.replace(/\/$/, '')}/result${url.search}`;
}

function shortDate(ms: number): string {
  const d = new Date(ms);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

/**
 * - 관리 키: 주소의 `?key=`로 처음 한 번 받고 localStorage('podcast-room:admin-key')에 둔 뒤 주소에서 지운다. 없으면 키 입력칸만 보여 준다.
 * - 회차 이름 입력 → [만들기] → api.createEpisode → 진행자 링크·게스트 링크(location.origin + path)를 각각 [복사] 버튼과 함께 보여 준다.
 *   진행자 링크에는 "녹화 시작·정지 권한" 설명을 붙인다.
 * - 아래에 지난 회차 목록(api.listEpisodes): 이름, 만든 날짜, take 수, [진행자로 입장] [게스트 링크 복사] [결과 보기 → /{id}/result?t=…(진행자 토큰)].
 * - 401이면 저장한 키를 지우고 키 입력칸으로 돌아간다.
 */
export function HomeScreen(): React.ReactNode {
  const [mounted, setMounted] = useState(false);
  const [origin, setOrigin] = useState('');
  const [adminKey, setAdminKey] = useState<string | null>(null);
  const [keyInput, setKeyInput] = useState('');
  const [name, setName] = useState('');
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<EpisodeWithLinks | null>(null);
  const [episodes, setEpisodes] = useState<EpisodeWithLinks[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 마운트 후에만 주소·localStorage를 읽는다
  useEffect(() => {
    setOrigin(location.origin);
    const params = new URLSearchParams(location.search);
    const fromUrl = params.get('key');
    if (fromUrl) {
      localStorage.setItem(ADMIN_KEY, fromUrl);
      params.delete('key');
      const query = params.toString();
      history.replaceState(null, '', `${location.pathname}${query ? `?${query}` : ''}${location.hash}`);
    }
    setAdminKey(fromUrl || localStorage.getItem(ADMIN_KEY));
    setMounted(true);
    return () => {
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
    };
  }, []);

  const handleError = useCallback((err: unknown) => {
    if (err instanceof ApiCallError && err.status === 401) {
      localStorage.removeItem(ADMIN_KEY);
      setAdminKey(null);
      setEpisodes(null);
      setCreated(null);
      setError('관리 키가 맞지 않습니다. 다시 넣어 주세요.');
      return;
    }
    setError(err instanceof Error ? err.message : '알 수 없는 오류가 났습니다.');
  }, []);

  useEffect(() => {
    if (!adminKey) return;
    let cancelled = false;
    api.listEpisodes(adminKey).then(
      (res) => {
        if (cancelled) return;
        setEpisodes([...res.episodes].sort((a, b) => b.episode.createdAtMs - a.episode.createdAtMs));
      },
      (err: unknown) => {
        if (!cancelled) handleError(err);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [adminKey, handleError]);

  const submitKey = (e: React.FormEvent) => {
    e.preventDefault();
    const key = keyInput.trim();
    if (!key) return;
    localStorage.setItem(ADMIN_KEY, key);
    setKeyInput('');
    setError(null);
    setAdminKey(key);
  };

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!adminKey || !trimmed || creating) return;
    setCreating(true);
    setError(null);
    try {
      const res = await api.createEpisode(adminKey, { name: trimmed });
      setCreated(res);
      setName('');
      setEpisodes((prev) => [res, ...(prev ?? []).filter((x) => x.episode.id !== res.episode.id)]);
    } catch (err) {
      handleError(err);
    } finally {
      setCreating(false);
    }
  };

  const copy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(id);
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
      copiedTimer.current = setTimeout(() => setCopied(null), 1500);
    } catch {
      setError('복사하지 못했습니다. 주소를 직접 선택해 복사해 주세요.');
    }
  };

  const full = (path: string) => `${origin}${path}`;

  const top = (
    <div className="top">
      <span className="title">녹화실</span>
      <span className="muted small">진행자</span>
    </div>
  );

  if (!mounted) {
    return (
      <>
        <style>{STYLE}</style>
        {top}
      </>
    );
  }

  if (!adminKey) {
    return (
      <>
        <style>{STYLE}</style>
        {top}
        <div className="wrap">
          <h1>관리 키</h1>
          <p className="muted">회차를 만들려면 관리 키가 필요합니다. 이 브라우저에 저장됩니다.</p>
          <form className="card" style={{ marginTop: 20 }} onSubmit={submitKey}>
            <label htmlFor="admin-key">관리 키</label>
            <div className="row">
              <input
                id="admin-key"
                type="password"
                autoComplete="off"
                value={keyInput}
                onChange={(e) => setKeyInput(e.target.value)}
              />
              <button type="submit" className="btn primary" disabled={!keyInput.trim()}>
                확인
              </button>
            </div>
            {error && <p className="bad small" style={{ marginTop: 10 }}>{error}</p>}
          </form>
        </div>
      </>
    );
  }

  return (
    <>
      <style>{STYLE}</style>
      {top}
      <div className="wrap">
        <h1>새 회차</h1>
        <p className="muted">링크를 받은 사람은 바로 들어옵니다. 로그인이 없습니다.</p>
        <form className="card" style={{ marginTop: 20 }} onSubmit={create}>
          <label htmlFor="episode-name">회차 이름</label>
          <div className="row">
            <input
              id="episode-name"
              data-testid="episode-name"
              placeholder="EP03 · AI 커닝페이퍼 (조명근)"
              value={name}
              maxLength={100}
              onChange={(e) => setName(e.target.value)}
            />
            <button type="submit" className="btn primary" data-testid="create-episode" disabled={!name.trim() || creating}>
              {creating ? '만드는 중…' : '만들기'}
            </button>
          </div>
          {error && <p className="bad small" style={{ marginTop: 10 }}>{error}</p>}
        </form>

        {created && (
          <>
            <h2>링크 <span className="muted small">— {created.episode.name}</span></h2>
            <div className="card">
              <div className="check">
                <span className="what">
                  <b>진행자 링크</b> <span className="muted small">— 녹화 시작·정지 권한이 있습니다. 진행자만 씁니다</span>
                  <br />
                  <span className="muted small home-link" data-testid="host-link">{full(created.hostPath)}</span>
                </span>
                <button type="button" className="btn" onClick={() => copy('new-host', full(created.hostPath))}>
                  {copied === 'new-host' ? '복사됨' : '복사'}
                </button>
              </div>
              <div className="check">
                <span className="what">
                  <b>게스트 링크</b> <span className="muted small">— 게스트 모두 같은 링크</span>
                  <br />
                  <span className="muted small home-link" data-testid="guest-link">{full(created.guestPath)}</span>
                </span>
                <button type="button" className="btn" onClick={() => copy('new-guest', full(created.guestPath))}>
                  {copied === 'new-guest' ? '복사됨' : '복사'}
                </button>
              </div>
            </div>
          </>
        )}

        <h2>지난 회차</h2>
        <div className="card">
          {episodes === null ? (
            <p className="muted small">불러오는 중…</p>
          ) : episodes.length === 0 ? (
            <p className="muted small">아직 만든 회차가 없습니다.</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>회차</th>
                  <th>만든 날짜</th>
                  <th>녹화</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {episodes.map(({ episode, hostPath, guestPath }) => (
                  <tr key={episode.id}>
                    <td>{episode.name}</td>
                    <td className="num">{shortDate(episode.createdAtMs)}</td>
                    <td className="num">
                      {episode.takes.length === 0 ? <span className="tag">대기</span> : `${episode.takes.length}회`}
                    </td>
                    <td>
                      <div className="home-actions">
                        <a className="btn" href={hostPath}>
                          진행자로 입장
                        </a>
                        <button type="button" className="btn" onClick={() => copy(`guest-${episode.id}`, full(guestPath))}>
                          {copied === `guest-${episode.id}` ? '복사됨' : '게스트 링크 복사'}
                        </button>
                        <a className="btn" href={resultPath(hostPath)}>
                          결과
                        </a>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </>
  );
}
