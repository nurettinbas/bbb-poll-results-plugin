import type { Audience, ChannelKey } from './types';

export const AUDIENCES: Audience[] = ['owner', 'moderators', 'selected', 'everyone'];

/**
 * Which sub-channels must hold an entry for an audience. "selected" uses the moderators channel with
 * extra receivers; "everyone" includes moderators.
 */
export function channelsFor(audience: Audience): Record<ChannelKey, boolean> {
  return {
    mods: audience !== 'owner',
    all: audience === 'everyone',
  };
}

/**
 * Audience implied by the owner's own entries (used after a page reload when nothing was stored).
 * An entry with extra receivers reads as "moderators": without the stored list the owner's client
 * cannot know who was picked, so it falls back to the narrower audience.
 */
export function audienceFrom(has: Record<ChannelKey, boolean>): Audience {
  if (has.all) return 'everyone';
  if (has.mods) return 'moderators';
  return 'owner';
}

export function isAudience(value: unknown): value is Audience {
  return typeof value === 'string' && (AUDIENCES as string[]).includes(value);
}
