import { Pressable, StyleSheet, View } from 'react-native';

import {
  Avatar,
  Badge,
  Card,
  EmptyState,
  Icon,
  SectionHeader,
  StatusBadge,
  TText,
} from '@/components/student/ui';

import type { SectionProps } from '../context';
import { InfoRow, ListCard, useStudentTheme } from '../ui';
import { displayValue, studentName, type Row, type TeacherClass } from '../shared';

function classMeta(cls: TeacherClass) {
  const extra = cls as Row;
  const schoolClass = cls.school_class as Row | undefined;
  return {
    name: cls.school_class?.class_name || extra.class_name || 'Assigned Class',
    subject: cls.subject?.subject_name || 'General Coursework',
    year: cls.school_class?.academic_year || extra.academic_year || 'Current Year',
    room: extra.room_number || schoolClass?.room_number || '—',
    count: extra.student_count ?? schoolClass?.student_count ?? null,
  };
}

function ActionChip({ label, onPress, primary = false }: { label: string; onPress: () => void; primary?: boolean }) {
  const { colors } = useStudentTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.actionChip,
        {
          borderColor: primary ? colors.primary : colors.border,
          backgroundColor: primary ? colors.primary : colors.surfaceAlt,
          opacity: pressed ? 0.8 : 1,
        },
      ]}>
      <TText style={{ color: primary ? colors.onPrimary : colors.text, fontSize: 11.5, fontWeight: '700' }}>{label}</TText>
    </Pressable>
  );
}

export function ClassesSection({ ctx }: SectionProps) {
  const { colors } = useStudentTheme();
  const activeMeta = ctx.activeClass ? classMeta(ctx.activeClass) : null;

  return (
    <View>
      <SectionHeader
        title="My Classes"
        subtitle="Browse your assigned classes, inspect student rosters, and access academic actions"
      />

      {ctx.classes.length === 0 ? (
        <Card>
          <EmptyState
            icon={{ ios: 'building.2', android: 'apartment' }}
            title="No classes assigned"
            message="You have not been assigned to any academic class sections yet."
          />
        </Card>
      ) : (
        ctx.classes.map((cls) => {
          const meta = classMeta(cls);
          const active = ctx.activeClass?.class_subject_id === cls.class_subject_id;
          return (
            <Pressable key={cls.class_subject_id} onPress={() => ctx.setSelectedClassSubjectId(cls.class_subject_id)}>
              <ListCard style={active ? { borderColor: colors.primary, borderWidth: 1.5 } : undefined}>
                <View style={styles.classCardTop}>
                  <Badge tone="success">{meta.subject}</Badge>
                  <TText style={{ color: colors.faint, fontSize: 11.5, fontWeight: '600' }}>{meta.year}</TText>
                </View>
                <TText style={[styles.className, { color: colors.text }]}>{meta.name}</TText>
                <View style={[styles.classStats, { borderTopColor: colors.border }]}>
                  <View>
                    <TText style={{ color: colors.faint, fontSize: 11 }}>Students</TText>
                    <TText style={{ color: colors.text, fontSize: 15, fontWeight: '800', marginTop: 1 }}>
                      {meta.count ?? '—'}
                    </TText>
                  </View>
                  <View>
                    <TText style={{ color: colors.faint, fontSize: 11 }}>Room</TText>
                    <TText style={{ color: colors.text, fontSize: 15, fontWeight: '800', marginTop: 1 }}>{meta.room}</TText>
                  </View>
                </View>
                <View style={[styles.viewRosterRow, { borderTopColor: colors.border }]}>
                  <TText style={{ color: colors.primary, fontSize: 12.5, fontWeight: '700' }}>
                    {active ? 'Viewing roster' : 'View Class Roster'}
                  </TText>
                  <Icon ios="chevron.right" android="chevron_right" size={15} color={colors.primary} />
                </View>
              </ListCard>
            </Pressable>
          );
        })
      )}

      {ctx.activeClass && activeMeta ? (
        <>
          <ListCard>
            <View style={styles.classCardTop}>
              <Badge tone="success">{activeMeta.subject}</Badge>
              <TText style={{ color: colors.faint, fontSize: 11.5, fontWeight: '600' }}>{activeMeta.year}</TText>
            </View>
            <TText style={[styles.className, { color: colors.text, marginTop: 6 }]}>
              {activeMeta.name} Roster
            </TText>
            <TText style={{ color: colors.muted, fontSize: 11.5, marginTop: 3 }}>
              {activeMeta.year} · {ctx.students.length} Enrolled Students
            </TText>
            <View style={styles.actionsRow}>
              <ActionChip label="Mark Attendance" onPress={() => ctx.navigate('attendance')} />
              <ActionChip label="Enter Marks" onPress={() => ctx.navigate('grades')} primary />
            </View>
          </ListCard>

          <TText style={[styles.sectionTitle, { color: colors.text }]}>Student Roster</TText>
          {ctx.students.length === 0 ? (
            <Card>
              <EmptyState
                icon={{ ios: 'person.3', android: 'groups' }}
                title="No students"
                message="No students enrolled in this class roster."
              />
            </Card>
          ) : (
            ctx.students.map((student, index) => {
              const name = studentName(student);
              const email = student.user?.email || (student as Row).email || 'N/A';
              const studentId = student.student_number || `STU-${student.student_id}`;
              return (
                <ListCard key={student.student_id}>
                  <View style={styles.studentRow}>
                    <TText style={{ color: colors.faint, fontSize: 12, fontWeight: '700', width: 22 }}>
                      {index + 1}
                    </TText>
                    <Avatar name={name} size={36} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <TText numberOfLines={1} style={[styles.studentName, { color: colors.text }]}>
                        {name}
                      </TText>
                      <TText numberOfLines={1} style={{ color: colors.muted, fontSize: 11.5, marginTop: 1 }}>
                        {studentId} · {email}
                      </TText>
                    </View>
                    <StatusBadge value="Active" />
                  </View>
                  <View style={styles.quickActions}>
                    <ActionChip label="Grade" onPress={() => ctx.navigate('grades')} />
                    <ActionChip label="Conduct" onPress={() => ctx.navigate('conduct')} />
                    <ActionChip label="Report" onPress={() => ctx.navigate('reports')} />
                    <ActionChip label="Chat" onPress={() => ctx.navigate('messages')} primary />
                  </View>
                </ListCard>
              );
            })
          )}

          <TText style={[styles.sectionTitle, { color: colors.text }]}>Class Timetable</TText>
          {ctx.classTimetable.length === 0 ? (
            <Card>
              <EmptyState
                icon={{ ios: 'calendar', android: 'calendar_month' }}
                title="No timetable"
                message="No timetable entries for this class yet."
              />
            </Card>
          ) : (
            ctx.classTimetable.map((entry: Row, index: number) => {
              const scalars = Object.entries(entry).filter(
                ([, value]) => value !== null && value !== undefined && ['string', 'number', 'boolean'].includes(typeof value),
              );
              const title =
                displayValue(entry.subject_name || entry.subject || entry.topic || entry.title) !== '—'
                  ? displayValue(entry.subject_name || entry.subject || entry.topic || entry.title)
                  : `Period ${index + 1}`;
              return (
                <ListCard key={entry.id ?? entry.timetable_id ?? index}>
                  <TText style={[styles.timetableTitle, { color: colors.text }]}>{title}</TText>
                  {scalars.map(([key, value]) => (
                    <InfoRow
                      key={key}
                      label={key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                      value={displayValue(value)}
                    />
                  ))}
                </ListCard>
              );
            })
          )}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  classCardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  className: { fontSize: 19, fontWeight: '800', marginTop: 8, letterSpacing: -0.2 },
  classStats: { flexDirection: 'row', gap: 24, marginTop: 12, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(0,0,0,0.06)' },
  viewRosterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  sectionTitle: { fontSize: 15, fontWeight: '800', marginTop: 6, marginBottom: 8 },
  actionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  actionChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  studentRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  studentName: { fontSize: 13.5, fontWeight: '700', flexShrink: 1 },
  quickActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  timetableTitle: { fontSize: 13.5, fontWeight: '800', marginBottom: 4 },
});
