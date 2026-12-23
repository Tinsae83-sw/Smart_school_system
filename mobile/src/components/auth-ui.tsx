import { useState, type PropsWithChildren } from 'react';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextStyle,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuthTheme } from '@/lib/auth-theme';

export function AuthScreen({
  title,
  subtitle,
  children,
}: PropsWithChildren<{ title: string; subtitle: string }>) {
  const colors = useAuthTheme();

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.page }]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled">
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.header}>
              <LinearGradient
                colors={['#1B2A4A', '#0A363A']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[styles.logoFrame, { shadowColor: colors.heading }]}>
                <Image
                  source={require('../../assets/images/school-logo.jpg')}
                  contentFit="cover"
                  style={styles.logo}
                  accessibilityLabel="Yekatit 25/67 School logo"
                />
              </LinearGradient>
              <Text style={[styles.schoolName, { color: colors.brand }]}>
                Yekatit 25/67 Secondary School
              </Text>
              <Text style={[styles.title, { color: colors.heading }]}>{title}</Text>
              <Text style={[styles.subtitle, { color: colors.muted }]}>{subtitle}</Text>
            </View>
            {children}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function AuthField({ children }: PropsWithChildren) {
  return <View style={styles.field}>{children}</View>;
}

export function AuthLabel({ children }: PropsWithChildren) {
  const colors = useAuthTheme();
  return <Text style={[styles.label, { color: colors.label }]}>{children}</Text>;
}

export function AuthInput({
  style,
  onFocus,
  onBlur,
  ...props
}: TextInputProps) {
  const colors = useAuthTheme();
  const [focused, setFocused] = useState(false);

  return (
    <TextInput
      {...props}
      onBlur={(event) => {
        setFocused(false);
        onBlur?.(event);
      }}
      onFocus={(event) => {
        setFocused(true);
        onFocus?.(event);
      }}
      placeholderTextColor={colors.muted}
      style={[
        styles.input,
        {
          backgroundColor: colors.field,
          borderColor: focused ? '#0F5257' : colors.fieldBorder,
          color: colors.heading,
        },
        style,
      ]}
    />
  );
}

export function AuthFieldError({ children }: PropsWithChildren) {
  const colors = useAuthTheme();
  return (
    <Text accessibilityRole="alert" style={[styles.fieldError, { color: colors.error }]}>
      {children}
    </Text>
  );
}

export function AuthNotice({ children }: PropsWithChildren) {
  const colors = useAuthTheme();
  return (
    <View
      style={[
        styles.notice,
        {
          backgroundColor: colors.noticeBackground,
          borderColor: colors.noticeBorder,
        },
      ]}>
      <Text style={[styles.noticeText, { color: colors.noticeText }]}>{children}</Text>
    </View>
  );
}

export function AuthError({ children }: PropsWithChildren) {
  const colors = useAuthTheme();
  return (
    <Text accessibilityRole="alert" style={[styles.error, { color: colors.error }]}>
      {children}
    </Text>
  );
}

export function AuthButton({
  label,
  disabled = false,
  onPress,
}: {
  label: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  const colors = useAuthTheme();

  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.submit,
        { backgroundColor: disabled ? colors.disabled : colors.primary },
        pressed && !disabled ? { backgroundColor: colors.pressed } : null,
      ]}>
      <Text style={styles.submitText}>{label}</Text>
    </Pressable>
  );
}

export function AuthLink({
  label,
  onPress,
  style,
  textStyle,
}: {
  label: string;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}) {
  const colors = useAuthTheme();

  return (
    <Pressable
      accessibilityRole="button"
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => [style, pressed ? styles.linkPressed : null]}>
      <Text style={[styles.link, { color: colors.link }, textStyle]}>{label}</Text>
    </Pressable>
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
    paddingHorizontal: 24,
    paddingVertical: 48,
  },
  card: {
    width: '100%',
    maxWidth: 448,
    borderRadius: 24,
    padding: 32,
    borderWidth: 1,
    shadowColor: '#1B2A4A',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.16,
    shadowRadius: 28,
    elevation: 10,
  },
  header: {
    alignItems: 'center',
    marginBottom: 32,
  },
  logoFrame: {
    width: 64,
    height: 64,
    borderRadius: 16,
    marginBottom: 16,
    overflow: 'hidden',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 6,
  },
  logo: {
    width: '100%',
    height: '100%',
  },
  schoolName: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
    letterSpacing: 4.2,
    textAlign: 'center',
    textTransform: 'uppercase',
  },
  title: {
    marginTop: 16,
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '700',
    textAlign: 'center',
  },
  subtitle: {
    marginTop: 8,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  field: {
    marginBottom: 24,
  },
  label: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
  },
  input: {
    minHeight: 50,
    marginTop: 8,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
  },
  fieldError: {
    fontSize: 12.5,
    lineHeight: 17,
    marginTop: 6,
  },
  notice: {
    marginBottom: 24,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  noticeText: {
    fontSize: 14,
    lineHeight: 20,
  },
  error: {
    marginBottom: 24,
    fontSize: 14,
    lineHeight: 20,
  },
  submit: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  submitText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  link: {
    fontSize: 14,
    fontWeight: '500',
  },
  linkPressed: {
    opacity: 0.7,
  },
});
