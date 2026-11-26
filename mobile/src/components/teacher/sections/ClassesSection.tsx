import { Pressable, Text, View } from 'react-native';

import type { SectionProps } from '@/features/teacher/context';
import { classTitle, displayValue, studentName } from '@/features/teacher/shared';
import { teacherApi } from '@/lib/teacher-api';

import { ClassPicker } from '../ClassPicker';
import { teacherStyles as styles } from '../styles';
import { Empty, Panel } from '../ui';

export function ClassesSection({ ctx }: SectionProps) {
  return (
    <>
      <ClassPicker ctx={ctx} />
      <Panel>
        <Text style={styles.panelTitle}>
          {ctx.activeClass ? classTitle(ctx.activeClass) : 'Students'} · {ctx.students.length} students
        </Text>
        {ctx.students.length ? (
          ctx.students.map((student) => (
            <View key={student.student_id} style={styles.listRow}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{studentName(student).charAt(0).toUpperCase()}</Text>
              </View>
              <View style={styles.flex}>
                <Text style={styles.rowTitle}>{studentName(student)}</Text>
                <Text style={styles.muted}>
                  {student.student_number || student.user?.email || 'Student'}
                </Text>
              </View>
              <Pressable
                style={styles.smallAction}
                onPress={async () => {
                  try {
                    ctx.setSelectedStudentProfile(
                      await teacherApi<Record<string, any>>(`/teacher/students/${student.student_id}`, ctx.token!),
                    );
                  } catch (error) {
                    await ctx.handleError(error);
                  }
                }}>
                <Text style={styles.smallActionText}>Profile</Text>
              </Pressable>
              <Pressable
                style={styles.smallAction}
                onPress={() => ctx.navigate('reports')}>
                <Text style={styles.smallActionText}>Report</Text>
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
          <View key={String(item.timetable_id || index)} style={styles.listRow}>
            <Text style={styles.tealText}>{displayValue(item.day || item.weekday)}</Text>
            <View style={styles.flex}>
              <Text style={styles.rowTitle}>{displayValue(item.subject?.subject_name || item.subject_name || ctx.activeClass?.subject?.subject_name)}</Text>
              <Text style={styles.muted}>{displayValue(item.start_time)}–{displayValue(item.end_time)} · {displayValue(item.room)}</Text>
            </View>
          </View>
        )) : <Empty text="No timetable details are available for this class." />}
      </Panel>
    </>
  );
}
