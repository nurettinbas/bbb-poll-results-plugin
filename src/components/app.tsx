import * as React from 'react';
import * as ReactDOM from 'react-dom/client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActionsBarButton,
  ActionsBarPosition,
  BbbPluginSdk,
  DataChannelTypes,
  GenericContentSidekickArea,
  IntlLocaleUiDataNames,
  PluginApi,
  pluginLogger,
} from 'bigbluebutton-html-plugin-sdk';

import type {
  Audience, ChannelEntry, ChannelKey, PollRow, SharedPayload,
} from '../lib/types';
import { CURRENT_POLL_SUBSCRIPTION, CURRENT_POLL_SUBSCRIPTION_BASIC } from '../lib/query';
import { errorMessage, preferWorking } from '../lib/subscription';
import { ownEntries, pickShared } from '../lib/validate';
import { cleanId } from '../lib/text';
import { MAX_ID, MAX_SELECTED } from '../lib/limits';
import {
  candidatesOf, loadChoice, receiversOf, saveChoice,
} from '../lib/selection';
import { directionOf, pickMessages, translator } from '../i18n';
import { ChannelHandle, OwnerRelay, OwnerRelayState } from './owner-relay';
import { PanelContent } from './panel';
import { ErrorBoundary } from './error-boundary';

const CHANNEL_NAME = 'poll-results';
const CHANNELS: ChannelKey[] = ['mods', 'all'];
const PANEL_ID = 'bbb-poll-results-panel';

export interface AppProps {
  pluginUuid: string;
}

/** Current poll from v_poll; ids are checked before they are used anywhere. */
function readPoll(row: PollRow | undefined): PollRow | null {
  if (!row) return null;
  const pollId = cleanId(row.pollId, MAX_ID);
  const ownerId = cleanId(row.ownerId, MAX_ID);
  if (!pollId || !ownerId) return null;
  return {
    pollId,
    ownerId,
    published: row.published === true,
    ended: row.ended === true,
    secret: row.secret === true,
    questionText: row.questionText,
    type: row.type,
    quiz: row.quiz === true,
  };
}

function App({ pluginUuid: uuid }: AppProps): React.ReactElement | null {
  BbbPluginSdk.initialize(uuid);
  const pluginApi: PluginApi = BbbPluginSdk.getPluginApi(uuid);

  const localeData = pluginApi.useUiData?.(IntlLocaleUiDataNames.CURRENT_LOCALE, { locale: 'en', fallbackLocale: 'en' });
  const locale = localeData?.locale;
  const fallbackLocale = localeData?.fallbackLocale;
  const t = useMemo(() => translator(pickMessages(locale, fallbackLocale)), [locale, fallbackLocale]);
  const dir = directionOf(locale);

  const currentUser = pluginApi.useCurrentUser?.()?.data;
  const userId = cleanId(currentUser?.userId, MAX_ID);
  const isModerator = String(currentUser?.role || '').toUpperCase() === 'MODERATOR';

  const pollFull = pluginApi.useCustomSubscription?.<{ poll: PollRow[] }>(CURRENT_POLL_SUBSCRIPTION);
  const pollBasic = pluginApi.useCustomSubscription?.<{ poll: PollRow[] }>(CURRENT_POLL_SUBSCRIPTION_BASIC);
  const pollResponse = preferWorking(pollFull, pollBasic);
  const pollErrorText = `${errorMessage(pollFull?.error)}|${errorMessage(pollBasic?.error)}`;
  useEffect(() => {
    if (pollFull?.error) pluginLogger.warn(`bbb-poll-results-plugin: current poll query (full) failed: ${errorMessage(pollFull.error)}`);
    if (pollBasic?.error) pluginLogger.error(`bbb-poll-results-plugin: current poll query (basic) failed: ${errorMessage(pollBasic.error)}`);
  }, [pollErrorText]);
  const pollReady = !!pollResponse && !pollResponse.loading && !pollResponse.error && !!pollResponse.data;
  const poll = readPoll(pollResponse?.data?.poll?.[0]);
  const isOwner = !!poll && !!userId && poll.ownerId === userId;

  const usersResponse = pluginApi.useUsersBasicInfo?.();
  const ownerLeft = !!poll && !!usersResponse && !usersResponse.loading && !!usersResponse.data
    && !usersResponse.data.user.some((user) => user.userId === poll.ownerId);

  // Sub-channels are fixed: the SDK binds a data channel hook to its arguments on first render.
  const modsChannel = pluginApi.useDataChannel?.<SharedPayload>(CHANNEL_NAME, DataChannelTypes.ALL_ITEMS, 'mods');
  const allChannel = pluginApi.useDataChannel?.<SharedPayload>(CHANNEL_NAME, DataChannelTypes.ALL_ITEMS, 'all');
  const handle = (channel: typeof modsChannel): ChannelHandle => ({
    entries: channel?.data?.data as ChannelEntry[] | undefined,
    loading: !channel || channel.data.loading || !!channel.data.error,
    push: channel?.pushEntry,
    replace: (entryId, payload) => channel?.replaceEntry(entryId, payload),
    remove: (entryIds) => channel?.deleteEntry(entryIds),
  });
  const channels: Record<ChannelKey, ChannelHandle> = { mods: handle(modsChannel), all: handle(allChannel) };
  const deletedRef = useRef(new Set<string>());

  // What this user may see. BBB's database decides which rows reach this client.
  const context = poll ? { ownerId: poll.ownerId, pollId: poll.pollId, secret: poll.secret } : null;
  // No role check: BBB returns "mods" rows only to moderators and to people the owner picked.
  const modsShared = context ? pickShared(channels.mods.entries, 'mods', context) : null;
  const allShared = context ? pickShared(channels.all.entries, 'all', context) : null;
  const shared = isOwner ? null : (modsShared ?? allShared);

  // Owner state.
  const [desired, setDesired] = useState<{ pollId: string; audience: Audience; selected: string[] } | null>(null);
  const [ownerState, setOwnerState] = useState<OwnerRelayState | null>(null);
  const onOwnerState = useCallback((state: OwnerRelayState) => setOwnerState({ ...state }), []);
  const pollIdRef = useRef<string | null>(null);
  pollIdRef.current = poll?.pollId ?? null;
  const ownerAudience = ownerState?.audience ?? 'owner';
  const choose = useCallback((change: { audience?: Audience; selected?: string[] }) => {
    const pollId = pollIdRef.current;
    if (!pollId) return;
    setDesired((prev) => {
      const base = prev && prev.pollId === pollId ? prev : { pollId, audience: ownerAudience, selected: [] };
      const next = {
        pollId,
        audience: change.audience ?? base.audience,
        selected: (change.selected ?? base.selected).slice(0, MAX_SELECTED),
      };
      saveChoice(pollId, { audience: next.audience, selected: next.selected });
      return next;
    });
  }, [ownerAudience]);
  const onAudience = useCallback((audience: Audience) => choose({ audience }), [choose]);
  const onSelected = useCallback((selected: string[]) => choose({ audience: 'selected', selected }), [choose]);
  useEffect(() => {
    if (!isOwner) setOwnerState(null);
  }, [isOwner]);
  // After a page reload, the owner's choice for the current poll comes back from this tab's storage.
  useEffect(() => {
    if (!isOwner || !poll) return;
    if (desired && desired.pollId === poll.pollId) return;
    const stored = loadChoice(poll.pollId);
    if (stored) setDesired({ pollId: poll.pollId, ...stored });
  }, [isOwner, poll?.pollId]);

  const candidates = useMemo(
    () => (isOwner && poll ? candidatesOf(usersResponse?.data?.user, poll.ownerId) : []),
    [isOwner, poll?.ownerId, usersResponse?.data?.user],
  );
  const ownDesired = desired && poll && desired.pollId === poll.pollId ? desired : null;
  const selectedKeys = ownDesired?.selected ?? [];
  const extraReceivers = useMemo(
    () => (ownDesired?.audience === 'selected' ? receiversOf(candidates, selectedKeys) : []),
    [ownDesired?.audience, candidates, selectedKeys.join('|')],
  );

  // Remove own entries that no longer belong to the current poll (older polls, duplicates, or
  // someone else started a new poll). Only when the poll state is known, so nothing live is lost.
  useEffect(() => {
    if (!userId || !pollReady) return;
    const currentPollId = isOwner && poll ? poll.pollId : null;
    for (const ch of CHANNELS) {
      const channel = channels[ch];
      if (channel.loading) continue;
      const stale = ownEntries(channel.entries, ch, userId, currentPollId).stale
        .filter((id) => !deletedRef.current.has(id));
      if (stale.length === 0) continue;
      stale.forEach((id) => deletedRef.current.add(id));
      channel.remove(stale);
    }
  });

  // Panel visibility, "revoked" notice and the unread badge.
  const [panelVisible, setPanelVisible] = useState(false);
  const onVisible = useCallback((visible: boolean) => setPanelVisible(visible), []);
  const lastSharedPollRef = useRef<string | null>(null);
  if (shared) lastSharedPollRef.current = shared.pollId;
  const revoked = !shared && !!poll && lastSharedPollRef.current === poll.pollId;
  const showPanel = isOwner || isModerator || !!modsShared || !!allShared || panelVisible;

  const seenPollRef = useRef<string | null>(null);
  if (panelVisible && shared) seenPollRef.current = shared.pollId;
  const unseen = !!shared && !panelVisible && seenPollRef.current !== shared.pollId;

  const [openNonce, setOpenNonce] = useState(0);
  const lastOpenRef = useRef(0);
  const itemIdRef = useRef<string | null>(null);
  const rootRef = useRef<ReactDOM.Root | null>(null);

  const content = (
    <ErrorBoundary>
      <PanelContent
        t={t}
        dir={dir}
        owner={isOwner && poll ? {
          payload: ownerState?.payload ?? null,
          audience: ownerState?.audience ?? 'owner',
          pending: ownerState?.pending ?? false,
          unavailable: ownerState?.unavailable ?? !pluginApi.useDataChannel,
          onChange: onAudience,
          candidates,
          selected: selectedKeys,
          onSelect: onSelected,
        } : null}
        shared={shared}
        isModerator={isModerator}
        hasPoll={!!poll}
        queryFailed={!!pollResponse && !pollResponse.loading && !!pollResponse.error}
        revoked={revoked}
        ownerLeft={ownerLeft}
        onVisible={onVisible}
      />
    </ErrorBoundary>
  );

  // BBB calls contentFunction whenever the panel is opened, which can be long after the item was
  // registered, so it must render the latest content, not the content captured at registration.
  const contentRef = useRef(content);
  contentRef.current = content;

  // Panel button in the BBB sidebar. It never opens by itself; only the owner's own
  // "Share results" button asks for it to open.
  useEffect(() => {
    if (!showPanel) {
      rootRef.current = null;
      itemIdRef.current = null;
      pluginApi.setGenericContentItems([]);
      return;
    }
    const open = openNonce > lastOpenRef.current;
    lastOpenRef.current = openNonce;
    const ids = pluginApi.setGenericContentItems([
      new GenericContentSidekickArea({
        id: PANEL_ID,
        name: t('panelName'),
        section: t('section'),
        buttonIcon: 'polling',
        open,
        dataTest: 'bbbPollResultsPanelButton',
        contentFunction: (element: HTMLElement) => {
          const root = ReactDOM.createRoot(element);
          rootRef.current = root;
          root.render(contentRef.current);
          return root;
        },
      }),
    ]);
    itemIdRef.current = ids?.[0] ?? null;
  }, [showPanel, t, openNonce]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    try {
      root.render(content);
    } catch {
      // The panel was closed and BBB unmounted the root; the next open creates a new one.
      if (rootRef.current === root) rootRef.current = null;
    }
  });

  useEffect(() => {
    const id = itemIdRef.current;
    const options = pluginApi.uiCommands?.sidekickArea?.options;
    if (!id || !options) return;
    if (unseen) options.setMenuBadge(id, '1');
    else options.removeMenuBadge(id);
  }, [unseen, showPanel, t]);

  // Owner shortcut next to BBB's own actions, only while their poll is running.
  const showShortcut = isOwner && !!poll && !poll.ended;
  useEffect(() => {
    if (!showShortcut) {
      pluginApi.setActionsBarItems([]);
      return;
    }
    pluginApi.setActionsBarItems([
      new ActionsBarButton({
        icon: 'polling',
        label: t('shareButton'),
        tooltip: t('shareButtonTooltip'),
        position: ActionsBarPosition.LEFT,
        dataTest: 'bbbPollResultsShareButton',
        onClick: () => setOpenNonce((n) => n + 1),
      }),
    ]);
  }, [showShortcut, t]);

  if (!isOwner || !poll || !userId) return null;
  return (
    <ErrorBoundary>
      <OwnerRelay
        pluginApi={pluginApi}
        userId={userId}
        poll={poll}
        desired={ownDesired ? ownDesired.audience : null}
        extraReceivers={extraReceivers}
        channels={channels}
        deleted={deletedRef.current}
        onState={onOwnerState}
      />
    </ErrorBoundary>
  );
}

export default App;
