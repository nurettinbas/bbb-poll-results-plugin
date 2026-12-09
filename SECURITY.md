# Security policy

## Reporting a vulnerability

Please **do not open a public issue** for security problems. Use GitHub's private reporting instead: go to the **Security** tab of this repository and choose **Report a vulnerability**.

Please include the BigBlueButton version, the plugin version, and the steps to reproduce. You will get a reply within 7 days.

## Supported versions

Only the latest release gets security fixes.

## Threat model

| Risk | Control |
|---|---|
| A participant reads results shared only with moderators | BigBlueButton filters data channel rows by receiver role in its database view `v_pluginDataChannelEntry_private`. The plugin's own role checks only hide parts of the interface. |
| Names, user IDs or the quiz answer key reach participants | The "everyone" payload is built from an allow-list of fields. Receivers also remove these fields from any "everyone" entry. |
| Names leak in an anonymous poll | The owner never adds names for an anonymous poll. Receivers remove names whenever `v_poll.secret` is true, even if a payload contains them. |
| Fake results from another moderator or presenter | Receivers accept only entries whose `createdBy` is the current poll's `ownerId`. |
| Someone else edits or deletes a share | The manifest sets `replaceOrDeletePermission: ["creator"]`. |
| Participants write to the channel | The manifest sets `pushPermission: ["moderator", "presenter"]`. |
| Script injection through poll text or typed answers | Plain-text rendering only, with control and bidi characters removed and lengths capped. The plugin never uses `dangerouslySetInnerHTML`. |
| Oversized or malformed payloads | Strict schema with at most 50 options and 2000 names. Invalid payloads are ignored. |
| Tampered bundle | `javascriptEntrypointIntegrity` (SHA-384) is written into `dist/manifest.json` at build time, and release files come with `SHA256SUMS`. |
| Personal data in logs or recordings | No payload, name or answer is logged. Event persistence is off. |
| Data leaving the server | The plugin makes no network requests outside BigBlueButton. |
| Supply chain | Runtime dependencies are only React and the official BigBlueButton plugin SDK. Versions are pinned in `package-lock.json`, and CI runs `npm audit`. |

## Deployment checklist

- Serve the files over HTTPS, preferably from the BigBlueButton server's own origin so the integrity check applies.
- Build `pluginManifests` from server configuration only. Never pass through a value sent by a browser.
- Verify downloaded release files against `SHA256SUMS`.

## End-to-end test checklist

Run this on a test server. Use four browsers: the owner, a moderator, a participant, and a participant who is promoted to moderator later.

1. Default state: nothing opens by itself. The moderator sees an empty panel. The participant sees no panel button.
2. **Moderators** is chosen:
   - The moderator sees live results and names. The participant sees nothing.
   - In the participant's browser developer tools, check the GraphQL WebSocket: no result data arrives.
3. **Everyone** is chosen:
   - A confirmation is required first.
   - Afterwards the participant sees counts only.
   - The participant's WebSocket traffic contains no names and no quiz answer key.
4. **Only me** is chosen again: the results disappear for everyone else.
5. The participant is promoted, then demoted: results appear, then disappear.
6. The owner reloads the page: the choice is kept.
7. The owner leaves the meeting: the others see "no longer updating".
8. The presenter changes during a poll: the owner keeps control.
9. Anonymous poll: moderators see no names.
10. Quiz: participants never see the correct answer.
11. Breakout room: the plugin behaves the same.
12. Forged writes:
    - A hand-written `pushEntry` from a participant is rejected.
    - A fake entry written by another moderator is not shown.
13. Mobile width (390 px): the panel and its controls are usable.
