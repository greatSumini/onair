'use client';
// 선택된 take의 합치기 상태 폴링 · 요청(강제 포함) · 폴더 저장 · 웹훅 재전송을 관리하는 훅.
import { useEffect, useRef, useState } from 'react';
import { ApiCallError, api } from '@/client/api';
import {
  saveResultFolder,
  supportsDirectoryDownload,
  type FolderDownloadProgress,
} from '@/client/folder-download';
import type { AssembleStatusResponse, IncompleteTrackSummary } from '@/shared/types';

const POLL_MS = 4_000;

export interface IncompleteModalState {
  takeId: string;
  message: string;
  tracks: IncompleteTrackSummary[];
}

export interface WebhookMessage {
  ok: boolean;
  text: string;
}

export function useAssembleStatus(episodeId: string, selectedTakeId: string | null, enabled: boolean) {
  const [assembleState, setAssembleState] = useState<{ takeId: string; data: AssembleStatusResponse } | null>(null);
  const [assembleError, setAssembleError] = useState<string | null>(null);
  const [incompleteModal, setIncompleteModal] = useState<IncompleteModalState | null>(null);
  const [requestingAssemble, setRequestingAssemble] = useState(false);
  const [savingFolder, setSavingFolder] = useState(false);
  const [saveProgress, setSaveProgress] = useState<FolderDownloadProgress | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [canDirDownload, setCanDirDownload] = useState(false);
  const [resendingWebhook, setResendingWebhook] = useState(false);
  const [webhookMessage, setWebhookMessage] = useState<WebhookMessage | null>(null);
  const selectedTakeIdRef = useRef<string | null>(null);

  selectedTakeIdRef.current = selectedTakeId;

  useEffect(() => {
    setCanDirDownload(supportsDirectoryDownload());
  }, []);

  // take 전환 시 이전 take의 합치기·저장·웹훅 상태를 즉시 비워 혼선을 차단한다
  useEffect(() => {
    setAssembleState(null);
    setAssembleError(null);
    setIncompleteModal(null);
    setSaveProgress(null);
    setSaveMessage(null);
    setWebhookMessage(null);
  }, [selectedTakeId]);

  useEffect(() => {
    if (!enabled || !selectedTakeId) return;
    const targetTakeId = selectedTakeId;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const poll = async () => {
      if (cancelled) return;
      try {
        const res = await api.assembleStatus(episodeId, targetTakeId);
        if (cancelled || selectedTakeIdRef.current !== targetTakeId) return;
        if (res.job && res.job.takeId !== targetTakeId) return;
        setAssembleState({ takeId: targetTakeId, data: res });
        setAssembleError(null);
      } catch (e) {
        if (cancelled || selectedTakeIdRef.current !== targetTakeId) return;
        setAssembleError(e instanceof Error ? e.message : String(e));
      }
      if (!cancelled) timer = setTimeout(poll, POLL_MS);
    };
    void poll();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [enabled, selectedTakeId, episodeId]);

  useEffect(() => {
    if (!incompleteModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIncompleteModal(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [incompleteModal]);

  const handleRequestAssemble = async (targetTakeId: string, force = false) => {
    if (requestingAssemble) return;
    setRequestingAssemble(true);
    setAssembleError(null);
    if (force) setIncompleteModal(null);
    try {
      const res = await api.requestAssemble(
        episodeId,
        force ? { takeId: targetTakeId, force: true } : { takeId: targetTakeId },
      );
      if (selectedTakeIdRef.current !== targetTakeId) return;
      if (res.job && res.job.takeId !== targetTakeId) return;
      setAssembleState({ takeId: targetTakeId, data: res });
    } catch (e) {
      if (selectedTakeIdRef.current !== targetTakeId) return;
      if (e instanceof ApiCallError && e.body?.code === 'INCOMPLETE_UPLOADS') {
        setIncompleteModal({
          takeId: targetTakeId,
          message: e.message,
          tracks: e.body.incompleteTracks ?? [],
        });
        return;
      }
      setAssembleError(e instanceof Error ? e.message : '합치기를 시작하지 못했습니다.');
    } finally {
      setRequestingAssemble(false);
    }
  };

  const handleSaveFolder = async (targetTakeId: string, folderName: string) => {
    if (!assembleState || assembleState.takeId !== targetTakeId) return;
    const files = assembleState.data.files;
    if (files.length === 0 || savingFolder) return;
    setSavingFolder(true);
    setSaveProgress(null);
    setSaveMessage(null);
    setAssembleError(null);
    try {
      const result = await saveResultFolder(folderName, files, (p) => {
        if (selectedTakeIdRef.current === targetTakeId) setSaveProgress(p);
      });
      if (selectedTakeIdRef.current !== targetTakeId) return;
      if (result.cancelled) setSaveMessage('폴더 선택이 취소되었습니다.');
      else setSaveMessage(`${result.savedCount}개 파일을 로컬 폴더에 저장했습니다.`);
    } catch (e) {
      if (selectedTakeIdRef.current !== targetTakeId) return;
      setAssembleError(e instanceof Error ? e.message : '폴더 저장에 실패했습니다.');
    } finally {
      setSavingFolder(false);
    }
  };

  const handleResendWebhook = async (takeId: string) => {
    if (resendingWebhook) return;
    setResendingWebhook(true);
    setWebhookMessage(null);
    try {
      const { delivery } = await api.resendAssembleWebhook(episodeId, { takeId });
      if (selectedTakeIdRef.current !== takeId) return;
      setAssembleState((prev) =>
        prev && prev.takeId === takeId
          ? {
              takeId,
              data: {
                ...prev.data,
                webhookConfigured: true,
                webhookDeliveries: [delivery, ...(prev.data.webhookDeliveries ?? [])].slice(0, 5),
              },
            }
          : prev,
      );
      setWebhookMessage(
        delivery.state === 'succeeded'
          ? { ok: true, text: `웹훅을 전송했습니다 (HTTP ${delivery.httpStatus ?? 200}).` }
          : {
              ok: false,
              text: `웹훅 전송 실패${delivery.httpStatus ? ` (HTTP ${delivery.httpStatus})` : ''}: ${delivery.error ?? '알 수 없는 오류'}`,
            },
      );
    } catch (e) {
      if (selectedTakeIdRef.current !== takeId) return;
      setWebhookMessage({
        ok: false,
        text: e instanceof Error ? e.message : '웹훅을 다시 보내지 못했습니다.',
      });
    } finally {
      setResendingWebhook(false);
    }
  };

  const assemble = assembleState && selectedTakeId && assembleState.takeId === selectedTakeId ? assembleState.data : null;
  const activeIncompleteModal =
    incompleteModal && selectedTakeId && incompleteModal.takeId === selectedTakeId ? incompleteModal : null;

  return {
    assemble,
    assembleError,
    incompleteModal: activeIncompleteModal,
    closeIncompleteModal: () => setIncompleteModal(null),
    requestingAssemble,
    savingFolder,
    saveProgress,
    saveMessage,
    canDirDownload,
    resendingWebhook,
    webhookMessage,
    handleRequestAssemble,
    handleSaveFolder,
    handleResendWebhook,
  };
}
