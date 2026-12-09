import { useEffect, useMemo, useRef } from 'react';
import {
  DataChannelPushEntryFunctionUserRole,
  PluginApi,
  PushEntryFunction,
  pluginLogger,
} from 'bigbluebutton-html-plugin-sdk';
import type {
  Audience, ChannelEntry, ChannelKey, LivePollRow, PollRow, SharedPayload,
} from '../lib/types';
import { LIVE_POLL_SUBSCRIPTION, LIVE_POLL_SUBSCRIPTION_BASIC } from '../lib/query';
import { errorMessage, preferWorking } from '../lib/subscription';
import { buildAllPayload, buildModsPayload, payloadKey } from '../lib/snapshot';
import { ownEntries, parsePayload } from '../lib/validate';
import { audienceFrom, channelsFor } from '../lib/audience';
import { createThrottle, Throttle } from '../lib/throttle';
import { receiversKey } from '../lib/selection';
import {
  LARGE_VOTER_COUNT, PENDING_PUSH_TIMEOUT_MS, WRITE_INTERVAL_LARGE_MS, WRITE_INTERVAL_MS,
} from '../lib/limits';

const CHANNELS: ChannelKey[] = ['mods', 'all'];

export interface ChannelHandle {
  entries: ChannelEntry[] | undefined;
  loading: boolean;
  push: PushEntryFunction<SharedPayload> | undefined;
  replace: (entryId: string, payload: SharedPayload) => void;
  remove: (entryIds: string[]) => void;
}

export interface OwnerRelayState {
  payload: SharedPayload | null;
  audience: Audience;
  pending: boolean;
  unavailable: boolean;
}

export interface OwnerRelayProps {
  pluginApi: PluginApi;
  userId: string;
  poll: PollRow;
  /** Audience the owner picked in this session for this poll; null = follow what is in the channel. */
  desired: Audience | null;
  /** For the "selected" audience: current userIds of the picked people (besides moderators). */
  extraReceivers: string[];
  channels: Record<ChannelKey, ChannelHandle>;
  /** Entry ids already asked to be deleted (shared with the app's cleanup). */
  deleted: Set<string>;
  onState: (state: OwnerRelayState) => void;
}

interface Replace {
  entryId: string;
  payload: SharedPayload;
}

function intervalFor(value: Replace): number {
  return (value.payload.voters?.length ?? 0) > LARGE_VOTER_COUNT ? WRITE_INTERVAL_LARGE_MS : WRITE_INTERVAL_MS;
}

/**
 * Mounted only in the poll owner's client: the only client BBB lets read live counts and answers.
 * Keeps the owner's data channel entries in line with the chosen audience.
 */
export function OwnerRelay({
  pluginApi, userId, poll, desired, extraReceivers, channels, deleted, onState,
}: OwnerRelayProps): null {
  const liveFull = pluginApi.useCustomSubscription?.<{ poll: LivePollRow[] }>(LIVE_POLL_SUBSCRIPTION);
  const liveBasic = pluginApi.useCustomSubscription?.<{ poll: LivePollRow[] }>(LIVE_POLL_SUBSCRIPTION_BASIC);
  const live = preferWorking(liveFull, liveBasic);
  const liveErrorText = `${errorMessage(liveFull?.error)}|${errorMessage(liveBasic?.error)}`;
  useEffect(() => {
    if (liveFull?.error) pluginLogger.warn(`bbb-poll-results-plugin: live poll query (full) failed: ${errorMessage(liveFull.error)}`);
    if (liveBasic?.error) pluginLogger.error(`bbb-poll-results-plugin: live poll query (basic) failed: ${errorMessage(liveBasic.error)}`);
  }, [liveErrorText]);
  const row = live?.data?.poll?.[0];
  const liveRow = row && row.pollId === poll.pollId && row.ownerId === userId ? row : null;
  const unavailable = !live || !!live.error;

  const modsPayload = useMemo(() => (liveRow ? buildModsPayload(liveRow) : null), [liveRow]);
  const allPayload = useMemo(() => (liveRow ? buildAllPayload(liveRow) : null), [liveRow]);

  const own = {
    mods: ownEntries(channels.mods.entries, 'mods', userId, poll.pollId),
    all: ownEntries(channels.all.entries, 'all', userId, poll.pollId),
  };
  const audience = desired ?? audienceFrom({ mods: !!own.mods.current, all: !!own.all.current });
  const want = channelsFor(audience);

  // Extra receivers of the moderators entry. BBB cannot change an entry's receivers, so when they
  // change a new entry is pushed; the old one becomes stale and the app's cleanup deletes it.
  const extra = audience === 'selected' ? extraReceivers : [];
  const extraKey = extra.join('|');
  const wantRk = useMemo(() => receiversKey(extra), [extraKey]);
  const modsWithRk = useMemo(() => {
    if (!modsPayload || !wantRk) return modsPayload;
    // Picked people may be voters themselves: no quiz answer key while the poll is still running.
    const options = modsPayload.status === 'live'
      ? modsPayload.options.map(({ correct: _correct, ...option }) => option)
      : modsPayload.options;
    return { ...modsPayload, options, rk: wantRk };
  }, [modsPayload, wantRk]);
  const payloads: Record<ChannelKey, SharedPayload | null> = { mods: modsWithRk, all: allPayload };
  const storedRk = own.mods.current ? (parsePayload(own.mods.current.payloadJson, 'mods')?.rk ?? '') : '';
  const usable: Record<ChannelKey, ChannelEntry | null> = {
    mods: own.mods.current && storedRk === wantRk ? own.mods.current : null,
    all: own.all.current,
  };

  const ready = !channels.mods.loading && !channels.all.loading;
  const pending = ready && CHANNELS.some((ch) => want[ch] && !usable[ch]);

  const channelsRef = useRef(channels);
  channelsRef.current = channels;
  const pendingRef = useRef<Record<ChannelKey, { pollId: string; rk: string; at: number } | null>>({ mods: null, all: null });
  const lastRef = useRef<Record<ChannelKey, { entryId: string; key: string } | null>>({ mods: null, all: null });
  const throttles = useRef<Record<ChannelKey, Throttle<Replace>> | null>(null);
  if (!throttles.current) {
    throttles.current = {
      mods: createThrottle<Replace>((v) => channelsRef.current.mods.replace(v.entryId, v.payload), intervalFor),
      all: createThrottle<Replace>((v) => channelsRef.current.all.replace(v.entryId, v.payload), intervalFor),
    };
  }

  useEffect(() => () => {
    throttles.current?.mods.cancel();
    throttles.current?.all.cancel();
  }, []);

  // Reconcile after every render; every branch is guarded, so nothing is written twice.
  useEffect(() => {
    if (!ready || unavailable) return;
    const timers = throttles.current!;
    for (const ch of CHANNELS) {
      const payload = payloads[ch];
      const current = usable[ch];
      const handle = channelsRef.current[ch];
      const rk = ch === 'mods' ? wantRk : '';

      if (!want[ch]) {
        pendingRef.current[ch] = null;
        timers[ch].cancel();
        const existing = own[ch].current;
        if (existing && !deleted.has(existing.entryId)) {
          deleted.add(existing.entryId);
          handle.remove([existing.entryId]);
        }
        continue;
      }
      if (!payload) continue;

      if (current) {
        pendingRef.current[ch] = null;
        const key = payloadKey(payload);
        if (lastRef.current[ch]?.entryId !== current.entryId) {
          const stored = parsePayload(current.payloadJson, ch);
          lastRef.current[ch] = { entryId: current.entryId, key: stored ? payloadKey(stored) : '' };
        }
        if (lastRef.current[ch]!.key !== key) {
          lastRef.current[ch]!.key = key;
          timers[ch].push({ entryId: current.entryId, payload });
        }
        continue;
      }

      // The entry with the old receivers must not be updated any more: the new one has to be newest.
      if (own[ch].current) timers[ch].cancel();
      const waiting = pendingRef.current[ch];
      if (waiting && waiting.pollId === poll.pollId && waiting.rk === rk
        && Date.now() - waiting.at < PENDING_PUSH_TIMEOUT_MS) continue;
      if (!handle.push) continue;
      pendingRef.current[ch] = { pollId: poll.pollId, rk, at: Date.now() };
      try {
        if (ch === 'mods') {
          // The owner is listed too, so an owner who is a presenter but not a moderator still sees
          // (and can update or delete) the entry. Picked people are added by userId; BBB's
          // server-side view only returns the entry to these receivers.
          handle.push(payload, {
            receivers: [
              { role: DataChannelPushEntryFunctionUserRole.MODERATOR },
              { userId },
              ...extra.map((id) => ({ userId: id })),
            ],
          });
        } else {
          handle.push(payload);
        }
        // Entry with the old receivers: delete right after the new push, so a person who was
        // removed from the list stops receiving at once. Sent after the push, so moderators are
        // not left without an entry in between.
        const old = own[ch].current;
        if (old && old !== current && !deleted.has(old.entryId)) {
          deleted.add(old.entryId);
          handle.remove([old.entryId]);
        }
      } catch (error) {
        pendingRef.current[ch] = null;
        pluginLogger.error(`bbb-poll-results-plugin: push failed (${ch}, poll ${poll.pollId})`);
      }
    }
  });

  const stateRef = useRef<OwnerRelayState>({ payload: modsPayload, audience, pending, unavailable });
  stateRef.current = { payload: modsPayload, audience, pending, unavailable };

  // A pending push that never shows up is retried after the timeout: reporting the (current) state
  // again re-renders the app, which runs the reconcile effect above once more.
  useEffect(() => {
    if (!pending) return undefined;
    const id = window.setInterval(() => onState({ ...stateRef.current }), PENDING_PUSH_TIMEOUT_MS + 50);
    return () => window.clearInterval(id);
  }, [pending]);

  const stateKey = `${modsPayload ? payloadKey(modsPayload) : ''}|${audience}|${pending}|${unavailable}`;
  useEffect(() => {
    onState({ ...stateRef.current });
  }, [stateKey]);

  return null;
}
