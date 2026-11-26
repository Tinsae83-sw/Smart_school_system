import { Text, View } from 'react-native';

import type { SectionProps } from '@/features/teacher/context';
import { displayValue, type Row } from '@/features/teacher/shared';
import { teacherApi } from '@/lib/teacher-api';

import { ClassPicker } from '../ClassPicker';
import { teacherStyles as styles } from '../styles';
import { Empty, Field, Panel, PrimaryButton, ReportData } from '../ui';

export function ExamsSection({ ctx }: SectionProps) {
  return (
    <>
      <ClassPicker ctx={ctx} />
      <Panel>
        <Text style={styles.panelTitle}>Schedule an exam</Text>
        <Field label="Exam title" value={ctx.form.exam_title || ''} onChangeText={(value) => ctx.setField('exam_title', value)} />
        <Field label="Exam type" value={ctx.form.exam_type || 'FINAL'} onChangeText={(value) => ctx.setField('exam_type', value)} />
        <Field label="Date (YYYY-MM-DD)" value={ctx.form.exam_date || ''} onChangeText={(value) => ctx.setField('exam_date', value)} />
        <View style={styles.inlineFields}>
          <View style={styles.flex}>
            <Field label="Duration (minutes)" value={ctx.form.exam_duration || '60'} onChangeText={(value) => ctx.setField('exam_duration', value)} keyboardType="numeric" />
          </View>
          <View style={styles.flex}>
            <Field label="Total marks" value={ctx.form.exam_marks || '100'} onChangeText={(value) => ctx.setField('exam_marks', value)} keyboardType="numeric" />
          </View>
        </View>
        <PrimaryButton
          label={ctx.saving ? 'Creating…' : 'Create exam'}
          disabled={ctx.saving || !ctx.form.exam_title?.trim() || !ctx.selectedClassSubjectId}
          onPress={() =>
            void ctx.saveAction(async () => {
              await ctx.request('/teacher/exams', 'POST', {
                class_subject_id: ctx.selectedClassSubjectId,
                title: ctx.form.exam_title.trim(),
                exam_type: ctx.form.exam_type || 'FINAL',
                exam_date: ctx.form.exam_date,
                duration_minutes: Number(ctx.form.exam_duration || 60),
                total_marks: Number(ctx.form.exam_marks || 100),
              });
              ctx.setField('exam_title', '');
            }, 'Exam created.')
          }
        />
      </Panel>
      <Panel>
        <Text style={styles.panelTitle}>Exams</Text>
        {ctx.records.length ? ctx.records.map((exam) => (
          <View key={exam.exam_id} style={styles.listCard}>
            <View style={styles.rowBetween}>
              <Text style={[styles.rowTitle, styles.flex]}>{displayValue(exam.title)}</Text>
              <Text style={styles.badge}>{displayValue(exam.status || exam.exam_type)}</Text>
            </View>
            <Text style={styles.muted}>{displayValue(exam.exam_date)} · {displayValue(exam.total_marks)} marks</Text>
            <PrimaryButton
              label="View results"
              secondary
              onPress={async () => {
                try {
                  ctx.setData(await teacherApi<Row>(`/teacher/exams/${exam.exam_id}/results`, ctx.token!));
                } catch (error) {
                  await ctx.handleError(error);
                }
              }}
            />
            {ctx.data ? <ReportData value={ctx.data} /> : null}
            {exam.status !== 'SUBMITTED' && exam.status !== 'APPROVED' ? (
              <PrimaryButton
                label="Submit for approval"
                secondary
                onPress={() =>
                  void ctx.saveAction(
                    () => ctx.request(`/teacher/exams/${exam.exam_id}/submit`, 'POST').then(() => undefined),
                    'Exam submitted for approval.',
                  )
                }
              />
            ) : null}
          </View>
        )) : <Empty text="No exams are scheduled." />}
      </Panel>
    </>
  );
}
