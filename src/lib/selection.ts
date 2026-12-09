import type { Audience } from './types';
import { MAX_ID, MAX_SELECTED } from './limits';
import { cleanId, cleanText } from './text';
import { isAudience } from './audience';

/** A meeting member as the SDK's useUsersBasicInfo returns it (only the fields used here). */
export interface MemberRow {
  userId?: unknown;
  extId?: unknown;
  name?: unknown;
  bot?: unknown;
  isModerator?: unknown;
  role?: unknown;
}

export interface Candidate {
  /** Stable across rejoins when the meeting passes an external user id. */
  key: string;
  userId: string;
  name: string;
}

/**
 * Key that survives a rejoin: BBB gives a new userId on every join, but the extId (the userID the
 * meeting's join call passed) stays the same. Falls back to the userId when there is no extId.
 */
export function memberKey(member: MemberRow): string {
  const extId = cleanId(member.extId, MAX_ID);
  if (extId) return `e:${extId}`;
  const userId = cleanId(member.userId, MAX_ID);
  return userId ? `u:${userId}` : '';
}

function isModeratorRow(member: MemberRow): boolean {
  return member.isModerator === true || String(member.role || '').toUpperCase() === 'MODERATOR';
}

/** People the owner can pick: everyone in the meeting except the owner, moderators (they always see) and bots. */
export function candidatesOf(members: MemberRow[] | undefined | null, ownerId: string): Candidate[] {
  const seen = new Set<string>();
  const list: Candidate[] = [];
  for (const member of Array.isArray(members) ? members : []) {
    if (!member || member.bot === true || isModeratorRow(member)) continue;
    const userId = cleanId(member.userId, MAX_ID);
    const key = memberKey(member);
    if (!userId || !key || userId === ownerId || seen.has(userId)) continue;
    seen.add(userId);
    list.push({ key, userId, name: cleanText(member.name, 64) || userId });
  }
  return list.sort((a, b) => a.name.localeCompare(b.name));
}

/** Current userIds of the picked people who are in the meeting now (sorted, unique, capped). */
export function receiversOf(candidates: Candidate[], selected: string[]): string[] {
  const keys = new Set(selected);
  const ids = candidates.filter((c) => keys.has(c.key)).map((c) => c.userId);
  return Array.from(new Set(ids)).sort().slice(0, MAX_SELECTED);
}

/** Short, order-independent hash of a receiver list; '' for none. Not a secret, only a change marker. */
export function receiversKey(userIds: string[]): string {
  if (userIds.length === 0) return '';
  const text = Array.from(new Set(userIds)).sort().join('\n');
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `${hash.toString(36)}${userIds.length.toString(36)}`.slice(0, 16);
}

export interface StoredChoice {
  audience: Audience;
  selected: string[];
}

const STORAGE_PREFIX = 'bbb-poll-results:choice:';

/** Reads the owner's choice for a poll from this tab's sessionStorage (survives a page reload). */
export function parseStoredChoice(raw: string | null): StoredChoice | null {
  if (!raw || raw.length > 64_000) return null;
  try {
    const value = JSON.parse(raw) as { audience?: unknown; selected?: unknown };
    if (!isAudience(value.audience) || !Array.isArray(value.selected)) return null;
    const selected = value.selected
      .filter((key): key is string => typeof key === 'string' && /^[eu]:/.test(key) && key.length <= MAX_ID + 2)
      .slice(0, MAX_SELECTED);
    return { audience: value.audience, selected };
  } catch {
    return null;
  }
}

export function loadChoice(pollId: string): StoredChoice | null {
  try {
    return parseStoredChoice(window.sessionStorage.getItem(STORAGE_PREFIX + pollId));
  } catch {
    return null;
  }
}

export function saveChoice(pollId: string, choice: StoredChoice): void {
  try {
    // Older polls' choices are no longer needed.
    for (let i = window.sessionStorage.length - 1; i >= 0; i -= 1) {
      const key = window.sessionStorage.key(i);
      if (key && key.startsWith(STORAGE_PREFIX) && key !== STORAGE_PREFIX + pollId) window.sessionStorage.removeItem(key);
    }
    window.sessionStorage.setItem(STORAGE_PREFIX + pollId, JSON.stringify(choice));
  } catch {
    // Storage blocked: the choice simply does not survive a reload.
  }
}
