# Translation completeness and mobile layout review

Checklist for
[#1040](https://github.com/softwaremagico/KendoTournamentManager/issues/1040):
finish the Weblate translations and make sure long strings do not break the
main screens on a mobile viewport.

## Supported languages

The frontend registers seven locales in `src/main.ts`:

`en`, `es`, `nl`, `de`, `it`, `ca`, `fr`

English is the reference catalogue. Transloco falls back to English when a key
is missing at runtime, so a missing translation is never shown as a raw key, but
it would still be an untranslated string for the user.

## Automated check

```bash
cd frontend
npm run check:i18n
```

`frontend/scripts/check-i18n.js` compares every application catalogue with the
English one and fails when:

- a locale misses a key that exists in English;
- a locale has an orphan key that no longer exists in English;
- a value is empty or only whitespace;
- a `{{placeholder}}` present in English is lost in the translation.

The check runs in CircleCI (`frontend-test`) and in the Sonar frontend workflow
before the unit tests.

Scope:

| Folder | Checked | Reason |
|--------|---------|--------|
| `assets/i18n/*.json` | yes | root catalogue, reference for the app |
| `assets/i18n/navigation` | yes | application scope |
| `assets/i18n/validation` | yes | application scope |
| `assets/i18n/wizardry-theme` | no | generated from `@biit-solutions/wizardry-theme` during the build |

The `wizardry-theme` folder is a justified exception: `npm run
prepare:translations` copies it from `node_modules` and it is git-ignored, so
the repository cannot fix or review those strings. Any gap there is an upstream
library issue.

`validation/fr.json` was missing and is now added; all seven locales have a
complete catalogue for the application scopes.

## Weblate

Weblate is the editing tool, but the repository catalogues are the release
contract: the automated check above must pass before a release. Pull requests
that introduce a new key must add it to `en.json` and to the other six locales
(or let the check fail and flag the pending translation explicitly). This keeps
"0 pending strings" enforceable in CI without depending on the Weblate UI.

## Mobile layout review

Method: static review of the main screens' templates and styles at a
`390 x 844` portrait viewport (and the same width in landscape), looking for
fixed widths, `white-space: nowrap` and horizontal overflow. Screens covered:

- [x] Login and password reset
- [x] Public tournament registration (QR flow)
- [x] Tournament list
- [x] Participant list
- [x] Club list
- [x] Registration reviews
- [x] Fight list / arbitration entry point
- [x] Authenticated user list
- [x] Navigation bar and user menu
- [x] Language selector popup
- [x] Team/member selector used by the untie and team dialogs

What protects the list screens:

- `.table-view` reduces padding, margin and border under `600px` in
  `src/styles.scss`.
- `biit-datatable` keeps its own horizontal scrollbar, so wide columns scroll
  inside the table instead of pushing the page.
- The navbar hides the logo under `1000px` and lets the menu shrink
  (`min-width: 0`).

Overflow fixes applied in this change:

- The language selector had a hard `min-width: 650px`; it now uses
  `min(650px, 100vw - 4rem)` and can never be wider than the viewport.
- The member selector used a fixed `500px` card and a `350px` minimum for user
  cards; both now fit the available width and ellipsize long names.

## Known exceptions

- The scoreboard/projector score views are intentionally wide (`min-width:
  600px`/`800px`) because they target a projector or a dedicated screen. They
  are out of scope here; the tablet scoring flow is covered by
  [#1034](https://github.com/softwaremagico/KendoTournamentManager/issues/1034).
- Editing dialogs that contain printed documents (accreditations, diplomas,
  images) keep their print-oriented fixed width. They open in a scrollable
  popup and are not part of the main mobile navigation.
