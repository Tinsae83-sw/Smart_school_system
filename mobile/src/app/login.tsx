import { useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import {
  AuthButton,
  AuthError,
  AuthField,
  AuthFieldError,
  AuthInput,
  AuthLabel,
  AuthLink,
  AuthNotice,
  AuthScreen,
} from '@/components/auth-ui';
import { useParentAuth } from '@/contexts/parent-auth';
import { useStudentAuth } from '@/contexts/student-auth';
import { useTeacherAuth } from '@/contexts/teacher-auth';
import { v, validateForm, type ValidationRules } from '@/lib/validation';
import { API_BASE } from '@/lib/teacher-api';
import { setPasswordChangeSession } from '@/lib/password-change-session';

export default function LoginScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ reason?: string | string[] }>();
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
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [dismissedReason, setDismissedReason] = useState<string | null>(null);
  const reason = Array.isArray(params.reason) ? params.reason[0] : params.reason;
  const notice =
    reason && reason !== dismissedReason
      ? reason === 'logged-out'
        ? 'You have been logged out. Please sign in again.'
        : reason === 'expired'
          ? 'Your session ended or expired. Please sign in again.'
          : ''
      : '';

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

  const signInRules: ValidationRules = {
    email: [v.required('Email'), v.email('Email')],
    password: [v.required('Password')],
  };

  const otpRules: ValidationRules = {
    otp: [v.required('Verification code'), v.pattern(/^\d{6}$/, 'Enter the 6-digit verification code.')],
  };

  const clearFieldError = (field: string) => {
    setFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  };

  const handleSignIn = async () => {
    if (busy) return;
    const { isValid, errors } = validateForm({ email, password }, signInRules);
    setFieldErrors(errors);
    if (!isValid) return;
    setBusy(true);
    setError('');
    setDismissedReason(reason ?? '');
    try {
      const response = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const result = (await response.json().catch(() => ({}))) as LoginResult;
      if (!response.ok) {
        throw new Error(result.error || result.message || 'Login failed. Please try again.');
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
    if (busy) return;
    const { isValid, errors } = validateForm({ otp }, otpRules);
    setFieldErrors(errors);
    if (!isValid) return;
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
    <AuthScreen
      title={requiresOtp ? 'Verify code' : 'Sign in'}
      subtitle={
        requiresOtp
          ? 'Enter the verification code to continue.'
          : 'Access your dashboard, grades, attendance, and more.'
      }>
      {notice ? <AuthNotice>{notice}</AuthNotice> : null}
      {!requiresOtp ? (
        <>
          <AuthField>
            <AuthLabel>Email</AuthLabel>
            <AuthInput
              autoCapitalize="none"
              autoComplete="email"
              autoCorrect={false}
              editable={!busy}
              keyboardType="email-address"
              onChangeText={(value) => {
                setEmail(value);
                clearFieldError('email');
              }}
              onSubmitEditing={() => void handleSignIn()}
              placeholder="your@email.com"
              returnKeyType="next"
              textContentType="emailAddress"
              value={email}
            />
            {fieldErrors.email ? <AuthFieldError>{fieldErrors.email}</AuthFieldError> : null}
          </AuthField>
          <AuthField>
            <View style={styles.passwordHeader}>
              <AuthLabel>Password</AuthLabel>
              <AuthLink label="Forgot password?" onPress={() => router.push('/forgot-password')} />
            </View>
            <AuthInput
              autoCapitalize="none"
              autoComplete="current-password"
              autoCorrect={false}
              editable={!busy}
              onChangeText={(value) => {
                setPassword(value);
                clearFieldError('password');
              }}
              onSubmitEditing={() => void handleSignIn()}
              placeholder="Password123!"
              returnKeyType="go"
              secureTextEntry
              textContentType="password"
              value={password}
            />
            {fieldErrors.password ? <AuthFieldError>{fieldErrors.password}</AuthFieldError> : null}
          </AuthField>
        </>
      ) : (
        <AuthField>
          <AuthLabel>Verification code</AuthLabel>
          <AuthInput
            autoCapitalize="none"
            autoComplete="one-time-code"
            autoCorrect={false}
            editable={!busy}
            keyboardType="number-pad"
            onChangeText={(value) => {
              setOtp(value);
              clearFieldError('otp');
            }}
            onSubmitEditing={() => void handleVerifyOtp()}
            placeholder="6-digit code"
            returnKeyType="go"
            textContentType="oneTimeCode"
            value={otp}
          />
          {fieldErrors.otp ? <AuthFieldError>{fieldErrors.otp}</AuthFieldError> : null}
        </AuthField>
      )}
      {error ? <AuthError>{error}</AuthError> : null}
      <AuthButton
        disabled={busy || !email.trim() || (requiresOtp ? !otp.trim() : !password)}
        label={busy ? (requiresOtp ? 'Verifying...' : 'Signing in...') : requiresOtp ? 'Verify code' : 'Sign in'}
        onPress={requiresOtp ? handleVerifyOtp : handleSignIn}
      />
      {requiresOtp ? (
        <AuthLink
          label="Back to sign in"
          onPress={() => {
            setRequiresOtp(false);
            setError('');
          }}
          style={styles.centeredLink}
          textStyle={styles.centeredLinkText}
        />
      ) : null}
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  passwordHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  centeredLink: {
    marginTop: 24,
    alignSelf: 'center',
  },
  centeredLinkText: {
    textAlign: 'center',
  },
});
