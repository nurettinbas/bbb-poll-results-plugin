# Changelog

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
