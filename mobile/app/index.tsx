import { useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import * as Location from 'expo-location';
import { Camera, CameraView, type CameraCapturedPicture } from 'expo-camera';
import { RecordingPresets, requestRecordingPermissionsAsync, useAudioPlayer, useAudioRecorder } from 'expo-audio';
import { useRef } from 'react';
import { hasFieldLocationPermissions, requestFieldLocationPermissions, startFieldLocationTracking, stopFieldLocationTracking, syncPendingGps } from '../src/field-activity/tracking';

const API_BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://10.0.2.2:5000/api/v1';
type User = { id: string; email: string | null; displayName: string; role: { key: string; name: string } };
type AuthResult = { accessToken: string; refreshToken: string; user: User };
type FieldSession = { id: string; status: string; startedAt: string; endedAt: string | null };
type LeadOption = { id: string; companyName: string; leadType: string; city: string | null };
type PlannedVisit = { id: string; scheduledAt: string; status: string; notes: string | null; lead: { id: string; companyName: string; leadType: string; city: string | null } };
type FieldVisit = { id: string; checkInAt: string; checkOutAt: string | null; companyName?: string; notes?: string | null; lead: { id: string; companyName: string; leadType: string; city: string | null } | null; attachments?: Array<{ id: string; fileName: string; mimeType: string }> };
type Attendance = { status: string; checkInAt: string | null; checkOutAt: string | null } | null;
const ACCESS_KEY = 'grid_v2_access_token';
const REFRESH_KEY = 'grid_v2_refresh_token';

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...options.headers },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { message?: string } | null;
    throw new Error(body?.message ?? `Request failed (${response.status}).`);
  }
  return response.json() as Promise<T>;
}

async function saveSession(result: AuthResult) {
  await SecureStore.setItemAsync(ACCESS_KEY, result.accessToken);
  await SecureStore.setItemAsync(REFRESH_KEY, result.refreshToken);
}

export default function Home() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [user, setUser] = useState<User | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [fieldSession, setFieldSession] = useState<FieldSession | null>(null);
  const [fieldBusy, setFieldBusy] = useState(false);
  const [fieldError, setFieldError] = useState('');
  const [syncStatus, setSyncStatus] = useState('');
  const [leadOptions, setLeadOptions] = useState<LeadOption[]>([]);
  const [plannedVisits, setPlannedVisits] = useState<PlannedVisit[]>([]);
  const [siteVisits, setSiteVisits] = useState<FieldVisit[]>([]);
  const [attendance, setAttendance] = useState<Attendance>(null);
  const [selectedLeadId, setSelectedLeadId] = useState('');
  const [scheduledAt, setScheduledAt] = useState(new Date(Date.now() + 60 * 60_000).toISOString());
  const [visitNextStep, setVisitNextStep] = useState('');
  const [visitFollowUpAt, setVisitFollowUpAt] = useState('');
  const [visitNotes, setVisitNotes] = useState('');
  const [visitOutcome, setVisitOutcome] = useState('NEUTRAL');
  const [offsiteReason, setOffsiteReason] = useState('');
  const [cameraVisitId, setCameraVisitId] = useState('');
  const [cameraReady, setCameraReady] = useState(false);
  const [voiceVisitId, setVoiceVisitId] = useState('');
  const cameraRef = useRef<CameraView>(null);
  const voiceRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const audioPlayer = useAudioPlayer(null);

  async function fieldRequest<T>(path: string, method = 'GET', payload: unknown = {}) {
    const accessToken = await SecureStore.getItemAsync(ACCESS_KEY);
    if (!accessToken) throw new Error('Sign in again to continue.');
    const response = await fetch(`${API_BASE}${path}`, { method, headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, ...(method !== 'GET' ? { body: JSON.stringify(payload) } : {}) });
    if (!response.ok) {
      const body = await response.json().catch(() => null) as { message?: string } | null;
      throw new Error(body?.message ?? `Request failed (${response.status}).`);
    }
    return response.json() as Promise<T>;
  }

  async function loadFieldSession() {
    const status = await fieldRequest<{ active: boolean; session: FieldSession | null }>('/field-activity/session');
    setFieldSession(status.session);
    return status.session;
  }

  function todayWindow() {
    const shifted = new Date(Date.now() + 330 * 60_000);
    const startUtc = Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate()) - 330 * 60_000;
    return { from: new Date(startUtc).toISOString(), to: new Date(startUtc + 86_400_000).toISOString(), date: new Date(startUtc + 330 * 60_000).toISOString().slice(0, 10) };
  }

  async function captureFieldLocation() {
    let permission = await Location.getForegroundPermissionsAsync();
    if (permission.status !== 'granted') permission = await Location.requestForegroundPermissionsAsync();
    if (permission.status !== 'granted') throw new Error('Allow location while using Grid to record this attendance or site visit action.');
    if (!await Location.hasServicesEnabledAsync()) throw new Error('Turn on device location services and try again.');
    const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
    return { latitude: position.coords.latitude, longitude: position.coords.longitude, accuracyMeters: position.coords.accuracy ?? 0 };
  }

  async function loadFieldDay() {
    if (!user || user.role.key !== 'MEMBER') return;
    const { from, to, date } = todayWindow();
    const [industrial, retail, teaas, plans, visits, history] = await Promise.all([
      fieldRequest<{ data: LeadOption[] }>('/leads/industrial?limit=100'),
      fieldRequest<{ data: LeadOption[] }>('/leads/retail?limit=100'),
      fieldRequest<{ data: LeadOption[] }>('/leads/teaas?limit=100'),
      fieldRequest<PlannedVisit[]>(`/field-activity/planned-visits?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),
      fieldRequest<FieldVisit[]>(`/field-activity/visits?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),
      fieldRequest<Attendance[]>(`/field-activity/attendance/history?from=${date}&to=${date}`),
    ]);
    setLeadOptions([...industrial.data.map(item => ({ ...item, leadType: 'Industrial' })), ...retail.data.map(item => ({ ...item, leadType: 'Retail' })), ...teaas.data.map(item => ({ ...item, leadType: 'TEaaS' }))]);
    setPlannedVisits(plans); setSiteVisits(visits); setAttendance(history[0] ?? null);
  }

  async function refreshFieldDay() {
    setFieldBusy(true); setFieldError('');
    try { await loadFieldDay(); }
    catch (cause) { setFieldError(cause instanceof Error ? cause.message : 'Unable to refresh Field Activity.'); }
    finally { setFieldBusy(false); }
  }

  useEffect(() => {
    let active = true;
    if (!user || user.role.key !== 'MEMBER') { setFieldSession(null); return; }
    void (async () => {
      try {
        const session = await loadFieldSession();
        if (active && session && await hasFieldLocationPermissions()) await startFieldLocationTracking(session.id);
        if (active) await syncPendingGps();
        if (active) await loadFieldDay();
      } catch (cause) {
        if (active) setFieldError(cause instanceof Error ? cause.message : 'Unable to restore field activity.');
      }
    })();
    return () => { active = false; };
  }, [user]);

  useEffect(() => {
    if (!user || user.role.key !== 'MEMBER') return;
    const flush = () => { void syncPendingGps().then(result => setSyncStatus(`${result.pending} GPS points waiting to sync`)).catch(() => setSyncStatus('Offline · GPS points are saved on this device')); };
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') flush(); });
    const timer = setInterval(flush, 60_000);
    return () => { subscription.remove(); clearInterval(timer); };
  }, [user]);

  async function startWorkingDay() {
    setFieldBusy(true); setFieldError('');
    try {
      await requestFieldLocationPermissions();
      const result = await fieldRequest<{ session: FieldSession }>('/field-activity/session/start', 'POST');
      try { await startFieldLocationTracking(result.session.id); }
      catch (cause) { await fieldRequest('/field-activity/session/end', 'POST'); throw cause; }
      setFieldSession(result.session); setSyncStatus('On duty · location tracking active');
    } catch (cause) { setFieldError(cause instanceof Error ? cause.message : 'Unable to start the working day.'); }
    finally { setFieldBusy(false); }
  }

  async function officeAttendance(action: 'check-in' | 'check-out') {
    setFieldBusy(true); setFieldError('');
    try {
      const point = await captureFieldLocation();
      await fieldRequest(`/field-activity/attendance/${action}`, 'POST', point);
      await loadFieldDay();
      setSyncStatus(`Office ${action} saved with the current device location.`);
    } catch (cause) { setFieldError(cause instanceof Error ? cause.message : 'Unable to save office attendance.'); }
    finally { setFieldBusy(false); }
  }

  async function scheduleFieldVisit() {
    if (!selectedLeadId) { setFieldError('Select a lead before scheduling a visit.'); return; }
    setFieldBusy(true); setFieldError('');
    try {
      await fieldRequest('/field-activity/planned-visits', 'POST', { leadId: selectedLeadId, scheduledAt, notes: visitNotes || undefined });
      await loadFieldDay(); setSyncStatus('Planned visit saved.');
    } catch (cause) { setFieldError(cause instanceof Error ? cause.message : 'Unable to schedule the visit.'); }
    finally { setFieldBusy(false); }
  }

  async function checkInAtSite(leadId: string) {
    setFieldBusy(true); setFieldError('');
    try {
      const point = await captureFieldLocation();
      const plan = plannedVisits.find(item => item.lead.id === leadId && item.status === 'PLANNED');
      await fieldRequest('/field-activity/visits/check-in', 'POST', { leadId, ...(plan ? { plannedVisitId: plan.id } : {}), ...(offsiteReason.trim() ? { offsiteReason: offsiteReason.trim() } : {}), ...point });
      await loadFieldDay(); setSyncStatus('Customer site check-in saved.');
    } catch (cause) { setFieldError(cause instanceof Error ? cause.message : 'Unable to check in at this site.'); }
    finally { setFieldBusy(false); }
  }

  async function checkOutOfSite(visitId: string) {
    if (!visitNextStep.trim()) { setFieldError('Add the next step before checking out.'); return; }
    setFieldBusy(true); setFieldError('');
    try {
      const point = await captureFieldLocation();
      await fieldRequest(`/field-activity/visits/${visitId}/check-out`, 'POST', { outcome: visitOutcome, nextStep: visitNextStep.trim(), ...(visitFollowUpAt.trim() ? { followUpAt: visitFollowUpAt.trim() } : {}), notes: visitNotes || undefined, ...point });
      await loadFieldDay(); setVisitNextStep(''); setVisitFollowUpAt(''); setVisitNotes(''); setSyncStatus('Customer site check-out saved.');
    } catch (cause) { setFieldError(cause instanceof Error ? cause.message : 'Unable to check out of this site.'); }
    finally { setFieldBusy(false); }
  }

  async function openVisitCamera(visitId: string) {
    setFieldError('');
    try {
      const permission = await Camera.requestCameraPermissionsAsync();
      if (!permission.granted) throw new Error('Allow camera access to take a customer visit photo.');
      setCameraReady(false); setCameraVisitId(visitId);
    } catch (cause) { setFieldError(cause instanceof Error ? cause.message : 'Unable to open the camera.'); }
  }

  async function uploadLocalMedia(visitId: string, uri: string, fileName: string, mimeType: string) {
    const accessToken = await SecureStore.getItemAsync(ACCESS_KEY);
    if (!accessToken) throw new Error('Sign in again before uploading visit media.');
    const form = new FormData();
    form.append('file', { uri, name: fileName, type: mimeType } as unknown as Blob);
    const response = await fetch(`${API_BASE}/field-activity/visits/${visitId}/media`, { method: 'POST', headers: { Authorization: `Bearer ${accessToken}` }, body: form });
    if (!response.ok) {
      const body = await response.json().catch(() => null) as { message?: string } | null;
      throw new Error(body?.message ?? `Media upload failed (${response.status}).`);
    }
  }

  async function takeVisitPhoto(visitId: string) {
    setFieldBusy(true); setFieldError('');
    try {
      const picture: CameraCapturedPicture | undefined = await cameraRef.current?.takePictureAsync({ quality: 0.8 });
      if (!picture?.uri) throw new Error('The camera did not return a photo.');
      await uploadLocalMedia(visitId, picture.uri, `visit-${Date.now()}.jpg`, 'image/jpeg');
      setCameraVisitId(''); await loadFieldDay(); setSyncStatus('Visit photo uploaded to the authorized local visit record.');
    } catch (cause) { setFieldError(cause instanceof Error ? cause.message : 'Unable to capture or upload the visit photo.'); }
    finally { setFieldBusy(false); }
  }

  async function recordVisitVoice(visitId: string) {
    setFieldError('');
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) throw new Error('Allow microphone access to record a customer visit voice note.');
      await voiceRecorder.prepareToRecordAsync(); voiceRecorder.record(); setVoiceVisitId(visitId);
    } catch (cause) { setFieldError(cause instanceof Error ? cause.message : 'Unable to start voice recording.'); }
  }

  async function stopAndUploadVoice() {
    const visitId = voiceVisitId;
    if (!visitId) return;
    setFieldBusy(true); setFieldError('');
    try {
      await voiceRecorder.stop();
      const uri = voiceRecorder.uri;
      if (!uri) throw new Error('The recorder did not return an audio file.');
      await uploadLocalMedia(visitId, uri, `visit-note-${Date.now()}.m4a`, 'audio/mp4');
      setVoiceVisitId(''); await loadFieldDay(); setSyncStatus('Visit voice note uploaded to the authorized local visit record.');
    } catch (cause) { setFieldError(cause instanceof Error ? cause.message : 'Unable to stop or upload the voice note.'); }
    finally { setFieldBusy(false); }
  }

  async function playVisitVoice(attachmentId: string) {
    setFieldError('');
    try {
      const accessToken = await SecureStore.getItemAsync(ACCESS_KEY);
      if (!accessToken) throw new Error('Sign in again before playing visit media.');
      audioPlayer.replace({ uri: `${API_BASE}/field-activity/media/${attachmentId}/download`, headers: { Authorization: `Bearer ${accessToken}` } });
      audioPlayer.play();
    } catch (cause) { setFieldError(cause instanceof Error ? cause.message : 'Unable to play the visit voice note.'); }
  }

  async function endWorkingDay() {
    setFieldBusy(true); setFieldError('');
    try {
      try { await syncPendingGps(); } catch { /* Keep local points queued and still honor the request to stop tracking. */ }
      await stopFieldLocationTracking();
      await fieldRequest('/field-activity/session/end', 'POST');
      setFieldSession(null); setSyncStatus('Off duty · location tracking stopped');
      await syncPendingGps().catch(() => undefined);
    } catch (cause) { setFieldError(cause instanceof Error ? cause.message : 'Unable to end the working day.'); }
    finally { setFieldBusy(false); }
  }

  useEffect(() => {
    let active = true;
    void (async () => {
      const refreshToken = await SecureStore.getItemAsync(REFRESH_KEY);
      if (!refreshToken) { if (active) setBusy(false); return; }
      try {
        const session = await request<AuthResult>('/auth/refresh', { method: 'POST', body: JSON.stringify({ refreshToken }) });
        await saveSession(session);
        if (active) setUser(session.user);
      } catch {
        await SecureStore.deleteItemAsync(ACCESS_KEY);
        await SecureStore.deleteItemAsync(REFRESH_KEY);
      } finally {
        if (active) setBusy(false);
      }
    })();
    return () => { active = false; };
  }, []);

  async function signIn() {
    setBusy(true); setError('');
    try {
      const session = await request<AuthResult>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
      await saveSession(session); setUser(session.user); setPassword('');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to sign in.'); }
    finally { setBusy(false); }
  }

  async function signOut() {
    const accessToken = await SecureStore.getItemAsync(ACCESS_KEY);
    try { await stopFieldLocationTracking(); if (accessToken) await request('/auth/logout', { method: 'POST', headers: { Authorization: `Bearer ${accessToken}` }, body: JSON.stringify({}) }); }
    finally { await SecureStore.deleteItemAsync(ACCESS_KEY); await SecureStore.deleteItemAsync(REFRESH_KEY); setUser(null); }
  }

  return <ScrollView style={styles.page} contentContainerStyle={styles.pageContent}>
    <Text style={styles.kicker}>CLEAR ENERGY · GRID V2</Text>
    <Text style={styles.title}>{user ? 'Workspace' : 'Sign in'}</Text>
    {busy ? <ActivityIndicator color="#1B5E3F" /> : user ? <>
      <Text style={styles.body}>Signed in as {user.displayName} · {user.role.name}</Text>
      {user.role.key === 'MEMBER' && <View style={styles.fieldCard}>
        <Text style={styles.fieldTitle}>Field Activity</Text>
        <Text style={styles.body}>{fieldSession ? `Working day active since ${new Date(fieldSession.startedAt).toLocaleTimeString('en-IN')}.` : 'Location is collected only while your working day is active.'}</Text>
        <Text style={styles.sync}>{syncStatus || 'Offline GPS points remain saved on this device until the server acknowledges them.'}</Text>
        {!!fieldError && <Text accessibilityRole="alert" style={styles.error}>{fieldError}</Text>}
        {fieldSession ? <Pressable disabled={fieldBusy} style={styles.button} onPress={() => void endWorkingDay()}><Text style={styles.buttonText}>{fieldBusy ? 'Ending…' : 'End my day'}</Text></Pressable> : <Pressable disabled={fieldBusy} style={styles.button} onPress={() => void startWorkingDay()}><Text style={styles.buttonText}>{fieldBusy ? 'Starting…' : 'Start my day'}</Text></Pressable>}
        <Pressable disabled={fieldBusy} style={styles.secondaryButton} onPress={() => void refreshFieldDay()}><Text style={styles.secondaryText}>{fieldBusy ? 'Loading…' : 'Refresh field day'}</Text></Pressable>
        <Text style={styles.sectionTitle}>Office attendance</Text>
        <Text style={styles.body}>{attendance?.checkInAt ? `Checked in ${new Date(attendance.checkInAt).toLocaleTimeString()}` : 'Not checked in today.'}{attendance?.checkOutAt ? ` · Checked out ${new Date(attendance.checkOutAt).toLocaleTimeString()}` : ''}</Text>
        <View style={styles.row}>{!attendance?.checkInAt && <Pressable disabled={fieldBusy} style={styles.secondaryButton} onPress={() => void officeAttendance('check-in')}><Text style={styles.secondaryText}>Office check-in</Text></Pressable>}{attendance?.checkInAt && !attendance.checkOutAt && <Pressable disabled={fieldBusy} style={styles.secondaryButton} onPress={() => void officeAttendance('check-out')}><Text style={styles.secondaryText}>Office check-out</Text></Pressable>}</View>
        <Text style={styles.sectionTitle}>Plan a customer visit</Text>
        <Text style={styles.body}>Choose one of your accessible leads:</Text>
        <View style={styles.choiceList}>{leadOptions.slice(0, 30).map(lead => <Pressable key={lead.id} onPress={() => setSelectedLeadId(lead.id)} style={[styles.choice, selectedLeadId === lead.id && styles.choiceSelected]}><Text style={styles.choiceText}>{lead.companyName} · {lead.leadType}</Text></Pressable>)}</View>
        <TextInput value={scheduledAt} onChangeText={setScheduledAt} autoCapitalize="none" style={styles.input} accessibilityLabel="Visit date and time in ISO format" />
        <TextInput value={visitNotes} onChangeText={setVisitNotes} placeholder="Visit notes" style={styles.input} />
        <Pressable disabled={fieldBusy || !selectedLeadId} style={styles.secondaryButton} onPress={() => void scheduleFieldVisit()}><Text style={styles.secondaryText}>Schedule visit</Text></Pressable>
        <Text style={styles.sectionTitle}>Today’s planned visits</Text>
        {plannedVisits.length ? plannedVisits.map(plan => <View key={plan.id} style={styles.listItem}><Text style={styles.listTitle}>{plan.lead.companyName} · {plan.status}</Text><Text style={styles.body}>{new Date(plan.scheduledAt).toLocaleString()}</Text></View>) : <Text style={styles.body}>No planned visits today.</Text>}
        <Text style={styles.sectionTitle}>Site visits</Text>
        {!!cameraVisitId && <View style={styles.cameraCard}><CameraView ref={cameraRef} style={styles.camera} facing="back" onCameraReady={() => setCameraReady(true)} /><View style={styles.row}><Pressable disabled={fieldBusy || !cameraReady} style={styles.secondaryButton} onPress={() => void takeVisitPhoto(cameraVisitId)}><Text style={styles.secondaryText}>{cameraReady ? 'Take and upload photo' : 'Opening camera…'}</Text></Pressable><Pressable style={styles.secondaryButton} onPress={() => setCameraVisitId('')}><Text style={styles.secondaryText}>Cancel camera</Text></Pressable></View></View>}
        <TextInput value={offsiteReason} onChangeText={setOffsiteReason} placeholder="Reason if checking in outside 200 m" style={styles.input} />
        {siteVisits.map(visit => <View key={visit.id} style={styles.listItem}><Text style={styles.listTitle}>{visit.lead?.companyName ?? visit.companyName ?? 'Customer site'}</Text><Text style={styles.body}>{visit.checkOutAt ? 'Completed' : `Arrived ${new Date(visit.checkInAt).toLocaleTimeString()}`}</Text><View style={styles.row}>{(visit.attachments ?? []).map(file => <Pressable key={file.id} style={styles.choice} onPress={() => file.mimeType.startsWith('audio/') && void playVisitVoice(file.id)}><Text style={styles.choiceText}>{file.mimeType.startsWith('audio/') ? 'Play' : 'Photo'} · {file.fileName}</Text></Pressable>)}</View><View style={styles.row}><Pressable disabled={fieldBusy} style={styles.secondaryButton} onPress={() => void openVisitCamera(visit.id)}><Text style={styles.secondaryText}>Add photo</Text></Pressable>{voiceVisitId === visit.id ? <Pressable disabled={fieldBusy} style={styles.secondaryButton} onPress={() => void stopAndUploadVoice()}><Text style={styles.secondaryText}>Stop and upload voice note</Text></Pressable> : <Pressable disabled={fieldBusy} style={styles.secondaryButton} onPress={() => void recordVisitVoice(visit.id)}><Text style={styles.secondaryText}>Record voice note</Text></Pressable>}</View>{!visit.checkOutAt && <><View style={styles.row}>{['TECHNICAL_AGREEMENT','READY_FOR_PROPOSAL','NEUTRAL','CUSTOMER_UNAVAILABLE','NEGATIVE','OTHER'].map(outcome => <Pressable key={outcome} onPress={() => setVisitOutcome(outcome)} style={[styles.choice, visitOutcome === outcome && styles.choiceSelected]}><Text style={styles.choiceText}>{outcome.replaceAll('_',' ')}</Text></Pressable>)}</View><TextInput value={visitNextStep} onChangeText={setVisitNextStep} placeholder="Required next step" style={styles.input} /><TextInput value={visitNotes} onChangeText={setVisitNotes} placeholder="Visit notes" style={styles.input} /><Pressable disabled={fieldBusy || !visitNextStep.trim()} style={styles.secondaryButton} onPress={() => void checkOutOfSite(visit.id)}><Text style={styles.secondaryText}>Check out of site</Text></Pressable></>}</View>)}
        {!!siteVisits.some(visit => !visit.checkOutAt) && <TextInput value={visitFollowUpAt} onChangeText={setVisitFollowUpAt} autoCapitalize="none" placeholder="Optional follow-up ISO date/time" style={styles.input} />}
        {leadOptions.filter(lead => !siteVisits.some(visit => !visit.checkOutAt && visit.lead?.id === lead.id)).slice(0, 10).map(lead => <Pressable key={`checkin-${lead.id}`} disabled={fieldBusy || !fieldSession} style={styles.secondaryButton} onPress={() => void checkInAtSite(lead.id)}><Text style={styles.secondaryText}>Check in at {lead.companyName}</Text></Pressable>)}
      </View>}
      <Pressable style={styles.button} onPress={() => void signOut()}><Text style={styles.buttonText}>Sign out</Text></Pressable>
    </> : <>
      <Text style={styles.label}>Email</Text>
      <TextInput autoCapitalize="none" autoComplete="email" keyboardType="email-address" value={email} onChangeText={setEmail} style={styles.input} />
      <Text style={styles.label}>Password</Text>
      <TextInput secureTextEntry autoComplete="password" value={password} onChangeText={setPassword} style={styles.input} />
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      <Pressable disabled={busy || !email || password.length < 8} style={[styles.button, (busy || !email || password.length < 8) && styles.disabled]} onPress={() => void signIn()}><Text style={styles.buttonText}>Sign in</Text></Pressable>
    </>}
  </ScrollView>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#FBF7EC' },
  pageContent: { flexGrow: 1, justifyContent: 'center', padding: 28 },
  kicker: { color: '#1B5E3F', fontWeight: '600', letterSpacing: 1 },
  title: { color: '#0F3D27', fontSize: 34, marginVertical: 12, fontWeight: '600' },
  body: { color: '#1F2421', lineHeight: 24, marginBottom: 20 },
  label: { color: '#1F2421', fontWeight: '600', marginTop: 14, marginBottom: 6 },
  input: { backgroundColor: '#fff', borderColor: '#EBE2CD', borderWidth: 1, borderRadius: 8, padding: 12 },
  button: { backgroundColor: '#1B5E3F', borderRadius: 8, padding: 14, alignItems: 'center', marginTop: 22 },
  buttonText: { color: '#fff', fontWeight: '600' },
  disabled: { opacity: 0.5 },
  error: { color: '#C8183A', marginTop: 12 },
  fieldCard: { backgroundColor: '#fff', borderColor: '#EBE2CD', borderWidth: 1, borderRadius: 12, padding: 16, marginTop: 18 },
  fieldTitle: { color: '#0F3D27', fontSize: 20, fontWeight: '600', marginBottom: 8 },
  sync: { color: '#6B746F', fontSize: 12, marginTop: 4 },
  sectionTitle: { color: '#0F3D27', fontSize: 16, fontWeight: '600', marginTop: 20, marginBottom: 8 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  secondaryButton: { backgroundColor: '#EAF2EC', borderColor: '#C7D8CA', borderWidth: 1, borderRadius: 8, padding: 11, alignItems: 'center', marginTop: 8 },
  secondaryText: { color: '#0F3D27', fontWeight: '600' },
  choiceList: { gap: 6 },
  choice: { borderWidth: 1, borderColor: '#EBE2CD', borderRadius: 8, padding: 9, backgroundColor: '#fff' },
  choiceSelected: { borderColor: '#1B5E3F', backgroundColor: '#EAF2EC' },
  choiceText: { color: '#1F2421', fontSize: 12 },
  listItem: { paddingVertical: 8, borderTopWidth: 1, borderTopColor: '#EBE2CD' },
  listTitle: { color: '#1F2421', fontWeight: '600' },
  cameraCard: { marginVertical: 10, padding: 10, borderRadius: 8, backgroundColor: '#fff' },
  camera: { height: 240, borderRadius: 8, overflow: 'hidden' },
});
