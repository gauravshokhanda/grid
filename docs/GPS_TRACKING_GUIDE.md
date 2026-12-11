# GPS tracking guide

## Collection scope

Tracking is authorized only while the signed-in, active field-based Member has a working session. Native collection starts after the Member taps **Start my day** and grants foreground and background location permission. It stops on **End my day** and logout. A background task never starts from sign-in alone.

The app requests precise location and background access. Android receives an ongoing “Grid · on duty” foreground-service notification. iOS uses the location background mode and displays the operating-system location indicator. Permission denial is shown as an error; the app does not report tracking as active when the start operation fails.

## Interval and synchronization

The prototype requires no route gaps over 15 minutes during a half-day test but does not specify a collection cadence. The local development default is 60 seconds, configurable with `EXPO_PUBLIC_GPS_INTERVAL_MS`. It must be revisited against the client battery/privacy policy before release.

Each location event stores a client event ID, session ID, increasing sequence number, device timestamp, coordinates, accuracy, altitude, speed and heading when available. SQLite retains unsynchronized rows. Authenticated batches contain at most 250 events; the client marks each event synchronized only after the API acknowledges its ID. Network errors and expired authentication leave remaining rows pending.

## API distance semantics

Route points are ordered by captured timestamp and sequence number. Daily recorded-path distance is the sum of Haversine distances between recorded samples. It is not road mileage. Timestamp gaps over 15 minutes are exposed as gaps; no line or distance is synthesized for missing points.

The current implementation does not discard GPS jumps using an invented speed/accuracy threshold. Stop clustering and travel-time calculations remain pending because no stationary-radius rule or approved treatment for GPS drift/jumps is specified.

## Privacy and retention

Route reads require the owning Member, their direct Manager, or Admin. The web live monitor is Admin-only. GPS history retention, Member notice wording, lawful basis and deletion schedule are open client policy items. Local SQLite is app-private; no third-party location provider is contacted by the current code.

## Current limitations

TypeScript checks do not prove background collection. Expo Go is not accepted as evidence for background tracking. Physical Android/iOS development builds must pass `docs/MOBILE_DEVICE_TESTING.md`. Map tiles are not configured; the current Admin page shows saved coordinates and recorded points only.
