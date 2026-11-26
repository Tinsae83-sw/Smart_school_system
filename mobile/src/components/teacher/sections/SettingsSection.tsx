import { Switch, Text, View } from 'react-native';

import type { SectionProps } from '@/features/teacher/context';

import { teacherStyles as styles } from '../styles';
import { Field, Panel, PrimaryButton } from '../ui';

export function SettingsSection({ ctx }: SectionProps) {
  return (
    <>
      <Panel>
        <Text style={styles.panelTitle}>Notification preferences</Text>
        {(
          [
            ['email_notifications', 'Email notifications'],
            ['assignment_reminders', 'Assignment reminders'],
            ['grade_notifications', 'Grade notifications'],
            ['attendance_alerts', 'Attendance alerts'],
          ] as const
        ).map(([key, label]) => (
          <View key={key} style={styles.switchRow}>
            <Text style={[styles.rowTitle, styles.flex]}>{label}</Text>
            <Switch
              value={ctx.preferences[key]}
              onValueChange={(value) => ctx.setPreferences((current) => ({ ...current, [key]: value }))}
              trackColor={{ true: '#0F5257' }}
            />
          </View>
        ))}
        <PrimaryButton
          label={ctx.saving ? 'Saving…' : 'Save notification settings'}
          disabled={ctx.saving}
          onPress={() =>
            void ctx.saveAction(
              () => ctx.request('/teacher/settings', 'PUT', { notification_preferences: ctx.preferences }).then(() => undefined),
              'Notification settings saved.',
            )
          }
        />
      </Panel>
      <Panel>
        <Text style={styles.panelTitle}>Appearance and language</Text>
        <Field label="Theme (light, dark, system)" value={ctx.form.settings_theme || String(ctx.data?.theme || 'light')} onChangeText={(value) => ctx.setField('settings_theme', value)} />
        <Field label="Language (en, am)" value={ctx.form.settings_language || String(ctx.data?.language || 'en')} onChangeText={(value) => ctx.setField('settings_language', value)} />
        <Field label="Timezone" value={ctx.form.settings_timezone || String(ctx.data?.timezone || 'UTC')} onChangeText={(value) => ctx.setField('settings_timezone', value)} />
        <PrimaryButton
          label="Save appearance"
          secondary
          disabled={ctx.saving}
          onPress={() =>
            void ctx.saveAction(
              () => ctx.request('/teacher/settings', 'PUT', {
                theme: ctx.form.settings_theme || ctx.data?.theme || 'light',
                language: ctx.form.settings_language || ctx.data?.language || 'en',
                timezone: ctx.form.settings_timezone || ctx.data?.timezone || 'UTC',
              }).then(() => undefined),
              'Appearance settings saved.',
            )
          }
        />
      </Panel>
    </>
  );
}
