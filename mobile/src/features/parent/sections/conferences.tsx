import { useMemo, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import {
  Badge,
  Button,
  Card,
  Chips,
  EmptyState,
  SectionHeader,
  StatusBadge,
} from '@/components/student/ui';

import type { SectionProps } from '../context';
import { commonIcons } from '../icons';
import { asArray, childName, formatDisplayDate, type Row } from '../shared';
import { useStudentTheme } from '../ui';

function firstAvailableSlot(conference: Row | undefined): string {
  const slots = asArray<Row>(conference?.time_slots);
  return String(slots.find((s) => s.available)?.time || conference?.time_slot || '');
}

function isFutureDate(value: unknown): boolean {
  if (!value) return false;
  const text = String(value);
  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  return text >= todayKey;
}

export function ConferencesSection({ ctx }: SectionProps) {
  const { colors } = useStudentTheme();
  const payload = (ctx.data ?? {}) as Row;
  const schedule = asArray<Row>(payload.conferences);
  const history = asArray<Row>(payload.history);
  const teachersByStudent = (payload.teachers_by_student ?? {}) as Record<string, Row[]>;

  const bookableConferences = useMemo(() => schedule.filter((c) => c.bookable), [schedule]);
  const [selectedConferenceId, setSelectedConferenceId] = useState<number>(0);
  const [selectedStudentId, setSelectedStudentId] = useState<number>(ctx.selectedChildId ?? 0);
  const [selectedTeacherId, setSelectedTeacherId] = useState<number>(0);
  const [selectedSlot, setSelectedSlot] = useState<string>('');
  const [rescheduleBookingId, setRescheduleBookingId] = useState<number | null>(null);
  const [rescheduleConferenceId, setRescheduleConferenceId] = useState<number>(0);
  const [rescheduleSlot, setRescheduleSlot] = useState<string>('');

  const activeConferenceId = selectedConferenceId || bookableConferences[0]?.conference_id || 0;
  const activeStudentId = selectedStudentId || ctx.selectedChildId || ctx.children[0]?.student_id || 0;
  const activeConference = bookableConferences.find((c) => Number(c.conference_id) === Number(activeConferenceId));
  const availableSlots = asArray<Row>(activeConference?.time_slots).filter((s) => s.available);
  const effectiveSlot = selectedSlot || firstAvailableSlot(activeConference);
  const teachers = asArray<Row>(teachersByStudent[String(activeStudentId)]);

  const rescheduleConference = bookableConferences.find(
    (c) => Number(c.conference_id) === Number(rescheduleConferenceId),
  );
  const rescheduleSlots = asArray<Row>(rescheduleConference?.time_slots).filter((s) => s.available);

  const handleBook = async () => {
    if (!activeConferenceId || !activeStudentId || !selectedTeacherId || !effectiveSlot) {
      ctx.notify('Please select a conference, student, teacher, and time slot.', 'error');
      return;
    }
    await ctx.saveAction(async () => {
      await ctx.request('/parent/conferences/book', 'POST', {
        conference_id: activeConferenceId,
        student_id: activeStudentId,
        teacher_id: selectedTeacherId,
        time_slot: effectiveSlot,
      });
      setSelectedTeacherId(0);
    }, 'Conference booked successfully.');
  };

  const handleCancel = (bookingId: number) => {
    Alert.alert('Cancel Conference', 'Are you sure you want to cancel this conference booking?', [
      { text: 'No', style: 'cancel' },
      {
        text: 'Yes, Cancel',
        style: 'destructive',
        onPress: () => {
          void ctx.saveAction(async () => {
            await ctx.request(`/parent/conferences/${bookingId}`, 'DELETE');
            setRescheduleBookingId(null);
          }, 'Conference booking cancelled.');
        },
      },
    ]);
  };

  const handleConfirmReschedule = async () => {
    if (!rescheduleBookingId || !rescheduleConferenceId || !rescheduleSlot) {
      ctx.notify('Please select a new conference date and time slot.', 'error');
      return;
    }
    await ctx.saveAction(async () => {
      await ctx.request(`/parent/conferences/${rescheduleBookingId}/reschedule`, 'PUT', {
        new_date: rescheduleConference?.date,
        new_time_slot: rescheduleSlot,
      });
      setRescheduleBookingId(null);
    }, 'Conference rescheduled successfully.');
  };

  return (
    <View>
      <SectionHeader
        title="Conferences"
        subtitle="Schedule and manage parent-teacher conferences"
      />

      <Card style={{ marginBottom: 14 }}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>Book a Conference</Text>
        {bookableConferences.length === 0 ? (
          <Text style={{ color: colors.muted, fontSize: 13 }}>
            No open conferences are available for booking right now.
          </Text>
        ) : (
          <View style={{ gap: 12 }}>
            <View>
              <Text style={[styles.label, { color: colors.muted }]}>Conference</Text>
              <Chips
                options={bookableConferences.map((c) => ({
                  id: c.conference_id,
                  label: `${c.title || 'Conference'} · ${formatDisplayDate(c.date)}`,
                }))}
                selected={activeConferenceId}
                onSelect={(id) => {
                  const next = bookableConferences.find((c) => Number(c.conference_id) === Number(id));
                  setSelectedConferenceId(Number(id));
                  setSelectedSlot(firstAvailableSlot(next));
                }}
              />
            </View>

            {ctx.children.length > 0 ? (
              <View>
                <Text style={[styles.label, { color: colors.muted }]}>Student</Text>
                <Chips
                  options={ctx.children.map((child) => ({
                    id: child.student_id,
                    label: childName(child),
                  }))}
                  selected={activeStudentId}
                  onSelect={(id) => {
                    setSelectedStudentId(Number(id));
                    setSelectedTeacherId(0);
                  }}
                />
              </View>
            ) : null}

            <View>
              <Text style={[styles.label, { color: colors.muted }]}>Teacher</Text>
              {teachers.length === 0 ? (
                <Text style={{ color: colors.warning, fontSize: 12.5 }}>
                  No teachers available for the selected student.
                </Text>
              ) : (
                <Chips
                  options={teachers.map((teacher) => ({
                    id: teacher.teacher_id,
                    label: String(teacher.name || `Teacher #${teacher.teacher_id}`),
                  }))}
                  selected={selectedTeacherId}
                  onSelect={(id) => setSelectedTeacherId(Number(id))}
                />
              )}
            </View>

            {availableSlots.length > 0 ? (
              <View>
                <Text style={[styles.label, { color: colors.muted }]}>Time Slot</Text>
                <Chips
                  options={availableSlots.map((slot) => ({
                    id: String(slot.time),
                    label: String(slot.time),
                  }))}
                  selected={effectiveSlot}
                  onSelect={(id) => setSelectedSlot(String(id))}
                />
              </View>
            ) : null}

            <Button
              label="Book Conference"
              icon={commonIcons.calendar}
              loading={ctx.saving}
              disabled={!activeConferenceId || !activeStudentId || !selectedTeacherId || !effectiveSlot}
              onPress={() => void handleBook()}
            />
          </View>
        )}
      </Card>

      <Card style={{ marginBottom: 14 }}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>Upcoming Conferences</Text>
        {schedule.length === 0 ? (
          <EmptyState
            icon={commonIcons.calendar}
            title="No conferences scheduled"
            message="Upcoming parent-teacher conference dates will appear here."
          />
        ) : (
          schedule.map((conf) => (
            <View
              key={conf.conference_id}
              style={[styles.itemCard, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ color: colors.text, fontSize: 14, fontWeight: '700' }}>
                    {conf.title || 'Conference'}
                  </Text>
                  <Text style={{ color: colors.muted, fontSize: 12, marginTop: 3 }}>
                    {formatDisplayDate(conf.date)}
                    {conf.time_slot ? ` · ${conf.time_slot}` : ''}
                    {conf.location ? ` · ${conf.location}` : ''}
                  </Text>
                  {conf.academic_year || conf.term ? (
                    <Text style={{ color: colors.faint, fontSize: 11, marginTop: 2 }}>
                      {[conf.academic_year, conf.term].filter(Boolean).join(' · ')}
                    </Text>
                  ) : null}
                </View>
                <StatusBadge value={conf.status} />
              </View>
            </View>
          ))
        )}
      </Card>

      <Card>
        <Text style={[styles.cardTitle, { color: colors.text }]}>My Bookings</Text>
        {history.length === 0 ? (
          <EmptyState
            icon={commonIcons.clock}
            title="No bookings yet"
            message="Your booked conferences and history will appear here."
          />
        ) : (
          history.map((booking) => {
            const canManage = booking.status === 'CONFIRMED' && isFutureDate(booking.conference_date);
            const isRescheduling = rescheduleBookingId === booking.booking_id;
            return (
              <View
                key={booking.booking_id}
                style={[styles.itemCard, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ color: colors.text, fontSize: 14, fontWeight: '700' }}>
                      {booking.conference_title || 'Conference'}
                    </Text>
                    <Text style={{ color: colors.muted, fontSize: 12, marginTop: 3 }}>
                      {formatDisplayDate(booking.conference_date)}
                      {booking.time_slot ? ` · ${booking.time_slot}` : ''}
                    </Text>
                    <Text style={{ color: colors.text, fontSize: 12.5, marginTop: 4 }}>
                      {[booking.student, booking.teacher].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                  <Badge tone={booking.status === 'CONFIRMED' ? 'success' : booking.status === 'CANCELLED' ? 'danger' : 'neutral'}>
                    {booking.status || '—'}
                  </Badge>
                </View>

                {canManage ? (
                  <View style={{ marginTop: 12 }}>
                    {isRescheduling ? (
                      <View style={{ gap: 10 }}>
                        <Chips
                          options={bookableConferences.map((c) => ({
                            id: c.conference_id,
                            label: `${formatDisplayDate(c.date)} · ${c.time_slot || ''}`,
                          }))}
                          selected={rescheduleConferenceId}
                          onSelect={(id) => {
                            const target = bookableConferences.find((c) => Number(c.conference_id) === Number(id));
                            setRescheduleConferenceId(Number(id));
                            setRescheduleSlot(firstAvailableSlot(target));
                          }}
                        />
                        {rescheduleSlots.length > 0 ? (
                          <Chips
                            options={rescheduleSlots.map((slot) => ({
                              id: String(slot.time),
                              label: String(slot.time),
                            }))}
                            selected={rescheduleSlot}
                            onSelect={(id) => setRescheduleSlot(String(id))}
                          />
                        ) : null}
                        <View style={styles.actionsRow}>
                          <Button
                            label="Confirm"
                            loading={ctx.saving}
                            style={{ flex: 1 }}
                            onPress={() => void handleConfirmReschedule()}
                          />
                          <Button
                            label="Cancel"
                            variant="ghost"
                            onPress={() => setRescheduleBookingId(null)}
                          />
                        </View>
                      </View>
                    ) : (
                      <View style={styles.actionsRow}>
                        <Button
                          label="Reschedule"
                          variant="secondary"
                          style={{ flex: 1 }}
                          onPress={() => {
                            const target =
                              bookableConferences.find((c) => Number(c.conference_id) !== Number(booking.conference_id)) ||
                              bookableConferences[0];
                            setRescheduleBookingId(booking.booking_id);
                            setRescheduleConferenceId(target?.conference_id || 0);
                            setRescheduleSlot(firstAvailableSlot(target));
                          }}
                        />
                        <Button
                          label="Cancel"
                          variant="danger"
                          style={{ flex: 1 }}
                          onPress={() => handleCancel(booking.booking_id)}
                        />
                      </View>
                    )}
                  </View>
                ) : null}
              </View>
            );
          })
        )}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  cardTitle: { fontSize: 16, fontWeight: '700', marginBottom: 12 },
  label: { fontSize: 12, fontWeight: '700', marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.4 },
  itemCard: { borderRadius: 12, borderWidth: 1, padding: 13, marginBottom: 10 },
  rowBetween: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  actionsRow: { flexDirection: 'row', gap: 8 },
});
