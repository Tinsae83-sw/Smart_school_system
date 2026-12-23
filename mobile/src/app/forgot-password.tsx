import { useState } from 'react';
import { useRouter } from 'expo-router';
import { StyleSheet } from 'react-native';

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
import { v, validateForm, type ValidationRules } from '@/lib/validation';
import { API_BASE } from '@/lib/teacher-api';

const emailRules: ValidationRules = {
  email: [v.required('Email'), v.email('Email')],
};

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const handleSubmit = async () => {
    if (busy) return;
    const { isValid, errors } = validateForm({ email }, emailRules);
    setFieldErrors(errors);
    if (!isValid) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const response = await fetch(`${API_BASE}/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      const result = (await response.json().catch(() => ({}))) as {
        error?: string;
        message?: string;
      };
      if (!response.ok) {
        throw new Error(result.error || 'Unable to send the temporary password. Please try again.');
      }
      setMessage(
        result.message ||
          'If an active account exists for that email, a temporary password has been sent.',
      );
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Network error. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthScreen
      title="Forgot password"
      subtitle="Enter your account email and we will send a temporary password if the account is active. You will be asked to choose a new password after signing in.">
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
            setFieldErrors((current) => {
              if (!current.email) return current;
              const next = { ...current };
              delete next.email;
              return next;
            });
          }}
          onSubmitEditing={() => void handleSubmit()}
          placeholder="your@email.com"
          returnKeyType="go"
          textContentType="emailAddress"
          value={email}
        />
        {fieldErrors.email ? <AuthFieldError>{fieldErrors.email}</AuthFieldError> : null}
      </AuthField>
      {error ? <AuthError>{error}</AuthError> : null}
      {message ? <AuthNotice>{message}</AuthNotice> : null}
      <AuthButton
        disabled={busy || !email.trim()}
        label={busy ? 'Sending...' : 'Send temporary password'}
        onPress={handleSubmit}
      />
      <AuthLink
        label="Back to sign in"
        onPress={() => router.replace('/login')}
        style={styles.centeredLink}
        textStyle={styles.centeredLinkText}
      />
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  centeredLink: {
    marginTop: 24,
    alignSelf: 'center',
  },
  centeredLinkText: {
    textAlign: 'center',
  },
});
