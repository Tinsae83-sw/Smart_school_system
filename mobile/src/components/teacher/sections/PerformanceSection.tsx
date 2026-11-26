import { Text, View } from 'react-native';

import type { SectionProps } from '@/features/teacher/context';
import { asArray, displayValue, studentName, type Row } from '@/features/teacher/shared';

import { ClassPicker } from '../ClassPicker';
import { teacherStyles as styles } from '../styles';
import { Empty, Panel } from '../ui';

export function PerformanceSection({ ctx }: SectionProps) {
  return (
    <>
      <ClassPicker ctx={ctx} />
      <Panel>
        <Text style={styles.panelTitle}>Class performance</Text>
        <View style={styles.statsGrid}>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Class average</Text>
            <Text style={styles.statValue}>{displayValue(ctx.data?.average_grade ?? ctx.data?.average)}</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Pass rate</Text>
            <Text style={styles.statValue}>
              {ctx.data?.pass_rate === undefined ? '—' : `${displayValue(ctx.data.pass_rate)}%`}
            </Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Top student</Text>
            <Text numberOfLines={2} style={styles.statValue}>{displayValue(ctx.data?.top_student)}</Text>
          </View>
        </View>
        {asArray<Row>(ctx.data?.student_marks).length ? (
          asArray<Row>(ctx.data?.student_marks).map((studentMark) => {
            const student = ctx.students.find((item) => item.student_id === studentMark.student_id);
            const marks = studentMark.marks || {};
            const scoreValues = Object.values(marks).filter((value) => typeof value === 'number') as number[];
            const total = scoreValues.length ? scoreValues.reduce((sum, value) => sum + value, 0) : 0;
            return (
              <View key={studentMark.student_id} style={styles.listCard}>
                <Text style={styles.rowTitle}>{student ? studentName(student) : `Student #${studentMark.student_id}`}</Text>
                <Text style={styles.tealText}>Recorded marks total: {total}</Text>
                <Text style={styles.bodyText}>{Object.entries(marks).map(([type, score]) => `${type}: ${displayValue(score)}`).join(' · ')}</Text>
              </View>
            );
          })
        ) : (
          <Empty text="No grade records are available for this class yet." />
        )}
      </Panel>
    </>
  );
}
