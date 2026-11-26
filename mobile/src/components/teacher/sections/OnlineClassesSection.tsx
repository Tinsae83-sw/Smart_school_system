import { Text, View } from 'react-native';

import type { SectionProps } from '@/features/teacher/context';
import { displayValue } from '@/features/teacher/shared';

import { ClassPicker } from '../ClassPicker';
import { teacherStyles as styles } from '../styles';
import { Empty, Field, Panel, PrimaryButton } from '../ui';

export function OnlineClassesSection({ ctx }: SectionProps) {
  return (
    <>
      <ClassPicker ctx={ctx} />
      <Panel>
        <Text style={styles.panelTitle}>Schedule an online class</Text>
        <Field label="Title" value={ctx.form.online_title || ''} onChangeText={(value) => ctx.setField('online_title', value)} />
        <Field label="Meeting link" value={ctx.form.online_link || ''} onChangeText={(value) => ctx.setField('online_link', value)} placeholder="https://meet.google.com/..." />
        <Field label="Date (YYYY-MM-DD)" value={ctx.form.online_date || ''} onChangeText={(value) => ctx.setField('online_date', value)} />
        <Field label="Time (HH:MM)" value={ctx.form.online_time || ''} onChangeText={(value) => ctx.setField('online_time', value)} />
        <Field label="Duration in minutes" value={ctx.form.online_duration || '60'} onChangeText={(value) => ctx.setField('online_duration', value)} keyboardType="numeric" />
        <Field label="Description and agenda" value={ctx.form.online_description || ''} onChangeText={(value) => ctx.setField('online_description', value)} multiline />
        <PrimaryButton
          label={ctx.saving ? 'Scheduling…' : 'Schedule class'}
          disabled={ctx.saving || !ctx.selectedClassSubjectId || !ctx.form.online_title?.trim()}
          onPress={() =>
            void ctx.saveAction(async () => {
              if (!/^https?:\/\//i.test(ctx.form.online_link || '')) throw new Error('Enter a valid http or https meeting link.');
              await ctx.request('/teacher/online-classes', 'POST', {
                class_subject_id: ctx.selectedClassSubjectId,
                title: ctx.form.online_title.trim(),
                platform: 'custom',
                meeting_link: ctx.form.online_link,
                scheduled_date: ctx.form.online_date,
                scheduled_time: ctx.form.online_time,
                duration_minutes: Number(ctx.form.online_duration || 60),
                description: ctx.form.online_description || '',
              });
              ctx.setForm((current) => ({ ...current, online_title: '', online_link: '' }));
            }, 'Online class scheduled.')
          }
        />
      </Panel>
      <Panel>
        <Text style={styles.panelTitle}>Scheduled sessions</Text>
        {ctx.records.length ? ctx.records.map((item) => (
          <View key={item.online_class_id} style={styles.listCard}>
            <View style={styles.rowBetween}>
              <Text style={[styles.rowTitle, styles.flex]}>{displayValue(item.title)}</Text>
              <Text style={styles.badge}>{displayValue(item.status)}</Text>
            </View>
            <Text style={styles.muted}>{displayValue(item.scheduled_date)} · {displayValue(item.scheduled_time)}</Text>
            {item.meeting_link ? <Text style={styles.bodyText}>{displayValue(item.meeting_link)}</Text> : null}
            <View style={styles.buttonRow}>
              {item.status !== 'LIVE' && item.status !== 'ENDED' ? (
                <PrimaryButton label="Start" onPress={() =>
                  void ctx.saveAction(
                    () => ctx.request(`/teacher/online-classes/${item.online_class_id}/start`, 'POST', {
                      meeting_link: item.meeting_link,
                      meeting_password: '',
                    }).then(() => undefined),
                    'Online class started.',
                  )
                } />
              ) : null}
              {item.status === 'LIVE' ? (
                <PrimaryButton label="End class" secondary onPress={() =>
                  void ctx.saveAction(
                    () => ctx.request(`/teacher/online-classes/${item.online_class_id}/end`, 'POST', {}).then(() => undefined),
                    'Online class ended.',
                  )
                } />
              ) : null}
            </View>
          </View>
        )) : <Empty text="No online classes are scheduled." />}
      </Panel>
    </>
  );
}
