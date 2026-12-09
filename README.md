# BBB Poll Results Plugin

A [BigBlueButton](https://bigbluebutton.org/) 3.0 plugin that lets the person who started a poll share its **live results** with the other moderators, with people they pick, or with everyone, and take them back at any time.

In stock BigBlueButton, only the poll owner sees live results. **Publish** shows them to everyone at once and ends the poll. There is nothing in between. This plugin adds that middle step without changing BigBlueButton itself.

## Features

- A **Poll Results** panel in the sidebar, next to Chat and Shared Notes. It never opens by itself and shows no pop-ups.
- The poll owner chooses who sees the results: **Only me · Moderators · Selected people · Everyone**. Every new poll starts as **Only me**, and **Everyone** asks for confirmation.
- **Selected people** shares with moderators plus participants the owner ticks in a searchable list. Picks survive a rejoin when your `join` calls pass a `userID`.
- Moderators see live counts and, unless the poll is anonymous, who answered what. The list of names is searchable.
- Participants see counts and percentages only. They never see names, user IDs, or the quiz answer key.
- Results update live while the poll runs, and the last result stays visible after the poll ends.
- A badge on the panel button marks new results.
- Works in breakout rooms.
- Follows the language selected in BigBlueButton. Turkish and English are included, other languages fall back to English. Right-to-left languages are supported.
- Makes no network requests outside your BigBlueButton server.

## What each person sees

| Person | Panel button | Panel content |
|---|---|---|
| Poll owner | While they own the latest poll | Live results and the "Who can see the results?" control. While the poll runs, a **Share results** button in the actions bar opens the same panel. |
| Moderator | Always | Results once they are shared. Names and answers are shown unless the poll is anonymous. |
| Picked participant | While the owner shares with them | Same as moderators, except the quiz answer key while the poll is running |
| Participant | Only while results are shared with everyone | Counts and percentages only |

## Requirements

| Requirement | Notes |
|---|---|
| BigBlueButton 3.0 | With HTML5 plugins enabled. |
| Plugin SDK `0.0.105` on the server | Check with `curl -s https://<your-bbb-host>/bigbluebutton/api` and look for `<html5PluginSdkVersion>`. `manifest.json` requires `~0.0.105`. On `0.0.x` versions this range matches only that exact patch, so for another SDK version, update `requiredSdkVersion` and the `bigbluebutton-html-plugin-sdk` dependency, then rebuild and test. |
| Node.js 20 or later | Only needed to build from source. |

## Installation

### 1. Get the files

Download `bbb-poll-results-plugin-<version>.zip` from the [latest release](https://github.com/nurettinbas/bbb-poll-results-plugin/releases/latest). Check it against `SHA256SUMS` from the same release.

Or build it yourself:

```bash
git clone https://github.com/nurettinbas/bbb-poll-results-plugin.git
cd bbb-poll-results-plugin
npm ci
npm test
npm run build
```

`dist/` then contains `BbbPollResultsPlugin.js`, `manifest.json` and `SHA256SUMS`.

### 2. Put the files on your BigBlueButton server

Serving the files from the BigBlueButton server itself is recommended:

```bash
sudo mkdir -p /var/www/bigbluebutton-default/assets/plugins/bbb-poll-results-plugin
sudo cp dist/BbbPollResultsPlugin.js dist/manifest.json /var/www/bigbluebutton-default/assets/plugins/bbb-poll-results-plugin/
```

The manifest is then available at `https://<your-bbb-host>/plugins/bbb-poll-results-plugin/manifest.json`. Open that URL in a browser to check it.

> **Same origin and integrity.** The built `manifest.json` includes a SHA-384 integrity hash (`javascriptEntrypointIntegrity`), so browsers refuse a modified bundle. BigBlueButton loads plugin scripts without a `crossorigin` attribute, so this check only works when the files are served from the BigBlueButton server's own origin. If you host the files elsewhere (for example on a CDN), build with `PLUGIN_SRI=off npm run build`. Otherwise the plugin will not load.

Serve the files over HTTPS only.

### 3. Turn it on

**For all meetings:** add the manifest to `/etc/bigbluebutton/bbb-web.properties`, then restart BigBlueButton:

```properties
pluginManifests=[{"url":"https://<your-bbb-host>/plugins/bbb-poll-results-plugin/manifest.json"}]
```

```bash
sudo bbb-conf --restart
```

If you already load other plugins, add this one to the same JSON list.

**For selected meetings:** pass the same JSON on the `create` API call:

```
pluginManifests=[{"url":"https://<your-bbb-host>/plugins/bbb-poll-results-plugin/manifest.json"}]
```

The meeting's plugin list is read only when the meeting is created. Meetings that are already running pick up the plugin the next time they are created.

> **If your application calls `create` for users, build `pluginManifests` on your server from your own configuration.** Never forward a value that comes from a browser: a manifest URL runs its JavaScript in every participant's BigBlueButton client.

### 4. Try it

1. Join a meeting as a moderator and start a poll.
2. Open **Poll Results** in the sidebar and choose **Moderators**.
3. A second moderator opens **Poll Results** and sees the live results.
4. Choose **Selected people** and tick a participant. That participant now sees **Poll Results** with names; other participants see nothing.
5. Choose **Everyone**. A participant now sees the **Poll Results** button and the counts.

## Updating

1. Replace both files.
2. Increase `version` in `manifest.json` when you release a change. BigBlueButton appends it to the script URL, so browsers do not keep an old copy.

## How it works

BigBlueButton 3.0 lets only the poll owner read live counts and other users' answers. These are database permissions on `v_poll_response` and `v_poll_user`. So the plugin in the owner's browser reads the live results and writes a snapshot to a plugin data channel named `poll-results`:

| Sub-channel | Receivers | Contents |
|---|---|---|
| `mods` | Moderators, the owner, and for **Selected people** the picked users (by `userId`) | Counts, quiz answer key, and names with answers. Names are left out for anonymous polls. With picked users, the quiz answer key is left out while the poll runs. |
| `all` | Everyone | Counts only |

- **Receiver filtering is done by BigBlueButton's database** (`v_pluginDataChannelEntry_private`), not by the plugin's interface. A participant does not receive moderator-only data, even with a hand-written GraphQL query.
- **Receivers accept an entry only if it was written by the current poll's owner.** The owner is read from `v_poll`, which every member can read.
- **Every payload is validated** for version, types and size limits. Text is shown as plain text.
- **Writes are throttled** to one per second, or one per three seconds above 500 voters, and skipped when nothing changed.
- **The owner's choice is stored in the data channel itself**, so it survives a page reload. The list of picked people is kept in the owner's browser tab (`sessionStorage`); without it the plugin falls back to **Moderators**.
- **BigBlueButton cannot change an entry's receivers.** When the picked people change, or one of them rejoins with a new `userId`, the owner's browser writes a new entry and deletes the old one right away.

See [SECURITY.md](SECURITY.md) for the full threat model and a test checklist.

## Privacy

- Names and answers are shared only when the owner chooses **Moderators**, **Selected people** or **Everyone**, and only with moderators and the people the owner picked.
- For anonymous polls, names are never shared. The plugin enforces this itself, because BigBlueButton only hides names of anonymous polls in its own interface.
- Shared results live in BigBlueButton's meeting database for as long as the meeting runs, like chat messages. When the owner switches back to **Only me**, the entries are deleted. The plugin does not write to recordings or logs.

## Limitations

- Only the poll owner can change who sees the results, because only the owner's browser can read the live data.
- If the owner leaves the meeting, shared results stop updating. Moderators and participants see a notice.
- Results are shared through the poll owner's browser. If that browser loses its connection, updates pause until it reconnects.

## Troubleshooting

| Problem | What to check |
|---|---|
| No **Poll Results** button at all | Open the browser console and look for plugin errors. Check that the manifest URL opens in a browser, that `requiredSdkVersion` matches the server's `html5PluginSdkVersion`, and that the meeting was created after the plugin was enabled. |
| The panel says sharing is not available | Open the browser console and look for lines starting with `bbb-poll-results-plugin:`. They name the GraphQL field your BigBlueButton build does not support. Please open an issue with that line. |
| The plugin does not load when the files are on a CDN | Build with `PLUGIN_SRI=off`. See step 2. |

## Development

```bash
npm ci
npm start            # serves the plugin at http://localhost:4702 (manifest at /manifest.json)
npm test             # unit tests
npm run typecheck
npm run build        # production bundle in dist/
```

BigBlueButton's server fetches the manifest when a meeting is created, so a remote server cannot reach `localhost`. Expose the dev server through an HTTPS tunnel and use that URL in `pluginManifests`. Use a fresh meeting for each manifest change.

Contributions are welcome, especially translations (`src/i18n/locales.ts`). See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
