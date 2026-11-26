import { Text, View } from 'react-native';

import type { SectionProps } from '@/features/teacher/context';
import { asArray, conductGrades, displayValue, studentName, type Row } from '@/features/teacher/shared';

import { ClassPicker } from '../ClassPicker';
import { teacherStyles as styles } from '../styles';
import { Empty, Field, Panel, PickerChips, PrimaryButton } from '../ui';

export function ConductSection({ ctx }: SectionProps) {
  return (
    <>
      <ClassPicker ctx={ctx} />
      <Panel>
        <Text style={styles.panelTitle}>Student conduct ratings</Text>
        <Text style={styles.fieldLabel}>Term</Text>
        <PickerChips
          options={['1', '2', '3', '4'].map((term) => ({ id: term, label: `Term ${term}` }))}
          selected={ctx.conductTerm}
          onSelect={(term) => ctx.setConductTerm(String(term))}
        />
        <Text style={styles.fieldLabel}>Academic year</Text>
        <PickerChips
          options={Array.from({ length: 5 }, (_, index) => String(new Date().getFullYear() - 2 + index))
            .map((year) => ({ id: year, label: year }))}
          selected={ctx.conductAcademicYear}
          onSelect={(year) => ctx.setConductAcademicYear(String(year))}
        />
        {ctx.students.length ? ctx.students.map((student) => {
          const conductRecord = ctx.records.find((record) => record.student_id === student.student_id);
          const selectedGrade = ctx.conductGradesByStudent[student.student_id] || 'B';
          return (
            <View key={student.student_id} style={styles.studentCard}>
              <Text style={styles.rowTitle}>{studentName(student)}</Text>
              <PickerChips
                options={conductGrades.map((grade) => ({ id: grade, label: grade }))}
                selected={selectedGrade}
                onSelect={(value) =>
                  ctx.setConductGradesByStudent((current) => ({ ...current, [student.student_id]: String(value) }))
                }
              />
              <Field
                label="Behavior note"
                value={ctx.conductComments[student.student_id] || ''}
                onChangeText={(value) => ctx.setConductComments((current) => ({ ...current, [student.student_id]: value }))}
                placeholder="Optional comment (up to 500 characters)"
                multiline
              />
              <PrimaryButton
                label="Save this student"
                secondary
                disabled={ctx.saving}
                onPress={() =>
                  void ctx.saveAction(async () => {
                    const comments = ctx.conductComments[student.student_id] || '';
                    if (comments.length > 500) throw new Error('Behavioral comment cannot exceed 500 characters.');
                    await ctx.request('/teacher/conduct', 'POST', {
                      student_id: student.student_id,
                      term: ctx.conductTerm,
                      academic_year: ctx.conductAcademicYear,
                      grade: selectedGrade,
                      rating: ({ A: 5, B: 4, C: 3, D: 2, F: 1 } as Record<string, number>)[selectedGrade],
                      comments,
                    });
                  }, `Conduct grade saved for ${studentName(student)}.`)
                }
              />
              {conductRecord?.conduct_id ? (
                <>
                  {asArray<Row>(conductRecord.conduct_comments).map((comment, index) => (
                    <Text key={String(comment.comment_id || index)} style={styles.muted}>
                      {displayValue(comment.comment)} · {displayValue(comment.created_at)}
                    </Text>
                  ))}
                  <Field
                    label="Add behavior observation"
                    value={ctx.conductObservationDrafts[student.student_id] || ''}
                    onChangeText={(value) =>
                      ctx.setConductObservationDrafts((current) => ({ ...current, [student.student_id]: value }))
                    }
                    placeholder="Observation (up to 500 characters)"
                    multiline
                  />
                  <PrimaryButton
                    label="Add observation"
                    secondary
                    disabled={ctx.saving || !ctx.conductObservationDrafts[student.student_id]?.trim()}
                    onPress={() =>
                      void ctx.saveAction(async () => {
                        const comment = ctx.conductObservationDrafts[student.student_id].trim();
                        if (comment.length > 500) throw new Error('Observation cannot exceed 500 characters.');
                        await ctx.request(`/teacher/conduct/${conductRecord.conduct_id}/comment`, 'POST', {
                          comment,
                          subject: 'Behavioral Progress Observation',
                        });
                        ctx.setConductObservationDrafts((current) => ({ ...current, [student.student_id]: '' }));
                      }, 'Behavioral observation added.')
                    }
                  />
                </>
              ) : null}
            </View>
          );
        }) : <Empty text="Choose a class to load its students." />}
        <PrimaryButton
          label={ctx.saving ? 'Saving…' : 'Save all conduct grades'}
          disabled={ctx.saving || ctx.students.length === 0}
          onPress={() =>
            void ctx.saveAction(async () => {
              await ctx.request('/teacher/conduct/bulk', 'POST', {
                grades: ctx.students.map((student) => ({
                  student_id: student.student_id,
                  term: ctx.conductTerm,
                  academic_year: ctx.conductAcademicYear,
                  grade: ctx.conductGradesByStudent[student.student_id] || 'B',
                  rating: ({ A: 5, B: 4, C: 3, D: 2, F: 1 } as Record<string, number>)[ctx.conductGradesByStudent[student.student_id] || 'B'],
                  comments: ctx.conductComments[student.student_id] || '',
                })),
              });
            }, 'Conduct grades saved.')
          }
        />
      </Panel>
    </>
  );
}
