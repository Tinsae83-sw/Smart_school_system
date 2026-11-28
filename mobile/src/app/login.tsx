import { useState } from 'react';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useColorScheme,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useParentAuth } from '@/contexts/parent-auth';
import { useStudentAuth } from '@/contexts/student-auth';
import { useTeacherAuth } from '@/contexts/teacher-auth';
import { API_BASE } from '@/lib/teacher-api';
import { setPasswordChangeSession } from '@/lib/password-change-session';

export default function LoginScreen() {
  const router = useRouter();
  const isDark = useColorScheme() === 'dark';
  const colors = isDark
    ? {
        page: '#16233E',
        surface: '#1B2A4A',
        border: '#34415D',
        title: '#F7F8FA',
        text: '#CDD4E0',
        muted: '#9AA4B8',
        field: '#34415D',
        fieldBorder: '#46536E',
        primary: '#142036',
        accent: '#9FC4C6',
        error: '#F87171',
        pressed: '#0D1628',
      }
    : {
        page: '#F0F2F6',
        surface: '#FFFFFF',
        border: '#E3E7EE',
        title: '#16233E',
        text: '#46536E',
        muted: '#5B6781',
        field: '#FFFFFF',
        fieldBorder: '#CDD4E0',
        primary: '#142036',
        accent: '#0F5257',
        error: '#DC2626',
        pressed: '#0D1628',
      };
  const teacherAuth = useTeacherAuth();
  const parentAuth = useParentAuth();
  const studentAuth = useStudentAuth();
  type Portal = 'teacher' | 'parent' | 'student';
  type LoginResult = {
    token?: string;
    user?: { role?: string; must_change_password?: boolean; [key: string]: unknown };
    mustChangePassword?: boolean;
    requiresOtp?: boolean;
    error?: string;
    message?: string;
  };
  const [portal, setPortal] = useState<Portal | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [requiresOtp, setRequiresOtp] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const clearOtherSessions = async (activePortal: Portal) => {
    await Promise.all([
      activePortal !== 'teacher' ? teacherAuth.signOut() : Promise.resolve(),
      activePortal !== 'parent' ? parentAuth.signOut() : Promise.resolve(),
      activePortal !== 'student' ? studentAuth.signOut() : Promise.resolve(),
    ]);
  };

  const routeAfterAuth = (activePortal: Portal) => {
    router.replace({ pathname: `/${activePortal}/[section]`, params: { section: 'dashboard' } });
  };

  const getAuthForPortal = (activePortal: Portal) =>
    activePortal === 'teacher'
      ? teacherAuth
      : activePortal === 'parent'
        ? parentAuth
        : studentAuth;

  const portalFromRole = (role?: string): Portal => {
    switch (role) {
      case 'TEACHER':
        return 'teacher';
      case 'PARENT':
        return 'parent';
      case 'STUDENT':
        return 'student';
      default:
        throw new Error('This account role is not supported in the mobile app.');
    }
  };

  const handleSignIn = async () => {
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const result = (await response.json()) as LoginResult;
      if (!response.ok) {
        throw new Error(result.error || result.message || 'Sign-in failed.');
      }
      const authenticatedPortal = portalFromRole(result.user?.role);
      setPortal(authenticatedPortal);
      if (result.mustChangePassword || result.user?.must_change_password) {
        if (!result.token) {
          throw new Error('The server did not return a sign-in token.');
        }
        await Promise.all([
          teacherAuth.signOut(),
          parentAuth.signOut(),
          studentAuth.signOut(),
        ]);
        await setPasswordChangeSession({
          portal: authenticatedPortal,
          token: result.token,
          user: result.user as Record<string, unknown>,
        });
        router.replace('/change-password');
      } else if (result.requiresOtp) {
        setRequiresOtp(true);
      } else {
        await getAuthForPortal(authenticatedPortal).saveSession(result);
        await clearOtherSessions(authenticatedPortal);
        routeAfterAuth(authenticatedPortal);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to sign in.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async () => {
    setBusy(true);
    setError('');
    try {
      if (!portal) {
        throw new Error('Sign in again to identify your account.');
      }
      await getAuthForPortal(portal).verifyOtp(email.trim(), otp.trim());
      await clearOtherSessions(portal);
      routeAfterAuth(portal);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to verify the code.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.page }]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled">
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Image
              source={require('../../assets/images/school-logo.jpg')}
              contentFit="cover"
              style={styles.logo}
              accessibilityLabel="Yekatit 25/67 School logo"
            />
            <Text style={[styles.schoolName, { color: colors.title }]}>Yekatit 25/67</Text>
            <Text style={[styles.schoolSubtitle, { color: colors.accent }]}>SECONDARY SCHOOL</Text>
            <View style={[styles.accentRule, { backgroundColor: colors.accent }]} />
            <Text style={[styles.label, { color: colors.text }]}>Email</Text>
            <TextInput
              autoCapitalize="none"
              autoComplete="email"
              editable={!requiresOtp && !busy}
              keyboardType="email-address"
              onChangeText={setEmail}
              placeholder="you@school.edu"
              placeholderTextColor={colors.muted}
              style={[
                styles.input,
                { backgroundColor: colors.field, borderColor: colors.fieldBorder, color: colors.title },
              ]}
              value={email}
            />
            {!requiresOtp ? (
              <>
                <Text style={[styles.label, { color: colors.text }]}>Password</Text>
                <TextInput
                  autoComplete="password"
                  editable={!busy}
                  onChangeText={setPassword}
                  placeholder="Enter your password"
                  placeholderTextColor={colors.muted}
                  secureTextEntry
                  style={[
                    styles.input,
                    { backgroundColor: colors.field, borderColor: colors.fieldBorder, color: colors.title },
                  ]}
                  value={password}
                />
              </>
            ) : (
              <>
                <Text style={[styles.label, { color: colors.text }]}>Verification code</Text>
                <TextInput
                  autoCapitalize="characters"
                  editable={!busy}
                  keyboardType="number-pad"
                  onChangeText={setOtp}
                  placeholder="Enter code"
                  placeholderTextColor={colors.muted}
                  style={[
                    styles.input,
                    { backgroundColor: colors.field, borderColor: colors.fieldBorder, color: colors.title },
                  ]}
                  value={otp}
                />
              </>
            )}

            {error ? <Text accessibilityRole="alert" style={[styles.error, { color: colors.error }]}>{error}</Text> : null}
            <Pressable
              accessibilityRole="button"
              disabled={busy || !email.trim() || (requiresOtp ? !otp.trim() : !password)}
              onPress={requiresOtp ? handleVerifyOtp : handleSignIn}
              style={({ pressed }) => [
                styles.submit,
                { backgroundColor: colors.primary },
                (busy || !email.trim() || (requiresOtp ? !otp.trim() : !password)) &&
                  styles.submitDisabled,
                pressed && !busy ? { backgroundColor: colors.pressed } : null,
              ]}>
              {busy ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.submitText}>{requiresOtp ? 'Verify code' : 'Sign in'}</Text>
              )}
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => router.replace('/')}>
              <Text style={[styles.backLink, { color: colors.accent }]}>Back to school home</Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 22,
    paddingVertical: 32,
  },
  card: {
    width: '100%',
    maxWidth: 430,
    borderRadius: 24,
    padding: 28,
    borderWidth: 1,
    shadowColor: '#1B2A4A',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.12,
    shadowRadius: 24,
    elevation: 8,
  },
  logo: {
    width: 66,
    height: 66,
    borderRadius: 18,
    alignSelf: 'center',
    marginBottom: 14,
  },
  schoolName: {
    color: '#1B2A4A',
    fontSize: 17,
    fontWeight: '800',
    textAlign: 'center',
  },
  schoolSubtitle: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 2,
    textAlign: 'center',
    marginTop: 4,
  },
  accentRule: {
    width: 44,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginTop: 18,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 7,
  },
  input: {
    minHeight: 52,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 15,
    marginBottom: 18,
  },
  error: {
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 14,
  },
  submit: {
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    marginTop: 2,
  },
  submitDisabled: {
    opacity: 0.55,
  },
  submitText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  backLink: {
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 20,
  },
});
