import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { SectionProps } from '@/features/teacher/context';
import { classTitle, displayValue, studentName } from '@/features/teacher/shared';
import { teacherApi } from '@/lib/teacher-api';

import { ClassPicker } from '../ClassPicker';
import { teacherStyles as styles } from '../styles';
import { Empty, Panel } from '../ui';

const cls = StyleSheet.create({
  summaryCard: {
    borderRadius: 18,
    backgroundColor: '#0F5257',
    padding: 15,
    marginBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
  },
  summaryIcon: { width: 46, height: 46, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  summaryIconText: { color: '#F4B942', fontSize: 20, fontWeight: '800' },
  summaryTitle: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  summarySub: { color: 'rgba(255,255,255,0.75)', fontSize: 11.5, marginTop: 3 },
  countBadge: { backgroundColor: '#F4B942', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  countBadgeText: { color: '#1B2A4A', fontSize: 11, fontWeight: '800' },
  studentCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E3E7EE',
    padding: 12,
    marginBottom: 9,
  },
  avatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#E6F0F0', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#0F5257', fontWeight: '800', fontSize: 15 },
  actionBtn: { backgroundColor: '#E6F0F0', borderRadius: 10, paddingVertical: 7, paddingHorizontal: 11 },
  actionBtnText: { color: '#0F5257', fontSize: 11, fontWeight: '700' },
  dayChip: { minWidth: 52, alignItems: 'center', backgroundColor: '#E6F0F0', borderRadius: 11, paddingVertical: 8, paddingHorizontal: 7 },
  dayChipText: { color: '#0F5257', fontSize: 11, fontWeight: '800' },
  timetableCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#F7F8FA', borderRadius: 13, borderWidth: 1, borderColor: '#E3E7EE', padding: 12, marginBottom: 9 },
});

export function ClassesSection({ ctx }: SectionProps) {
  const className = ctx.activeClass ? classTitle(ctx.activeClass) : 'Class';
  const subject = ctx.activeClass?.subject?.subject_name || ctx.activeClass?.school_class?.class_name || '';
  return (
    <>
      <ClassPicker ctx={ctx} />
      <View style={cls.summaryCard}>
        <View style={cls.summaryIcon}>
          <Text style={cls.summaryIconText}>▦</Text>
        </View>
        <View style={styles.flex}>
          <Text style={cls.summaryTitle}>{className}</Text>
          <Text style={cls.summarySub}>{subject ? `${subject} · ` : ''}{ctx.students.length} enrolled students</Text>
        </View>
        <View style={cls.countBadge}>
          <Text style={cls.countBadgeText}>{ctx.students.length}</Text>
        </View>
      </View>
      <Panel>
        <Text style={styles.panelTitle}>Students</Text>
        {ctx.students.length ? (
          ctx.students.map((student) => (
            <View key={student.student_id} style={cls.studentCard}>
              <View style={cls.avatar}>
                <Text style={cls.avatarText}>{studentName(student).charAt(0).toUpperCase()}</Text>
              </View>
              <View style={styles.flex}>
                <Text style={styles.rowTitle}>{studentName(student)}</Text>
                <Text style={styles.muted}>
                  {student.student_number || student.user?.email || 'Student'}
                </Text>
              </View>
              <Pressable
                style={cls.actionBtn}
                onPress={async () => {
                  try {
                    ctx.setSelectedStudentProfile(
                      await teacherApi<Record<string, any>>(`/teacher/students/${student.student_id}`, ctx.token!),
                    );
                  } catch (error) {
                    await ctx.handleError(error);
                  }
                }}>
                <Text style={cls.actionBtnText}>Profile</Text>
              </Pressable>
              <Pressable
                style={cls.actionBtn}
                onPress={() => ctx.navigate('reports')}>
                <Text style={cls.actionBtnText}>Report</Text>
              </Pressable>
            </View>
          ))
        ) : (
          <Empty text="No students found for this class." />
        )}
      </Panel>
      {ctx.selectedStudentProfile ? (
        <Panel>
          <Text style={styles.panelTitle}>Student profile</Text>
          {Object.entries(ctx.selectedStudentProfile).slice(0, 12).map(([key, value]) => (
            <View key={key} style={styles.reportRow}>
              <Text style={styles.muted}>{key.replace(/_/g, ' ')}</Text>
              <Text style={styles.rowTitle}>{displayValue(value)}</Text>
            </View>
          ))}
        </Panel>
      ) : null}
      <Panel>
        <Text style={styles.panelTitle}>Class timetable</Text>
        {ctx.classTimetable.length ? ctx.classTimetable.map((item, index) => (
          <View key={String(item.timetable_id || index)} style={cls.timetableCard}>
            <View style={cls.dayChip}>
              <Text style={cls.dayChipText} numberOfLines={1}>{displayValue(item.day || item.weekday)}</Text>
            </View>
            <View style={styles.flex}>
              <Text style={styles.rowTitle}>{displayValue(item.subject?.subject_name || item.subject_name || ctx.activeClass?.subject?.subject_name)}</Text>
              <Text style={styles.muted}>{displayValue(item.start_time)}–{displayValue(item.end_time)}{item.room ? ` · ${displayValue(item.room)}` : ''}</Text>
            </View>
          </View>
        )) : <Empty text="No timetable details are available for this class." />}
      </Panel>
    </>
  );
}
