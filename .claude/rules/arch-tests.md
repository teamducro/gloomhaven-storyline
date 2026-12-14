---
paths:
  - "resources/js/**"
  - "cypress/arch.test.js"
  - "resources/sass/_fonts.scss"
---

# Architecture tests

When a change or plan is fully implemented (once, before reporting it done; not after each file edit), run `npm run test:arch`. It takes under a second and needs no build.

A failure means the change breaks a project rule; fix the code, not the test:
- Persisted format (`storage` snapshot): a removed or renamed stored field loses existing campaigns. Keep reading the old format or migrate it, then update the snapshot. A new field only needs adding to the snapshot.
- Layering: logic that `services`, `models`, `repositories` or `validators` need lives there, and components import it, never the reverse. No new import cycles: the models, repositories and validators that import each other today are snapshotted (`cycles`), and an import that closes a new cycle fails. Move the shared logic down a layer or pass the dependency in; when an import leaves the cycle, remove it from the snapshot.
- Boundaries: game JSON is read through `services/GameData.js`, `axios` stays in `services/`, storage goes through `store`, and only outside `components/` and `pages/`: a device setting gets an entry in `services/DeviceSettings.js`, which names its storage key; the local layers (`models`, `repositories`, `validators`) and the API layers (`apiModels`, `apiRepositories`) don't import each other and stay out of the DOM, and they neither toast (`$bus`) nor translate (`$t`): they return the result or a translation key (`$tPrefix`) and the component or service does it (`StoryRepository` and `AchievementRepository` still do; don't add to them).
- Code: `===`/`!==` (a comparison with `null` may be loose), no `debugger` or `console.log`, no `$parent`/`$forceUpdate`, no unused component or module, no empty `catch` block (handle the error, or say in a comment why it is safe to ignore).
- Bus: subscribe with `this.$listen(event, callback)`; every event needs both an emitter and a listener.
- Tooltips: create them with `this.$tippy(targets, props)` (same arguments and return value as `tippy`), never by importing `tippy.js` in a component: it destroys them when the component unmounts, and one that is showing would otherwise stay on screen.
- Game data: fix the reference in `resources/js/games/{game}.json`. A class has no two ability cards with the same name: the name's code is the key a character's cards and enhancements are stored under (the ability `id` is not read).
- Translations: text in a template and in a `label`, `placeholder`, `title` or `aria-label` goes through `$t` (the marketing pages `Home`, `pages/sections/`, `Campaigns` and `Info` are English only; `alt` and toasts are not checked). A `$t` key missing from `lang/en`, or a locale whose keys, `{TOKEN}`s or `|` count differ from English. Add the key in English to every locale (see the translations rule).
- Icons: add the icon to the font subset (see the icons rule).
- Components: file names are unique, because they register globally by name; use them without importing. Options API with object props, every `$emit` declared in `emits`. Translate with `this.$t` in sync code and `window.app.$t` after an `await` or in a `then`/`catch`/`finally`/timer callback: vue-i18n removes `this.$t` when the component unmounts. Every `v-for` has a `:key` (an id or the object's key; the index only when the list never reorders or items can repeat; a `<template v-for v-slot>` needs none). Every `setInterval` and `document`/`window` listener has its own cleanup, normally in `unmounted()`, a `target="_blank"` link has `rel="noopener"` (or `noreferrer`), no `v-html` (use `{{ }}` or a component; if it must be HTML, escape what is interpolated and add the file to the test's `allowed` list with the reason).
- UI: outside `components/elements/`, form fields are element components (`<text-field>`, `<number-field>`, `<select-field>` (native), `<material-select>`, `<checkbox>`, `<radio>`, `<autocomplete>`, `<notes>`; a missing kind becomes a new element) and every `<button>` has the `mdc-button` or `mdc-icon-button` class (add `mdc-button--white` for a button that reads as content, like a name).
