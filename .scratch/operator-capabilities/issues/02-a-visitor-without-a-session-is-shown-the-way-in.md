# 02 — A visitor without a session is shown the way in

**What to build:** Someone who opens the deployment without a session — never claimed, or signed out — meets a screen that can only say "ask someone for a link". A deployment whose operator runs a way to get one (a sign-up page, a contact form, a friend's phone number) wants that screen to say where. Add an optional setting, read like `ORIGIN` in `src/lib/server/env.ts`: a URL and its words, shown as one plain link on that screen. Unset, the screen is as it is today.

The link must leave the app's origin or open in a way the service worker does not answer from the shell (`src/service-worker.ts` serves every same-origin navigation from the precache).

**Blocked by:** None — can start immediately.

**Status:** ready-for-agent

- [ ] Unset: the no-session screen is unchanged.
- [ ] Set: one link with the configured words, in both locales' surrounding copy, reaching the configured URL from an installed app as well as a fresh browser.
- [ ] An invalid URL fails at boot with a sentence saying which setting, like a bad `ORIGIN` does.
- [ ] Documented in `.env.example` and the README's configuration section; `CHANGELOG.md` has its line.
