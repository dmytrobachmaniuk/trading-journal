# Spec 013: alerts before red news

## Goal

A trader hears about high-impact (red) news 10 minutes ahead, for the currencies of the pairs starred
in Settings → Pairs: a push notification on a phone, a popup in the open app on a computer.

## Behaviour

- Settings → General → News has "Alert 10 min before red news", Off by default and set per device.
- Phone (touch is the primary input): turning it on asks for notification permission and subscribes the
  device. A test notification confirms it works. The alert arrives with the app closed. On iPhone the
  app must first be added to the home screen; the setting says so when push is not available.
- Computer: no permission needed. While Space is open, a popup stays until dismissed and the tab title
  changes, so a tab in the background is noticeable.
- Events at the same moment are one alert, listing each event. Changing the stars updates what the
  device is alerted about.
- An event is alerted once: a reload does not repeat a popup.

## How it works

- Worker cron, every minute: events whose time is 9–10 minutes after the run's scheduled minute are due.
  The window needs no "already sent" record, so KV takes no writes.
- Web Push without a payload, signed with VAPID. The service worker asks the Worker what is due
  (`POST /push/due`) and shows it; if that fails it still shows a general notice, as browsers require.
- `POST /push/subscribe` and `/push/unsubscribe` accept only Space's origins and known push services.
  KV holds `sub:<hash of endpoint>` with the endpoint and currencies in its metadata, at most 40 devices
  (the free plan's limit on outgoing requests per run). A device the push service reports gone is removed.

## Limits

- Alerts depend on the calendar being collected for the week (spec 009).
- On a computer the popup needs Space to be open.
- Delivery time on a phone is up to the phone's push service and power saving.
