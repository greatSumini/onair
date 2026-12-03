// 가이드(/guides/*) 목록 원본. 목록 화면·상세 화면·sitemap.xml·llms.txt가 모두 여기서 읽는다. 새 글은 파일을 만들고 여기에 더한다.
import { meetingMinutesTemplate } from './meeting-minutes-template';
import type { Guide } from './types';
import { zoomRecording } from './zoom-recording';

export type { Guide } from './types';

export const GUIDES: readonly Guide[] = [meetingMinutesTemplate, zoomRecording];

export const getGuide = (slug: string): Guide | undefined => GUIDES.find((g) => g.slug === slug);
