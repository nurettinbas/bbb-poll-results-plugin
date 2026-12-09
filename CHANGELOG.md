# Changelog

## 1.1.0

- New audience **Selected people**: moderators plus participants the poll owner ticks in a searchable list. BigBlueButton delivers the results only to them (receivers by `userId`).
- Picks survive a rejoin (matched by the external user id) and a page reload of the owner (kept in the tab's `sessionStorage`).
- When the picked people change, the old entry is deleted at once, so an unticked person stops receiving results.
- With picked participants, the quiz answer key is not sent while the poll is running.
- The audience control is now a 2×2 grid so four options fit the sidebar.

## 1.0.1

- Fix: the Poll Results panel kept showing the content from when its button was first added (for example "no poll yet"), so a poll started while the panel was closed did not appear and the sharing options were missing. The panel now always renders the current state when it is opened.

## 1.0.0

First public release.

- Poll Results panel in the BigBlueButton sidebar
- Poll owner chooses who sees live results: Only me, Moderators, or Everyone (with confirmation)
- Moderators see names and answers, except in anonymous polls
- Participants see counts only
- Receivers accept only entries written by the poll owner
- Strict payload validation, throttled writes, SRI hash in the built manifest
- Fallback queries for BigBlueButton 3.0.x builds without the `quiz`, `correctOption` and `optionId` fields
- Turkish and English user interface, right-to-left support
