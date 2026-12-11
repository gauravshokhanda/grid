import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import * as SQLite from 'expo-sqlite';
import * as SecureStore from 'expo-secure-store';

const API_BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://10.0.2.2:5000/api/v1';
export const LOCATION_TASK = 'grid-v2-field-location';
// Configurable development default: stays well inside the contract's 15-minute maximum gap.
export const GPS_INTERVAL_MS = Number(process.env.EXPO_PUBLIC_GPS_INTERVAL_MS ?? 60_000);
const DB_NAME = 'grid-field-activity.db';
const ACCESS_KEY = 'grid_v2_access_token';
const REFRESH_KEY = 'grid_v2_refresh_token';

type LocalPoint = { clientEventId: string; sessionId: string; sequenceNo: number; capturedAt: string; latitude: number; longitude: number; accuracy: number | null; altitude: number | null; speed: number | null; heading: number | null; synchronized?: number };
type ApiPoint = Omit<LocalPoint, 'sessionId'>;

async function database() {
  const db = await SQLite.openDatabaseAsync(DB_NAME);
  await db.execAsync(`CREATE TABLE IF NOT EXISTS field_gps_points (
    clientEventId TEXT PRIMARY KEY NOT NULL, sessionId TEXT NOT NULL, sequenceNo INTEGER NOT NULL,
    capturedAt TEXT NOT NULL, latitude REAL NOT NULL, longitude REAL NOT NULL,
    accuracy REAL, altitude REAL, speed REAL, heading REAL, synchronized INTEGER NOT NULL DEFAULT 0
  ); CREATE INDEX IF NOT EXISTS field_gps_pending_idx ON field_gps_points(synchronized, sessionId, sequenceNo);
  CREATE TABLE IF NOT EXISTS field_active_session (singleton INTEGER PRIMARY KEY NOT NULL CHECK(singleton=1), sessionId TEXT NOT NULL);`);
  return db;
}

TaskManager.defineTask<{ locations?: Location.LocationObject[] }>(LOCATION_TASK, async ({ data, error }) => {
  if (error || !data?.locations?.length) return;
  const db = await database();
  const active = await db.getFirstAsync<{ sessionId: string }>('SELECT sessionId FROM field_active_session WHERE singleton=1');
  if (!active) return;
  await db.withTransactionAsync(async () => {
    const last = await db.getFirstAsync<{ nextSequence: number }>('SELECT COALESCE(MAX(sequenceNo), -1) + 1 AS nextSequence FROM field_gps_points WHERE sessionId=?', active.sessionId);
    let sequenceNo = last?.nextSequence ?? 0;
    for (const location of data.locations ?? []) {
      const coords = location.coords;
      const eventId = `${active.sessionId}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 13)}`;
      await db.runAsync(
        'INSERT OR IGNORE INTO field_gps_points(clientEventId,sessionId,sequenceNo,capturedAt,latitude,longitude,accuracy,altitude,speed,heading) VALUES(?,?,?,?,?,?,?,?,?,?)',
        eventId, active.sessionId, sequenceNo++, new Date(location.timestamp).toISOString(), coords.latitude, coords.longitude,
        coords.accuracy ?? null, coords.altitude ?? null, coords.speed ?? null, coords.heading ?? null,
      );
    }
  });
  await syncPendingGps().catch(() => undefined);
});

export async function requestFieldLocationPermissions() {
  const foreground = await Location.requestForegroundPermissionsAsync();
  if (foreground.status !== 'granted') throw new Error('Allow location while using Grid to check in and record field activity.');
  const background = await Location.requestBackgroundPermissionsAsync();
  if (background.status !== 'granted') throw new Error('Allow background location so Grid can keep recording while the screen is locked during your working day.');
}

export async function hasFieldLocationPermissions() {
  const [foreground, background] = await Promise.all([Location.getForegroundPermissionsAsync(), Location.getBackgroundPermissionsAsync()]);
  return foreground.status === 'granted' && background.status === 'granted' && await Location.hasServicesEnabledAsync();
}

export async function startFieldLocationTracking(sessionId: string) {
  const db = await database();
  await db.runAsync('INSERT INTO field_active_session(singleton,sessionId) VALUES(1,?) ON CONFLICT(singleton) DO UPDATE SET sessionId=excluded.sessionId', sessionId);
  if (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK)) return;
  try {
    await Location.startLocationUpdatesAsync(LOCATION_TASK, {
      accuracy: Location.Accuracy.High,
      timeInterval: GPS_INTERVAL_MS,
      distanceInterval: 0,
      pausesUpdatesAutomatically: false,
      activityType: Location.ActivityType.OtherNavigation,
      foregroundService: { notificationTitle: 'Grid · on duty', notificationBody: 'Location is recorded only during your active working day.' },
      showsBackgroundLocationIndicator: true,
    });
  } catch (error) {
    await db.runAsync('DELETE FROM field_active_session WHERE singleton=1');
    throw error;
  }
}

export async function stopFieldLocationTracking() {
  if (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK)) await Location.stopLocationUpdatesAsync(LOCATION_TASK);
  const db = await database();
  await db.runAsync('DELETE FROM field_active_session WHERE singleton=1');
}

async function authorizedRequest<T>(path: string, body?: unknown): Promise<T> {
  let access = await SecureStore.getItemAsync(ACCESS_KEY);
  if (!access) throw new Error('Sign in again before synchronizing field activity.');
  const send = (token: string) => fetch(`${API_BASE}${path}`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  let response = await send(access);
  if (response.status === 401) {
    const refreshToken = await SecureStore.getItemAsync(REFRESH_KEY);
    if (!refreshToken) throw new Error('Sign in again before synchronizing field activity.');
    const refreshed = await fetch(`${API_BASE}/auth/refresh`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken }) });
    if (!refreshed.ok) throw new Error('Your session expired. Sign in again to synchronize saved field activity.');
    const next = await refreshed.json() as { accessToken: string; refreshToken: string };
    await SecureStore.setItemAsync(ACCESS_KEY, next.accessToken);
    await SecureStore.setItemAsync(REFRESH_KEY, next.refreshToken);
    access = next.accessToken;
    response = await send(access);
  }
  if (!response.ok) throw new Error(`Field activity synchronization failed (${response.status}).`);
  return response.json() as Promise<T>;
}

export async function syncPendingGps() {
  const db = await database();
  const pending = await db.getAllAsync<LocalPoint>('SELECT * FROM field_gps_points WHERE synchronized=0 ORDER BY sessionId, sequenceNo LIMIT 250');
  const groups = new Map<string, LocalPoint[]>();
  for (const point of pending) groups.set(point.sessionId, [...(groups.get(point.sessionId) ?? []), point]);
  let synced = 0;
  for (const [sessionId, points] of groups) {
    const result = await authorizedRequest<{ acknowledgedEventIds: string[] }>('/field-activity/gps/batch', {
      sessionId,
      points: points.map(({ sessionId: _sessionId, synchronized: _synchronized, ...point }) => point as ApiPoint),
    });
    const acknowledged = new Set(result.acknowledgedEventIds);
    await db.withTransactionAsync(async () => {
      for (const eventId of acknowledged) {
        await db.runAsync('UPDATE field_gps_points SET synchronized=1 WHERE clientEventId=?', eventId);
        synced++;
      }
    });
  }
  return { synchronized: synced, pending: await db.getFirstAsync<{ count: number }>('SELECT COUNT(*) AS count FROM field_gps_points WHERE synchronized=0').then(row => row?.count ?? 0) };
}
