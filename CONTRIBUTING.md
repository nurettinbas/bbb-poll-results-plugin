# Contributing

Thank you for helping. Bug reports, translations and fixes are welcome.

## Before you open a pull request

```bash
npm ci
npm test
npm run typecheck
npm run build
```

All four must pass. CI runs the same steps.

## Ground rules

- **Privacy first.** Never add names, user IDs or the quiz answer key to the "everyone" payload (`buildAllPayload`). Never add names for anonymous polls. Add a test for any change to `src/lib/snapshot.ts` or `src/lib/validate.ts`.
- **Plain text only.** Do not render payload content as HTML.
- **No new runtime dependencies** without discussing it in an issue first.
- **No network requests** outside BigBlueButton.
- **GraphQL changes** belong in `src/lib/query.ts`. Keep the basic fallback query working on older 3.0.x builds.
- **Logging:** never log names, answers or payloads.

## Translations

Add a dictionary to `src/i18n/locales.ts` with the same keys as `en`, then register it in `LOCALES`. The language code must match BigBlueButton's locale, for example `de`, `pt-br` or `ar`. The TypeScript type makes sure no key is missing.

## Reporting bugs

Please include:

- your BigBlueButton version,
- the `html5PluginSdkVersion` your server reports,
- the plugin version,
- the browser console lines that start with `bbb-poll-results-plugin:`.

For security problems, follow [SECURITY.md](SECURITY.md) instead of opening an issue.
