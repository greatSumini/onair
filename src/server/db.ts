// D1 Gateway(Cloudflare Worker)와 로컬 node:sqlite를 같은 SQL 인터페이스로 감싼 DB 계층.
import type { BetaApplication, EpisodeAccess, User, UserStatus } from '@/shared/types';
import { loadEnv } from './env';

export interface DbQueryResult<T = Record<string, unknown>> {
  results: T[];
  changes: number;
}

export interface Db {
  readonly kind: 'sqlite' | 'd1-gateway';
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<DbQueryResult<T>>;
  execute(sql: string, params?: unknown[]): Promise<number>;
  batch(statements: { sql: string; params?: unknown[] }[]): Promise<DbQueryResult[]>;
}

export function getDb(): Db {
  void loadEnv;
  throw new Error('미구현');
}

export function resetDbForTest(): void {
  throw new Error('미구현');
}

export async function findUserById(_id: string): Promise<User | null> {
  throw new Error('미구현');
}

export async function findUserByGoogleSub(_googleSub: string): Promise<User | null> {
  throw new Error('미구현');
}

export async function upsertGoogleUser(_input: {
  googleSub: string;
  email: string;
  name: string;
  picture: string | null;
  forceAdmin?: boolean;
  forceApproved?: boolean;
}): Promise<User> {
  throw new Error('미구현');
}

export async function updateUserStatus(_userId: string, _status: UserStatus): Promise<User | null> {
  throw new Error('미구현');
}

export async function getBetaApplication(_userId: string): Promise<BetaApplication | null> {
  throw new Error('미구현');
}

export async function saveBetaApplication(_input: Omit<BetaApplication, 'createdAtMs'>): Promise<{
  application: BetaApplication;
  created: boolean;
}> {
  throw new Error('미구현');
}

export async function listUsersWithApplications(): Promise<{ user: User; application: BetaApplication | null }[]> {
  throw new Error('미구현');
}

export async function createEpisodeAccess(_input: {
  episodeId: string;
  ownerId: string;
  maxParticipants: number;
}): Promise<EpisodeAccess> {
  throw new Error('미구현');
}

export async function getEpisodeAccess(_episodeId: string): Promise<EpisodeAccess | null> {
  throw new Error('미구현');
}

export async function listOwnerEpisodeAccess(_ownerId: string): Promise<EpisodeAccess[]> {
  throw new Error('미구현');
}

export async function countOwnerEpisodesSince(_ownerId: string, _sinceMs: number): Promise<number> {
  throw new Error('미구현');
}

export async function bumpEpisodeInviteVersion(_episodeId: string, _ownerId: string): Promise<EpisodeAccess | null> {
  throw new Error('미구현');
}
