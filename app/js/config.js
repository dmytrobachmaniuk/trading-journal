// Firebase web config of the journalfx-bchmnk project (public by design; access is guarded by firestore.rules).
// On localhost the app always talks to the emulators of the demo project instead.
export const firebaseConfig = {
  apiKey: "AIzaSyD13Ha_Zv3harFeR4kLUDZgOfNTLPjL3pE",
  // sign-in goes through the app's own domain (its /__/auth/handler), the only one Space is served from
  authDomain: "space-journal.web.app",
  projectId: "journalfx-bchmnk",
  appId: "1:145625760036:web:86dca831b8c281054e33b1",
};

// space-news Worker (spec 009): Forex Factory news collected every 6 hours
export const newsApi = "https://space-news.space-journal.workers.dev";
