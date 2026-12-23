import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, EmptyState, Field, SectionHeader, TText, TTextInput } from '@/components/student/ui';

import type { SectionProps } from '../context';
import { ChoiceChip, ListCard, useStudentTheme } from '../ui';
import { commonIcons } from '../icons';
import { asArray, classTitle, conductGrades, displayValue, formatDisplayDate, studentName, type Row, type Student } from '../shared';
import { v, validateForm, type ValidationRules } from '@/lib/validation';

const TERM_OPTIONS = [
  { id: '1', label: 'Term 1' },
  { id: '2', label: 'Term 2' },
  { id: '3', label: 'Term 3' },
];

const GRADE_COLORS: Record<string, string> = {
  A: '#15803D',
  B: '#1D4ED8',
  C: '#B45309',
  D: '#EA580C',
  F: '#DC2626',
};

function ratingColor(colors: ReturnType<typeof useStudentTheme>['colors'], filled: boolean) {
  return filled ? colors.warning : colors.faint;
}

export function ConductSection({ ctx }: SectionProps) {
  const { colors } = useStudentTheme();
  const [ratings, setRatings] = useState<Record<number, number>>({});
  const [addingCommentFor, setAddingCommentFor] = useState<number | null>(null);
  const [newCommentText, setNewCommentText] = useState('');
  const [savingIds, setSavingIds] = useState<Record<number, boolean>>({});
  const [yearError, setYearError] = useState('');

  const yearRules: ValidationRules = {
    year: [
      v.required('Academic Year'),
      v.number({ label: 'Academic Year', min: 2000, max: 2100, integer: true }),
    ],
  };

  const validateYear = () => {
    const { isValid, errors } = validateForm({ year: ctx.conductAcademicYear }, yearRules);
    setYearError(errors.year ?? '');
    return isValid;
  };

  const students = ctx.students;
  const records = ctx.records;

  // Sync rating stars and comment text from the loaded conduct records,
  // mirroring how the web page rebuilds its conductMap on each load.
  useEffect(() => {
    const ratingsMap: Record<number, number> = {};
    const commentsMap: Record<number, string> = {};
    students.forEach((student) => {
      const record = records.find(
        (row) => Number(row.student_id) === Number(student.student_id),
      );
      if (record) {
        ratingsMap[student.student_id] = Number(record.rating) || 4;
        commentsMap[student.student_id] = String(record.comments || '');
      }
    });
    queueMicrotask(() => {
      setRatings(ratingsMap);
      ctx.setConductComments((current) => ({ ...current, ...commentsMap }));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [records, students]);

  const recordFor = (student: Student) =>
    records.find((row) => Number(row.student_id) === Number(student.student_id));

  const entryFor = (student: Student) => ({
    grade: ctx.conductGradesByStudent[student.student_id] || 'B',
    rating: ratings[student.student_id] ?? 4,
    comments: ctx.conductComments[student.student_id] ?? '',
    conductId: recordFor(student)?.conduct_id,
    existingComments: asArray<Row>(recordFor(student)?.conduct_comments),
  });

  const setGrade = (studentId: number, grade: string) =>
    ctx.setConductGradesByStudent((current) => ({ ...current, [studentId]: grade }));

  const setComments = (studentId: number, value: string) =>
    ctx.setConductComments((current) => ({ ...current, [studentId]: value }));

  const setRating = (studentId: number, value: number) =>
    setRatings((current) => ({ ...current, [studentId]: value }));

  const saveIndividual = (student: Student) => {
    const entry = entryFor(student);
    if (!validateYear()) return;
    if (!entry.grade) {
      ctx.notify('Please select a conduct grade before saving.', 'error');
      return;
    }
    if (entry.comments.length > 500) {
      ctx.notify('Behavioral comment exceeds 500 character limit.', 'error');
      return;
    }
    setSavingIds((current) => ({ ...current, [student.student_id]: true }));
    void ctx
      .saveAction(
        async () => {
          await ctx.request('/teacher/conduct', 'POST', {
            student_id: student.student_id,
            term: ctx.conductTerm,
            academic_year: ctx.conductAcademicYear,
            grade: entry.grade,
            rating: entry.rating,
            comments: entry.comments,
          });
        },
        'Conduct grade saved successfully!',
      )
      .finally(() => setSavingIds((current) => ({ ...current, [student.student_id]: false })));
  };

  const saveAll = () => {
    if (!validateYear()) return;
    const invalid = students.some((student) => {
      const entry = entryFor(student);
      return !entry.grade || entry.comments.length > 500;
    });
    if (invalid) {
      ctx.notify('All students must have a grade selected and comments under 500 characters.', 'error');
      return;
    }
    void ctx.saveAction(async () => {
      const grades = students.map((student) => {
        const entry = entryFor(student);
        return {
          student_id: student.student_id,
          term: ctx.conductTerm,
          academic_year: ctx.conductAcademicYear,
          grade: entry.grade,
          rating: entry.rating,
          comments: entry.comments,
        };
      });
      await ctx.request('/teacher/conduct/bulk', 'POST', { grades });
    }, 'All conduct grades saved successfully!');
  };

  const addObservation = (student: Student, conductId: number) => {
    const text = newCommentText.trim();
    const { isValid, errors } = validateForm(
      { comment: text },
      { comment: [v.required('Comment'), v.maxLength(500, 'Comment')] },
    );
    if (!isValid) {
      ctx.notify(errors.comment ?? 'Invalid comment.', 'error');
      return;
    }
    void ctx.saveAction(async () => {
      await ctx.request(`/teacher/conduct/${conductId}/comment`, 'POST', {
        comment: text,
        subject: 'Behavioral Progress Observation',
      });
    }, 'Observation comment added!').then(() => {
      setAddingCommentFor(null);
      setNewCommentText('');
    });
  };

  return (
    <View>
      <SectionHeader
        title="Conduct & Behavioral Evaluation"
        subtitle="Track student discipline, assign conduct ratings (A–F), and record behavioral notes"
        right={
          <Button
            label={ctx.saving ? 'Saving...' : 'Save All'}
            onPress={saveAll}
            disabled={ctx.saving || students.length === 0}
            loading={ctx.saving}
            icon={commonIcons.save}
          />
        }
      />

      <Card style={{ marginBottom: 14 }}>
        <TText style={[styles.label, { color: colors.muted }]}>Selected Class</TText>
        <TText style={[styles.className, { color: colors.text }]}>
          {ctx.activeClass ? classTitle(ctx.activeClass) : 'No class selected'}
        </TText>
        <TText style={[styles.label, { color: colors.muted, marginTop: 14 }]}>Academic Term</TText>
        <View style={styles.chipRow}>
          {TERM_OPTIONS.map((term) => (
            <ChoiceChip
              key={term.id}
              label={term.label}
              selected={ctx.conductTerm === term.id}
              onPress={() => ctx.setConductTerm(term.id)}
            />
          ))}
        </View>
        <Field
          label="Academic Year"
          value={ctx.conductAcademicYear}
          onChangeText={(value) => {
            ctx.setConductAcademicYear(value);
            if (yearError) setYearError('');
          }}
          placeholder="e.g. 2025"
          keyboardType="numeric"
          error={yearError}
        />
      </Card>

      {students.length === 0 ? (
        <Card>
          <EmptyState
            icon={{ ios: 'person.3', android: 'groups' }}
            title="No students"
            message="No students enrolled in this class."
          />
        </Card>
      ) : (
        students.map((student) => {
          const entry = entryFor(student);
          const isSaving = Boolean(savingIds[student.student_id]);
          const charCount = entry.comments.length;
          return (
            <ListCard key={student.student_id}>
              <View style={styles.studentHeader}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <TText style={[styles.studentName, { color: colors.text }]}>{studentName(student)}</TText>
                  <TText style={[styles.studentMeta, { color: colors.muted }]}>
                    {displayValue(student.student_number || `STU-${student.student_id}`)}
                  </TText>
                  <TText style={[styles.studentMeta, { color: colors.faint }]} numberOfLines={1}>
                    {displayValue(student.user?.email)}
                  </TText>
                </View>
                <View style={styles.starsRow}>
                  <TText style={[styles.ratingLabel, { color: colors.muted }]}>Rating:</TText>
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Pressable key={star} onPress={() => setRating(student.student_id, star)} hitSlop={4}>
                      <TText style={{ fontSize: 20, color: ratingColor(colors, star <= entry.rating) }}>★</TText>
                    </Pressable>
                  ))}
                </View>
              </View>

              <TText style={[styles.sectionLabel, { color: colors.muted }]}>Conduct Grade (A to F)</TText>
              <View style={styles.chipRow}>
                {conductGrades.map((grade) => {
                  const selected = entry.grade === grade;
                  return (
                    <Pressable
                      key={grade}
                      onPress={() => setGrade(student.student_id, grade)}
                      style={[
                        styles.gradeChip,
                        {
                          borderColor: selected ? GRADE_COLORS[grade] : colors.border,
                          backgroundColor: selected ? GRADE_COLORS[grade] : colors.surfaceAlt,
                        },
                      ]}>
                      <TText style={{ color: selected ? '#FFFFFF' : colors.text, fontSize: 13, fontWeight: '800' }}>
                        {grade}
                      </TText>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.rowBetween}>
                <TText style={[styles.sectionLabel, { color: colors.muted }]}>Behavioral Remarks & Notes</TText>
                <TText style={{ fontSize: 11, color: charCount > 500 ? colors.danger : colors.faint }}>
                  {charCount} / 500
                </TText>
              </View>
              <TTextInput
                value={entry.comments}
                onChangeText={(value) => setComments(student.student_id, value)}
                placeholder="Write behavioral observations, attitude notes, disciplinary remarks..."
                placeholderTextColor={colors.faint}
                multiline
                maxLength={500}
                style={[styles.commentsInput, { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text }]}
              />

              {entry.existingComments.length > 0 ? (
                <View style={{ marginTop: 10 }}>
                  <TText style={[styles.sectionLabel, { color: colors.muted, marginBottom: 6 }]}>Observation History:</TText>
                  {entry.existingComments.map((comment) => (
                    <View
                      key={comment.comment_id}
                      style={[styles.commentCard, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                      <View style={styles.rowBetween}>
                        <TText style={{ color: colors.muted, fontSize: 11, fontWeight: '700' }}>
                          {displayValue(comment.teacher?.user?.full_name || 'Teacher')}
                        </TText>
                        <TText style={{ color: colors.faint, fontSize: 10.5 }}>
                          {formatDisplayDate(comment.created_at)}
                        </TText>
                      </View>
                      <TText style={{ color: colors.text, fontSize: 12, lineHeight: 17, marginTop: 3 }}>
                        {displayValue(comment.comment)}
                      </TText>
                    </View>
                  ))}
                </View>
              ) : null}

              <View style={styles.actionsRow}>
                <Button
                  label={isSaving ? 'Saving...' : 'Save Record'}
                  onPress={() => saveIndividual(student)}
                  disabled={isSaving}
                  loading={isSaving}
                  style={{ flex: 1 }}
                />
                {entry.conductId ? (
                  <Button
                    label="+ Observation"
                    variant="secondary"
                    onPress={() => {
                      setAddingCommentFor(student.student_id);
                      setNewCommentText('');
                    }}
                    style={{ flex: 1 }}
                  />
                ) : null}
              </View>

              {addingCommentFor === student.student_id && entry.conductId ? (
                <View style={[styles.observationForm, { borderTopColor: colors.border }]}>
                  <View style={styles.rowBetween}>
                    <TText style={{ color: colors.text, fontSize: 12.5, fontWeight: '800' }}>Append Observation Log</TText>
                    <TText style={{ color: colors.faint, fontSize: 11 }}>{newCommentText.length} / 500</TText>
                  </View>
                  <TTextInput
                    value={newCommentText}
                    onChangeText={setNewCommentText}
                    placeholder="Note down specific incident, commendation, or improvement..."
                    placeholderTextColor={colors.faint}
                    multiline
                    maxLength={500}
                    style={[styles.commentsInput, { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text, marginTop: 8 }]}
                  />
                  <View style={[styles.actionsRow, { marginTop: 8 }]}>
                    <Button label="Cancel" variant="ghost" onPress={() => setAddingCommentFor(null)} style={{ flex: 1 }} />
                    <Button
                      label="Save Observation"
                      onPress={() => addObservation(student, Number(entry.conductId))}
                      disabled={ctx.saving || !newCommentText.trim()}
                      loading={ctx.saving}
                      style={{ flex: 1 }}
                    />
                  </View>
                </View>
              ) : null}
            </ListCard>
          );
        })
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 11.5, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 5 },
  className: { fontSize: 15, fontWeight: '800' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  studentHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 10 },
  studentName: { fontSize: 14.5, fontWeight: '800' },
  studentMeta: { fontSize: 11.5, marginTop: 2 },
  starsRow: { flexDirection: 'row', alignItems: 'center', gap: 1 },
  ratingLabel: { fontSize: 11, fontWeight: '700', marginRight: 4 },
  sectionLabel: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 7 },
  gradeChip: {
    minWidth: 42,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  commentsInput: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    minHeight: 64,
    textAlignVertical: 'top',
  },
  commentCard: { borderRadius: 10, borderWidth: 1, padding: 9, marginBottom: 6 },
  actionsRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  observationForm: { marginTop: 14, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
});
