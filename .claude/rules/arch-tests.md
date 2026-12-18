---
paths:
  - "resources/js/**"
  - "cypress/arch.test.js"
  - "resources/sass/_fonts.scss"
---

# Architecture tests

Run `npm run test:arch` once a change is fully implemented (under a second, no build). A failing test names the file and line and says how to fix it: fix the code, not the test.

Layering is cheaper to get right before writing than after a failure:
- Logic that `services`, `models`, `repositories` or `validators` need lives there, and components import it.
- The local layers (`models`, `repositories`, `validators`) and the API layers (`apiModels`, `apiRepositories`) stay apart and out of the DOM. They return a result or a translation key (`$tPrefix`); the component or service toasts and translates.
