# Space

Live: https://space-journal.web.app (also https://journalfx-bchmnk.web.app).

Fast personal trading journal: Firebase free plan (Hosting, Google sign-in, Firestore with
offline cache), plain HTML/CSS/JS, no build step. Specs live in `specs/` (Spec Kit).

## Run locally

```bash
npm install
npm test          # unit tests (numbering, stats, Notion import)
npm run emu       # Firebase emulators: app on http://localhost:5000
npm run seed      # second terminal: test user + 77 trades from the Notion snapshot
```

On localhost "Sign in with Google" signs in as the seeded emulator user `trader@test.local`.
Locally the data cache lives in memory (reseeding wipes the emulator); open
`http://localhost:5000/?persist=1&sw=1` to test offline behaviour.

## Deploy (once)

1. Create a Firebase project in the console (Spark plan), enable Authentication → Google,
   create a Firestore database.
2. Add a Web app, copy its config into `app/js/config.js`.
3. `npx firebase login`, then `npx firebase use --add <project-id>`.
4. `npx firebase deploy --only hosting,firestore:rules` — publishes to both sites, `space-journal` and `journalfx-bchmnk`.
