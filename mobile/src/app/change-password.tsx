import { useEffect, useState } from 'react';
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
import { v, validateForm, type ValidationRules } from '@/lib/validation';
import { API_BASE } from '@/lib/teacher-api';
import {
  clearPasswordChangeSession,
  getPasswordChangeSession,
  type PasswordChangePortal,
  type PasswordChangeSession,
} from '@/lib/password-change-session';

export default function ChangePasswordScreen() {
  const router = useRouter();
  const isDark = useColorScheme() === 'dark';
  const teacherAuth = useTeacherAuth();
  const parentAuth = useParentAuth();
  const studentAuth = useStudentAuth();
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
  const [session, setSession] = useState<PasswordChangeSession | null>(null);
  const [ready, setReady] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const passwordRules: ValidationRules = {
    currentPassword: [v.currentPassword('Temporary password')],
    newPassword: [v.required('New password'), v.password('New password')],
    confirmPassword: [v.required('Confirm new password'), v.matches('newPassword', 'Passwords do not match.')],
  };

  const clearFieldError = (field: string) => {
    setFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  };

  useEffect(() => {
    let active = true;
    getPasswordChangeSession()
      .then((storedSession) => {
        if (!active) return;
        setSession(storedSession);
        if (!storedSession) {
          setError('Your password change session is missing or expired. Please sign in again.');
        }
        setReady(true);
      })
      .catch(() => {
        if (!active) return;
        setError('Unable to restore your password change session. Please sign in again.');
        setReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const authForPortal = (portal: PasswordChangePortal) =>
    portal === 'teacher' ? teacherAuth : portal === 'parent' ? parentAuth : studentAuth;

  const clearOtherSessions = async (activePortal: PasswordChangePortal) => {
    await Promise.all([
      activePortal !== 'teacher' ? teacherAuth.signOut() : Promise.resolve(),
      activePortal !== 'parent' ? parentAuth.signOut() : Promise.resolve(),
      activePortal !== 'student' ? studentAuth.signOut() : Promise.resolve(),
    ]);
  };

  const routeAfterChange = (portal: PasswordChangePortal) => {
    router.replace({ pathname: `/${portal}/[section]`, params: { section: 'dashboard' } });
  };

  const handleChangePassword = async () => {
    if (!session) {
      setError('Your password change session is missing or expired. Please sign in again.');
      return;
    }
    const { isValid, errors } = validateForm(
      { currentPassword, newPassword, confirmPassword },
      passwordRules,
    );
    setFieldErrors(errors);
    if (!isValid) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`${API_BASE}/auth/change-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      });
      const result = (await response.json().catch(() => ({}))) as { error?: string; message?: string };
      if (!response.ok) {
        throw new Error(result.error || result.message || 'Unable to change the password.');
      }

      const updatedUser = {
        ...session.user,
        must_change_password: false,
        mustChangePassword: false,
      };
      await clearPasswordChangeSession();
      await authForPortal(session.portal).saveSession({
        token: session.token,
        user: updatedUser,
      } as never);
      await clearOtherSessions(session.portal);
      routeAfterChange(session.portal);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to change the password.');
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
            <Text style={[styles.title, { color: colors.title }]}>Choose a new password</Text>
            <Text style={[styles.subtitle, { color: colors.text }]}>
              For your security, replace the temporary password before opening your dashboard.
            </Text>

            {!ready ? (
              <ActivityIndicator color={colors.accent} style={styles.loader} />
            ) : !session ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => router.replace('/login')}
                style={[styles.submit, { backgroundColor: colors.primary }]}>
                <Text style={styles.submitText}>Back to sign in</Text>
              </Pressable>
            ) : (
              <>
                <Text style={[styles.label, { color: colors.text }]}>Temporary password</Text>
                <TextInput
                  autoComplete="password"
                  editable={!busy}
                  onChangeText={(value) => {
                    setCurrentPassword(value);
                    clearFieldError('currentPassword');
                  }}
                  placeholder="Temporary password"
                  placeholderTextColor={colors.muted}
                  secureTextEntry
                  style={[styles.input, { backgroundColor: colors.field, borderColor: colors.fieldBorder, color: colors.title }]}
                  value={currentPassword}
                />
                {fieldErrors.currentPassword ? (
                  <Text style={[styles.fieldError, { color: colors.error }]}>{fieldErrors.currentPassword}</Text>
                ) : null}
                <Text style={[styles.label, { color: colors.text }]}>New password</Text>
                <TextInput
                  autoComplete="password-new"
                  editable={!busy}
                  onChangeText={(value) => {
                    setNewPassword(value);
                    clearFieldError('newPassword');
                  }}
                  placeholder="NewPassword123!"
                  placeholderTextColor={colors.muted}
                  secureTextEntry
                  style={[styles.input, { backgroundColor: colors.field, borderColor: colors.fieldBorder, color: colors.title }]}
                  value={newPassword}
                />
                {fieldErrors.newPassword ? (
                  <Text style={[styles.fieldError, { color: colors.error }]}>{fieldErrors.newPassword}</Text>
                ) : null}
                <Text style={[styles.label, { color: colors.text }]}>Confirm new password</Text>
                <TextInput
                  autoComplete="password-new"
                  editable={!busy}
                  onChangeText={(value) => {
                    setConfirmPassword(value);
                    clearFieldError('confirmPassword');
                  }}
                  placeholder="Re-enter new password"
                  placeholderTextColor={colors.muted}
                  secureTextEntry
                  style={[styles.input, { backgroundColor: colors.field, borderColor: colors.fieldBorder, color: colors.title }]}
                  value={confirmPassword}
                />
                {fieldErrors.confirmPassword ? (
                  <Text style={[styles.fieldError, { color: colors.error }]}>{fieldErrors.confirmPassword}</Text>
                ) : null}

                {error ? <Text accessibilityRole="alert" style={[styles.error, { color: colors.error }]}>{error}</Text> : null}
                <Pressable
                  accessibilityRole="button"
                  disabled={busy || !currentPassword || !newPassword || !confirmPassword}
                  onPress={handleChangePassword}
                  style={({ pressed }) => [
                    styles.submit,
                    { backgroundColor: colors.primary },
                    (busy || !currentPassword || !newPassword || !confirmPassword) && styles.submitDisabled,
                    pressed && !busy ? { backgroundColor: colors.pressed } : null,
                  ]}>
                  {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.submitText}>Change password</Text>}
                </Pressable>
                <Pressable accessibilityRole="button" onPress={() => router.replace('/login')}>
                  <Text style={[styles.backLink, { color: colors.accent }]}>Back to sign in</Text>
                </Pressable>
              </>
            )}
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
  title: {
    fontSize: 22,
    fontWeight: '800',
    textAlign: 'center',
    marginTop: 18,
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 22,
  },
  loader: {
    marginVertical: 30,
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
  fieldError: {
    fontSize: 12.5,
    lineHeight: 17,
    marginTop: -12,
    marginBottom: 12,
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
