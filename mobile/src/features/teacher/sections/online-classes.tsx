import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { Badge, Button, EmptyState, Field, SectionHeader, StatusBadge, TText } from '@/components/student/ui';

import type { SectionProps } from '../context';
import { commonIcons } from '../icons';
import { v, validateForm, type ValidationRules } from '@/lib/validation';
import { classTitle, formatDisplayDateTime, type Row } from '../shared';
import { ChoiceChip, InfoRow, ListCard, useStudentTheme } from '../ui';

const PLATFORMS = [
  { id: 'google-meet', label: 'Google Meet', defaultPrefix: 'https://meet.google.com/' },
  { id: 'zoom', label: 'Zoom Meetings', defaultPrefix: 'https://zoom.us/j/' },
  { id: 'teams', label: 'Microsoft Teams', defaultPrefix: 'https://teams.microsoft.com/l/meetup-join/' },
];

function mockCode() {
  return (
    Math.random().toString(36).substring(2, 6) +
    '-' +
    Math.random().toString(36).substring(2, 6)
  );
}

function cleanDescription(description?: string) {
  return (description || '')
    .replace(/\[Platform:[^\]]+\]/, '')
    .replace(/\[Link:[^\]]+\]/, '')
    .trim();
}

function resolvedLink(cls: Row) {
  const linkMatch = String(cls.description || '').match(/\[Link:\s*([^\]]+)\]/);
  return cls.meeting_link || (linkMatch ? linkMatch[1] : '');
}

function statusOf(cls: Row) {
  return String(cls.status || 'SCHEDULED').toUpperCase();
}

export function OnlineClassesSection({ ctx }: SectionProps) {
  const { colors } = useStudentTheme();
  const [showForm, setShowForm] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [form, setForm] = useState({
    class_subject_id: '',
    title: '',
    platform: 'google-meet',
    meeting_link: '',
    scheduled_datetime: '',
    duration_minutes: '60',
    description: '',
  });

  const sessions = ctx.records;

  function openScheduleForm() {
    const platform = PLATFORMS[0];
    setForm({
      class_subject_id: ctx.classes[0]?.class_subject_id
        ? String(ctx.classes[0].class_subject_id)
        : ctx.selectedClassSubjectId
          ? String(ctx.selectedClassSubjectId)
          : '',
      title: '',
      platform: platform.id,
      meeting_link: `${platform.defaultPrefix}${mockCode()}`,
      scheduled_datetime: '',
      duration_minutes: '60',
      description: '',
    });
    setErrors([]);
    setFieldErrors({});
    setShowForm(true);
  }

  function handlePlatformChange(platformId: string) {
    const found = PLATFORMS.find((item) => item.id === platformId);
    setForm((current) => ({
      ...current,
      platform: platformId,
      meeting_link: found ? `${found.defaultPrefix}${mockCode()}` : current.meeting_link,
    }));
  }

  const scheduleRules: ValidationRules = {
    title: [v.required('Session title'), v.maxLength(200, 'Session title')],
    class_subject_id: [v.required('Class/subject')],
    scheduled_datetime: [
      v.required('Scheduled date and time'),
      v.pattern(/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/, 'Scheduled date and time must be valid (e.g. 2025-01-31T14:30).'),
    ],
    meeting_link: [
      v.required('Meeting link'),
      v.pattern(/^https?:\/\/\S+$/i, 'Meeting link must be a valid URL (starting with http:// or https://).'),
    ],
    duration_minutes: [v.number({ label: 'Duration', min: 5, max: 480, integer: true })],
    description: [v.maxLength(2000, 'Description')],
  };

  function submitSchedule() {
    const { isValid, errors: fieldErrorMap } = validateForm(form, scheduleRules);
    setFieldErrors(fieldErrorMap);

    const nextErrors: string[] = [...Object.values(fieldErrorMap)];
    // Extra rules the generic validators can't express: the value must parse as
    // a real date and the start time must be in the future.
    if (form.scheduled_datetime && !fieldErrorMap.scheduled_datetime) {
      const when = new Date(form.scheduled_datetime);
      if (Number.isNaN(when.getTime())) {
        nextErrors.push('Scheduled date and time must be valid (e.g. 2025-01-31T14:30).');
        setFieldErrors((current) => ({
          ...current,
          scheduled_datetime: 'Scheduled date and time must be valid (e.g. 2025-01-31T14:30).',
        }));
      } else if (when <= new Date()) {
        nextErrors.push('Start time must be in the future.');
        setFieldErrors((current) => ({
          ...current,
          scheduled_datetime: 'Start time must be in the future.',
        }));
      }
    }
    if (nextErrors.length > 0 || !isValid) {
      setErrors(nextErrors);
      return;
    }
    setErrors([]);

    const scheduledDate = new Date(form.scheduled_datetime);
    void ctx.saveAction(async () => {
      await ctx.request('/teacher/online-classes', 'POST', {
        class_subject_id: parseInt(form.class_subject_id, 10),
        title: form.title.trim(),
        description: `${form.description.trim()} [Platform: ${form.platform}] [Link: ${form.meeting_link.trim()}]`,
        scheduled_start: scheduledDate.toISOString(),
        scheduled_date: scheduledDate.toISOString(),
        scheduled_time: scheduledDate.toISOString(),
        duration_minutes: parseInt(form.duration_minutes, 10) || 60,
      });
      setShowForm(false);
    }, 'Online class session scheduled successfully!');
  }

  function startClass(cls: Row) {
    const link = resolvedLink(cls) || 'https://meet.google.com/mock-live-session';
    void ctx.saveAction(async () => {
      await ctx.request(`/teacher/online-classes/${cls.online_class_id}/start`, 'POST', {
        meeting_link: link,
        meeting_password: 'mock-password',
      });
      if (link) void Linking.openURL(link);
    }, 'Online class is now LIVE!');
  }

  function endClass(cls: Row) {
    void ctx.saveAction(async () => {
      await ctx.request(`/teacher/online-classes/${cls.online_class_id}/end`, 'POST', {
        recording_url: 'https://school.mock/recordings/session.mp4',
      });
    }, 'Online class session ended.');
  }

  function openLink(link: string) {
    void Linking.openURL(link).catch(() => ctx.notify('Could not open the meeting link', 'error'));
  }

  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 12 }}>
        <TText style={{ color: colors.muted, fontSize: 12.5, flex: 1, lineHeight: 17 }}>
          Schedule virtual lectures, launch live video rooms, and monitor student attendance
        </TText>
        <Button
          label="Schedule"
          icon={{ ios: 'plus', android: 'add' }}
          onPress={openScheduleForm}
          style={{ minHeight: 40, paddingHorizontal: 14 }}
          labelStyle={{ fontSize: 12.5 }}
        />
      </View>

      {/* Schedule form */}
      {showForm ? (
        <ListCard>
          <SectionHeader title="Schedule Online Lecture" />

          {errors.length > 0 ? (
            <View
              style={{
                borderRadius: 12,
                borderWidth: 1,
                borderColor: colors.dangerBorder,
                backgroundColor: colors.dangerSoft,
                padding: 12,
                marginBottom: 12,
              }}>
              {errors.map((error, index) => (
                <TText key={index} style={{ color: colors.danger, fontSize: 12.5, fontWeight: '600', marginBottom: 2 }}>
                  • {error}
                </TText>
              ))}
            </View>
          ) : null}

          <Field
            label="Session Title *"
            value={form.title}
            onChangeText={(value) => {
              setForm((current) => ({ ...current, title: value }));
              setFieldErrors((current) => {
                if (!current.title) return current;
                const next = { ...current };
                delete next.title;
                return next;
              });
            }}
            placeholder="e.g., Live Q&A: Thermodynamics and Heat Transfer"
            maxLength={200}
            error={fieldErrors.title}
          />

          <TText style={{ color: colors.text, fontSize: 12.5, fontWeight: '700', marginBottom: 7 }}>Class & Subject *</TText>
          <View style={styles.chipWrap}>
            {ctx.classes.map((item) => {
              const id = String(item.class_subject_id);
              return (
                <ChoiceChip
                  key={id}
                  label={classTitle(item)}
                  selected={form.class_subject_id === id}
                  onPress={() => {
                    setForm((current) => ({ ...current, class_subject_id: id }));
                    setFieldErrors((current) => {
                      if (!current.class_subject_id) return current;
                      const next = { ...current };
                      delete next.class_subject_id;
                      return next;
                    });
                  }}
                />
              );
            })}
          </View>
          {fieldErrors.class_subject_id ? (
            <TText style={{ color: colors.danger, fontSize: 11.5, marginTop: -8, marginBottom: 10 }}>
              {fieldErrors.class_subject_id}
            </TText>
          ) : null}

          <TText style={{ color: colors.text, fontSize: 12.5, fontWeight: '700', marginBottom: 7 }}>Video Platform</TText>
          <View style={styles.chipWrap}>
            {PLATFORMS.map((platform) => (
              <ChoiceChip
                key={platform.id}
                label={platform.label}
                selected={form.platform === platform.id}
                onPress={() => handlePlatformChange(platform.id)}
              />
            ))}
          </View>

          <Field
            label="Meeting Link *"
            value={form.meeting_link}
            onChangeText={(value) => {
              setForm((current) => ({ ...current, meeting_link: value }));
              setFieldErrors((current) => {
                if (!current.meeting_link) return current;
                const next = { ...current };
                delete next.meeting_link;
                return next;
              });
            }}
            placeholder="https://meet.google.com/xyz-abc-def"
            error={fieldErrors.meeting_link}
          />

          <Field
            label="Date & Start Time *"
            value={form.scheduled_datetime}
            onChangeText={(value) => {
              setForm((current) => ({ ...current, scheduled_datetime: value }));
              setFieldErrors((current) => {
                if (!current.scheduled_datetime) return current;
                const next = { ...current };
                delete next.scheduled_datetime;
                return next;
              });
            }}
            placeholder="YYYY-MM-DDTHH:mm (e.g. 2025-01-31T14:30)"
            error={fieldErrors.scheduled_datetime}
          />

          <Field
            label="Duration (Minutes)"
            value={form.duration_minutes}
            onChangeText={(value) => {
              setForm((current) => ({ ...current, duration_minutes: value }));
              setFieldErrors((current) => {
                if (!current.duration_minutes) return current;
                const next = { ...current };
                delete next.duration_minutes;
                return next;
              });
            }}
            placeholder="60"
            keyboardType="numeric"
            error={fieldErrors.duration_minutes}
          />

          <Field
            label="Session Description & Agenda"
            value={form.description}
            onChangeText={(value) => {
              setForm((current) => ({ ...current, description: value }));
              setFieldErrors((current) => {
                if (!current.description) return current;
                const next = { ...current };
                delete next.description;
                return next;
              });
            }}
            placeholder="Outline topics covered, prerequisites, or preparation notes..."
            multiline
            maxLength={2000}
            error={fieldErrors.description}
          />

          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
            <Button label="Cancel" variant="ghost" onPress={() => setShowForm(false)} style={{ flex: 1 }} />
            <Button
              label={ctx.saving ? 'Scheduling...' : 'Schedule Session'}
              onPress={submitSchedule}
              disabled={ctx.saving}
              loading={ctx.saving}
              style={{ flex: 1 }}
            />
          </View>
        </ListCard>
      ) : null}

      {/* Sessions list */}
      {sessions.length === 0 ? (
        <ListCard padded={false}>
          <EmptyState
            icon={{ ios: 'video', android: 'videocam' }}
            title="No Online Classes Scheduled"
            message="Host distance learning lectures via Google Meet, Zoom, or Microsoft Teams."
          />
          <View style={{ alignItems: 'center', paddingBottom: 18 }}>
            <Button
              label="Schedule a Class"
              onPress={openScheduleForm}
              style={{ minHeight: 42, paddingHorizontal: 20 }}
              labelStyle={{ fontSize: 13 }}
            />
          </View>
        </ListCard>
      ) : (
        sessions.map((cls) => {
          const status = statusOf(cls);
          const isLive = status === 'IN_PROGRESS';
          const isEnded = status === 'COMPLETED';
          const link = resolvedLink(cls);
          const description = cleanDescription(cls.description);
          const subject = cls.class_subject;

          return (
            <ListCard
              key={cls.online_class_id}
              style={isLive ? { borderColor: colors.successBorder, borderWidth: 1.5 } : undefined}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}>
                <Badge tone="primary">
                  {subject?.school_class?.class_name || 'Class'} — {subject?.subject?.subject_name || 'Subject'}
                </Badge>
                <StatusBadge value={isLive ? 'LIVE NOW' : isEnded ? 'Ended' : 'Scheduled'} />
              </View>

              <TText style={{ color: colors.text, fontSize: 16, fontWeight: '800' }}>{cls.title}</TText>
              {description ? (
                <TText style={{ color: colors.muted, fontSize: 12.5, marginTop: 4, lineHeight: 17 }} numberOfLines={2}>
                  {description}
                </TText>
              ) : null}

              <View style={{ marginTop: 10, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }}>
                <InfoRow label="Start Time" value={formatDisplayDateTime(cls.scheduled_date || cls.scheduled_time)} />
                <InfoRow label="Duration" value={`${cls.duration_minutes ?? '—'} minutes`} />
                {link ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 5 }}>
                    <TText style={{ color: colors.muted, fontSize: 12.5, fontWeight: '600' }}>Room Link</TText>
                    <TText
                      onPress={() => openLink(link)}
                      numberOfLines={1}
                      style={{ color: colors.primary, fontSize: 12.5, fontWeight: '600', flex: 1 }}>
                      {link}
                    </TText>
                  </View>
                ) : null}
              </View>

              <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
                {!isEnded && !isLive ? (
                  <Button
                    label="Start Class"
                    icon={{ ios: 'play.fill', android: 'play_arrow' }}
                    onPress={() => startClass(cls)}
                    disabled={ctx.saving}
                    style={styles.actionButton}
                    labelStyle={{ fontSize: 12 }}
                  />
                ) : null}
                {isLive ? (
                  <>
                    {link ? (
                      <Button
                        label="Open Room"
                        variant="secondary"
                        icon={commonIcons.link}
                        onPress={() => openLink(link)}
                        style={styles.actionButton}
                        labelStyle={{ fontSize: 12 }}
                      />
                    ) : null}
                    <Button
                      label="End Class"
                      variant="danger"
                      onPress={() => endClass(cls)}
                      disabled={ctx.saving}
                      style={styles.actionButton}
                      labelStyle={{ fontSize: 12 }}
                    />
                  </>
                ) : null}
                {isEnded ? (
                  <TText style={{ color: colors.faint, fontSize: 12, fontStyle: 'italic', alignSelf: 'center' }}>
                    Session concluded
                  </TText>
                ) : null}
              </View>
            </ListCard>
          );
        })
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  actionButton: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
});
