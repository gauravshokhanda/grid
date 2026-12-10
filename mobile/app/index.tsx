import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const API_BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://10.0.2.2:5000/api/v1';
type User = { id: string; email: string | null; displayName: string; role: { key: string; name: string } };
type AuthResult = { accessToken: string; refreshToken: string; user: User };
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
    try { if (accessToken) await request('/auth/logout', { method: 'POST', headers: { Authorization: `Bearer ${accessToken}` }, body: JSON.stringify({}) }); }
    finally { await SecureStore.deleteItemAsync(ACCESS_KEY); await SecureStore.deleteItemAsync(REFRESH_KEY); setUser(null); }
  }

  return <View style={styles.page}>
    <Text style={styles.kicker}>CLEAR ENERGY · GRID V2</Text>
    <Text style={styles.title}>{user ? 'Workspace' : 'Sign in'}</Text>
    {busy ? <ActivityIndicator color="#1B5E3F" /> : user ? <>
      <Text style={styles.body}>Signed in as {user.displayName} · {user.role.name}</Text>
      <Pressable style={styles.button} onPress={() => void signOut()}><Text style={styles.buttonText}>Sign out</Text></Pressable>
    </> : <>
      <Text style={styles.label}>Email</Text>
      <TextInput autoCapitalize="none" autoComplete="email" keyboardType="email-address" value={email} onChangeText={setEmail} style={styles.input} />
      <Text style={styles.label}>Password</Text>
      <TextInput secureTextEntry autoComplete="password" value={password} onChangeText={setPassword} style={styles.input} />
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      <Pressable disabled={busy || !email || password.length < 8} style={[styles.button, (busy || !email || password.length < 8) && styles.disabled]} onPress={() => void signIn()}><Text style={styles.buttonText}>Sign in</Text></Pressable>
    </>}
  </View>;
}

const styles = StyleSheet.create({
  page: { flex: 1, justifyContent: 'center', padding: 28, backgroundColor: '#FBF7EC' },
  kicker: { color: '#1B5E3F', fontWeight: '600', letterSpacing: 1 },
  title: { color: '#0F3D27', fontSize: 34, marginVertical: 12, fontWeight: '600' },
  body: { color: '#1F2421', lineHeight: 24, marginBottom: 20 },
  label: { color: '#1F2421', fontWeight: '600', marginTop: 14, marginBottom: 6 },
  input: { backgroundColor: '#fff', borderColor: '#EBE2CD', borderWidth: 1, borderRadius: 8, padding: 12 },
  button: { backgroundColor: '#1B5E3F', borderRadius: 8, padding: 14, alignItems: 'center', marginTop: 22 },
  buttonText: { color: '#fff', fontWeight: '600' },
  disabled: { opacity: 0.5 },
  error: { color: '#C8183A', marginTop: 12 },
});
