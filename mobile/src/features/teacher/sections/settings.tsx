import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  Avatar,
  Button,
  Card,
  Chips,
  Field,
  Icon,
  ListRow,
  SectionHeader,
  TText,
} from '@/components/student/ui';

import type { SectionProps } from '../context';
import { commonIcons } from '../icons';
import { v, validateForm, type ValidationRules } from '@/lib/validation';
import { ListCard, ToggleRow, useStudentTheme } from '../ui';
import { useMobileT } from '@/lib/use-mobile-translate';

type SettingsTab = 'account' | 'notifications' | 'security' | 'appearance';

const TIMEZONES = [
  { id: 'UTC', label: 'UTC (Coordinated Universal Time)' },
  { id: 'Africa/Addis_Ababa', label: 'Africa/Addis_Ababa (EAT)' },
  { id: 'America/New_York', label: 'America/New_York (EST)' },
  { id: 'America/Los_Angeles', label: 'America/Los_Angeles (PST)' },
  { id: 'Europe/London', label: 'Europe/London (GMT)' },
  { id: 'Asia/Dubai', label: 'Asia/Dubai (GST)' },
];

const LANGUAGES = [
  { id: 'en', label: 'English' },
  { id: 'am', label: 'አማርኛ (Amharic)' },
  { id: 'or', label: 'Afaan Oromoo (Oromo)' },
  { id: 'ti', label: 'ትግርኛ (Tigrinya)' },
];

const THEMES = [
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
  { id: 'system', label: 'System Default' },
];

const SECURITY_TIPS = [
  'Use a strong password with at least 8 characters, including numbers and symbols',
  "Don't share your password with anyone",
  'Change your password regularly',
];

export function SettingsSection({ ctx }: SectionProps) {
  const { colors, mode, toggleTheme } = useStudentTheme();
  const t = useMobileT();
  const [tab, setTab] = useState<SettingsTab>('account');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [timezone, setTimezone] = useState('UTC');
  const [language, setLanguage] = useState('en');
  const [themeChoice, setThemeChoice] = useState('light');
  const [accountErrors, setAccountErrors] = useState<Record<string, string>>({});
  const [passwordErrors, setPasswordErrors] = useState<Record<string, string>>({});

  const data = ctx.data;

  useEffect(() => {
    if (!data) return;
    queueMicrotask(() => {
      setTimezone(String(data.timezone || 'UTC'));
      setLanguage(String(data.language || 'en'));
      setThemeChoice(String(data.theme || 'light'));
    });
  }, [data]);

  const fieldValue = (key: string, fallback: unknown) =>
    ctx.form[key] !== undefined ? ctx.form[key] : String(fallback ?? '');

  const profileName = fieldValue('profile_name', ctx.profile?.full_name);
  const profileEmail = fieldValue('profile_email', ctx.profile?.email);
  const profilePhone = fieldValue('profile_phone', ctx.profile?.phone_number);
  const profileQualification = fieldValue('profile_qualification', ctx.profile?.qualification);

  const clearError = (setter: Dispatch<SetStateAction<Record<string, string>>>, key: string) => {
    setter((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  const saveAccount = () => {
    const rules: ValidationRules = {
      name: [v.required('Full name'), v.name('Full name'), v.maxLength(120, 'Full name')],
      email: [v.required('Email'), v.email('Email address'), v.maxLength(120, 'Email address')],
      phone: [v.phone('Phone number')],
      qualification: [v.maxLength(150, 'Qualification')],
    };
    const { isValid, errors } = validateForm(
      { name: profileName, email: profileEmail, phone: profilePhone, qualification: profileQualification },
      rules
    );
    setAccountErrors(errors);
    if (!isValid) return;
    return ctx.saveAction(async () => {
      await ctx.request('/teacher/profile', 'PUT', {
        qualification: profileQualification,
      });
    }, 'Account settings updated successfully!');
  };

  const saveNotifications = () =>
    ctx.saveAction(async () => {
      await ctx.request('/teacher/settings', 'PUT', {
        notification_preferences: ctx.preferences,
      });
    }, 'Notification preferences updated!');

  const savePassword = () => {
    const rules: ValidationRules = {
      current: [v.currentPassword('Current password')],
      next: [v.required('New password'), v.minLength(6, 'New password'), v.maxLength(100, 'New password')],
      confirm: [v.required('Confirm new password'), v.matches('next', 'Passwords do not match.')],
    };
    const { isValid, errors } = validateForm(
      { current: currentPassword, next: newPassword, confirm: confirmPassword },
      rules
    );
    setPasswordErrors(errors);
    if (!isValid) return;
    return ctx.saveAction(async () => {
      await ctx.request('/teacher/change-password', 'POST', {
        current_password: currentPassword,
        new_password: newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordErrors({});
    }, 'Password changed successfully!');
  };

  const saveAppearance = () =>
    ctx.saveAction(async () => {
      await ctx.request('/teacher/settings', 'PUT', {
        timezone,
        language,
        theme: themeChoice,
      });
      // Mobile theme only supports light/dark overrides; 'system' is stored server-side.
      if (themeChoice === 'dark' && mode !== 'dark') toggleTheme();
      if (themeChoice === 'light' && mode === 'dark') toggleTheme();
    }, 'Appearance settings saved!');

  const teacherName = String(ctx.profile?.full_name || ctx.profile?.user?.full_name || 'Teacher');

  return (
    <View>
      <SectionHeader title="Settings" subtitle="Manage your account preferences and security" />

      <Chips
        options={[
          { id: 'account', label: 'Account' },
          { id: 'notifications', label: 'Notifications' },
          { id: 'security', label: 'Security' },
          { id: 'appearance', label: 'Appearance' },
        ]}
        selected={tab}
        onSelect={(id) => setTab(id as SettingsTab)}
      />

      {tab === 'account' ? (
        <Card>
          <SectionHeader title="Account Information" subtitle="Update your personal details" />
          <TText style={{ color: colors.muted, fontSize: 12.5, lineHeight: 18, marginBottom: 14 }}>
            {t('Contact the system administrator to change this information.')}
          </TText>
          <View style={styles.profileRow}>
            <Avatar name={teacherName} size={56} />
            <View style={{ flex: 1 }}>
              <TText style={{ color: colors.text, fontSize: 15, fontWeight: '800' }} numberOfLines={1}>
                {teacherName}
              </TText>
              <TText style={{ color: colors.muted, fontSize: 12, marginTop: 2 }} numberOfLines={1}>
                {String(ctx.profile?.email || ctx.profile?.user?.email || '')}
              </TText>
              <TText style={{ color: colors.muted, fontSize: 11.5, marginTop: 2 }}>
                {String(ctx.profile?.department || ctx.profile?.role || 'TEACHER')}
              </TText>
            </View>
          </View>
          <Field
            label="Full Name"
            value={profileName}
            onChangeText={(value) => {
              ctx.setField('profile_name', value);
              clearError(setAccountErrors, 'name');
            }}
            error={accountErrors.name}
            editable={false}
          />
          <Field
            label="Email Address"
            value={profileEmail}
            onChangeText={(value) => {
              ctx.setField('profile_email', value);
              clearError(setAccountErrors, 'email');
            }}
            keyboardType="email-address"
            error={accountErrors.email}
            editable={false}
          />
          <Field
            label="Phone Number"
            value={profilePhone}
            onChangeText={(value) => {
              ctx.setField('profile_phone', value);
              clearError(setAccountErrors, 'phone');
            }}
            keyboardType="phone-pad"
            error={accountErrors.phone}
            editable={false}
          />
          <Field
            label="Qualification"
            value={profileQualification}
            onChangeText={(value) => {
              ctx.setField('profile_qualification', value);
              clearError(setAccountErrors, 'qualification');
            }}
            error={accountErrors.qualification}
          />
          <Button
            label={ctx.saving ? 'Saving...' : 'Save Changes'}
            onPress={() => void saveAccount()}
            disabled={ctx.saving}
            loading={ctx.saving}
            icon={commonIcons.save}
          />
        </Card>
      ) : null}

      {tab === 'notifications' ? (
        <Card>
          <SectionHeader title="Notification Preferences" subtitle="Choose how you want to be notified" />
          <ToggleRow
            label="Email Notifications"
            description="Receive notifications via email"
            value={ctx.preferences.email_notifications}
            onValueChange={(value) => ctx.setPreferences({ ...ctx.preferences, email_notifications: value })}
          />
          <ToggleRow
            label="Assignment Reminders"
            description="Get reminded about upcoming deadlines"
            value={ctx.preferences.assignment_reminders}
            onValueChange={(value) => ctx.setPreferences({ ...ctx.preferences, assignment_reminders: value })}
          />
          <ToggleRow
            label="Grade Notifications"
            description="Notify when grades are posted"
            value={ctx.preferences.grade_notifications}
            onValueChange={(value) => ctx.setPreferences({ ...ctx.preferences, grade_notifications: value })}
          />
          <ToggleRow
            label="Attendance Alerts"
            description="Alerts for attendance issues"
            value={ctx.preferences.attendance_alerts}
            onValueChange={(value) => ctx.setPreferences({ ...ctx.preferences, attendance_alerts: value })}
          />
          <Button
            label={ctx.saving ? 'Saving...' : 'Save Preferences'}
            onPress={() => void saveNotifications()}
            disabled={ctx.saving}
            loading={ctx.saving}
            icon={commonIcons.bell}
            style={{ marginTop: 14 }}
          />
        </Card>
      ) : null}

      {tab === 'security' ? (
        <Card>
          <SectionHeader title="Security Settings" subtitle="Manage your password and security" />
          <Field
            label="Current Password"
            value={currentPassword}
            onChangeText={(value) => {
              setCurrentPassword(value);
              clearError(setPasswordErrors, 'current');
            }}
            secureTextEntry
            error={passwordErrors.current}
          />
          <Field
            label="New Password"
            value={newPassword}
            onChangeText={(value) => {
              setNewPassword(value);
              clearError(setPasswordErrors, 'next');
              clearError(setPasswordErrors, 'confirm');
            }}
            secureTextEntry
            error={passwordErrors.next}
          />
          <Field
            label="Confirm New Password"
            value={confirmPassword}
            onChangeText={(value) => {
              setConfirmPassword(value);
              clearError(setPasswordErrors, 'confirm');
            }}
            secureTextEntry
            error={passwordErrors.confirm}
          />
          <Button
            label={ctx.saving ? 'Changing...' : 'Update Password'}
            onPress={() => void savePassword()}
            disabled={ctx.saving}
            loading={ctx.saving}
            icon={commonIcons.lock}
          />
          <View style={[styles.tips, { borderTopColor: colors.border }]}>
            <TText style={{ color: colors.text, fontSize: 14, fontWeight: '700', marginBottom: 10 }}>
              Security Tips
            </TText>
            {SECURITY_TIPS.map((tip) => (
              <View key={tip} style={styles.tipRow}>
                <Icon {...commonIcons.check} size={14} color={colors.success} />
                <TText style={{ color: colors.muted, fontSize: 12.5, flex: 1, lineHeight: 18 }}>{tip}</TText>
              </View>
            ))}
          </View>
        </Card>
      ) : null}

      {tab === 'appearance' ? (
        <Card>
          <SectionHeader title="Appearance Settings" subtitle="Customize your interface" />
          <TText style={{ color: colors.text, fontSize: 12.5, fontWeight: '700', marginBottom: 8 }}>Timezone</TText>
          <View style={styles.chipWrap}>
            {TIMEZONES.map((item) => (
              <ChipOption
                key={item.id}
                label={item.label}
                selected={timezone === item.id}
                onPress={() => setTimezone(item.id)}
              />
            ))}
          </View>
          <TText style={{ color: colors.text, fontSize: 12.5, fontWeight: '700', marginBottom: 8 }}>Language</TText>
          <View style={styles.chipWrap}>
            {LANGUAGES.map((item) => (
              <ChipOption
                key={item.id}
                label={item.label}
                selected={language === item.id}
                onPress={() => setLanguage(item.id)}
              />
            ))}
          </View>
          <TText style={{ color: colors.text, fontSize: 12.5, fontWeight: '700', marginBottom: 8 }}>Theme</TText>
          <View style={styles.chipWrap}>
            {THEMES.map((item) => (
              <ChipOption
                key={item.id}
                label={item.label}
                selected={themeChoice === item.id}
                onPress={() => setThemeChoice(item.id)}
                icon={
                  item.id === 'dark'
                    ? commonIcons.moon
                    : item.id === 'light'
                      ? commonIcons.sun
                      : undefined
                }
              />
            ))}
          </View>
          <Button
            label={ctx.saving ? 'Saving...' : 'Save Appearance'}
            onPress={() => void saveAppearance()}
            disabled={ctx.saving}
            loading={ctx.saving}
            icon={commonIcons.sparkles}
          />
        </Card>
      ) : null}

      {/* Account actions */}
      <ListCard>
        <ListRow
          title="Sign out"
          subtitle="End your teacher session on this device"
          icon={commonIcons.logout}
          iconTint="danger"
          onPress={() => void ctx.signOutTeacher()}
        />
      </ListCard>
    </View>
  );
}

function ChipOption({
  label,
  selected,
  onPress,
  icon,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  icon?: { ios: string; android: string };
}) {
  return (
    <Button
      label={label}
      variant={selected ? 'primary' : 'secondary'}
      onPress={onPress}
      icon={icon}
      style={styles.chipButton}
      labelStyle={{ fontSize: 12 }}
    />
  );
}

const styles = StyleSheet.create({
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  tips: {
    marginTop: 22,
    paddingTop: 18,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  tipRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 8,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
  },
  chipButton: {
    minHeight: 38,
    paddingHorizontal: 14,
    borderRadius: 999,
  },
});
