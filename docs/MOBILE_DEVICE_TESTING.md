# Mobile Field Activity device testing

## Build and install

1. Confirm the local API URL is reachable from the phone and set `EXPO_PUBLIC_API_URL` to that LAN URL; Android emulator uses the configured `10.0.2.2` default.
2. Use the repository's Expo SDK 52 development build (`npm.cmd run android --workspace mobile` on a configured Android workstation, or the iOS development build on macOS). Expo Go is not sufficient evidence for background location.
3. Install the development build on at least two budget Android phones and an iPhone when available. Record device model, OS version, app build and test date without storing personal location traces in the workbook.

## Working-day and location steps

1. Sign in with a synthetic local field-based Member. Confirm the app explains that location is collected only from Start my day to End my day.
2. Deny foreground location and verify start is blocked with a clear message. Reset permission, grant foreground location, deny background location, and verify start remains blocked.
3. Grant precise foreground and background permission; disable the vendor battery restriction using the device's documented settings. Start the working day outdoors and confirm the Android ongoing notification / iOS location indicator.
4. Move outdoors for at least 30 minutes. Lock the screen, switch apps, and carry the phone in a pocket. Confirm recorded points have device timestamps and gaps stay below 15 minutes, subject to device/platform behavior.
5. Disconnect internet for at least 10 minutes. Confirm the app reports queued points and no success acknowledgment. Restart the app while the session is active and confirm it recovers the session without creating another one.
6. Reconnect the network. Confirm batched sync marks only acknowledged event IDs, server row counts match the SQLite queue, duplicate batch replay creates no duplicate GPS records, and out-of-order captured timestamps sort correctly.
7. From the Member Field Activity screen, save office attendance, schedule a visit for an accessible lead, check in within the saved 200 m customer radius, record an outcome/next step and check out. Compare the resulting timestamps and rows to the authorized local API. For an outside-radius check-in, enter a reason and verify it is saved.
8. On a saved visit, grant camera and microphone permission only after tapping their explicit controls. Capture/upload a photo, record/upload a short voice note, then play the saved note; verify the attachment is listed and an unauthorized Member cannot download it.
9. End the working day and confirm background collection stops. Log out and confirm collection remains stopped. Try to restart collection while signed out; no new points should be queued.
10. Review battery use and OS background-task restrictions after the half-day run. Save sanitized result counts and observed gaps, not raw customer routes.

## Required execution evidence

Record Android and iOS cases separately. Until physical devices and development builds are available, keep those cases Pending or Blocked. A TypeScript check, Expo config parse, API GPS batch test or emulator-only run does not prove physical background tracking.
