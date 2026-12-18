---
paths:
  - "resources/js/components/**"
  - "resources/js/pages/**"
---

# Components and pages

- Options API. Components in `components/` register globally by filename (`CheckboxWithLabel.vue` → `<checkbox-with-label>`); don't import them into other components.
- Bus: `this.$bus.$emit(event, payload)` to send, `this.$listen(event, callback)` to receive. `$listen` unsubscribes on unmount, so no `$off`.
- Tooltips: `this.$tippy(targets, props)` instead of importing `tippy.js`; it destroys them on unmount.
- User-facing text goes through `$t`, with the key in `resources/js/lang` (see the translations rule). After an `await`, or in a `then`/`catch`/`finally`/timer callback, translate with `window.app.$t`: vue-i18n removes `this.$t` when the component unmounts.
- Logic that `app.js` or a service also needs (settings, storage keys, calculations) lives in `services/`, and the component imports it. A setting stored on the device is read and written through `services/DeviceSettings.js`, never `store` directly. Nothing outside `components/` and `pages/` imports a component.
- Check a sibling component for structure before writing a new one; reuse `components/elements/` first. Form fields and buttons are checked by `npm run test:arch`.
