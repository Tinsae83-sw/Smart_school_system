import { Alert, Text, TextInput, View } from 'react-native';

import type { SectionProps } from '@/features/teacher/context';
import { assessmentTypes, classTitle, studentName } from '@/features/teacher/shared';

import { ClassPicker } from '../ClassPicker';
import { teacherStyles as styles } from '../styles';
import { Empty, Field, Panel, PickerChips, PrimaryButton } from '../ui';

export function GradesSection({ ctx }: SectionProps) {
  const assessment = assessmentTypes.find((item) => item.id === ctx.assessmentType) || assessmentTypes[0];
  const saveGrades = (submitForApproval: boolean) =>
    void ctx.saveAction(async () => {
      const max = Number(ctx.gradeMax);
      if (!Number.isFinite(max) || max <= 0) throw new Error('Maximum score must be greater than zero.');
      const grades = ctx.students.map((student) => {
        const score = Number(ctx.gradeScores[student.student_id]);
        if (ctx.gradeScores[student.student_id] === undefined || ctx.gradeScores[student.student_id] === '') {
          throw new Error(`Enter a score for ${studentName(student)}.`);
        }
        if (!Number.isFinite(score) || score < 0 || score > max) {
          throw new Error(`Scores must be from 0 to ${max}.`);
        }
        return {
          student_id: student.student_id,
          type: ctx.assessmentType,
          score,
          class_id: ctx.classId,
        };
      });
      await ctx.request('/teacher/grades/bulk', 'POST', { grades });
      ctx.setGradeStatus(submitForApproval ? 'SUBMITTED' : 'DRAFT');
    }, submitForApproval ? 'Grades submitted for approval.' : 'Grades saved as draft.');

  return (
    <>
      <ClassPicker ctx={ctx} />
      <Panel>
        <Text style={styles.panelTitle}>Assessment</Text>
        <Text style={styles.muted}>Submission status: {ctx.gradeStatus}</Text>
        <PickerChips
          options={assessmentTypes.map((item) => ({ id: item.id, label: item.label }))}
          selected={ctx.assessmentType}
          onSelect={(id) => {
            ctx.setAssessmentType(String(id));
            const selected = assessmentTypes.find((item) => item.id === id);
            if (selected) ctx.setGradeMax(String(selected.max));
          }}
        />
        <Field label="Maximum score" value={ctx.gradeMax} onChangeText={ctx.setGradeMax} keyboardType="numeric" />
      </Panel>
      <Panel>
        <Text style={styles.panelTitle}>Enter scores</Text>
        {ctx.students.length ? (
          ctx.students.map((student) => (
            <View key={student.student_id} style={styles.gradeRow}>
              <View style={styles.flex}>
                <Text style={styles.rowTitle}>{studentName(student)}</Text>
                <Text style={styles.muted}>{student.student_number || ''}</Text>
              </View>
              <TextInput
                value={ctx.gradeScores[student.student_id] || ''}
                onChangeText={(value) =>
                  ctx.setGradeScores((current) => ({ ...current, [student.student_id]: value }))
                }
                placeholder="Score"
                keyboardType="decimal-pad"
                style={styles.scoreInput}
              />
              <Text style={styles.muted}>/ {ctx.gradeMax || assessment.max}</Text>
            </View>
          ))
        ) : (
          <Empty text="Choose a class to load its roster." />
        )}
        <PrimaryButton
          label={ctx.saving ? 'Saving…' : 'Save grades'}
          disabled={ctx.saving || ctx.students.length === 0}
          onPress={() => saveGrades(false)}
        />
        <PrimaryButton
          label={ctx.saving ? 'Submitting…' : 'Submit grades for approval'}
          secondary
          disabled={ctx.saving || ctx.students.length === 0}
          onPress={() =>
            Alert.alert(
              'Submit grades for approval?',
              `Submit the ${ctx.assessmentType} grades for ${ctx.activeClass ? classTitle(ctx.activeClass) : 'this class'} to the Department Head?`,
              [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Submit', onPress: () => saveGrades(true) },
              ],
            )
          }
        />
      </Panel>
    </>
  );
}
