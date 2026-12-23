import { useEffect, useState } from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';

import {
  Badge,
  Button,
  EmptyState,
  Icon,
  ProgressBar,
  SectionHeader,
  StatusBadge,
  TText,
  TTextInput,
} from '@/components/student/ui';

import type { SectionProps } from '../context';
import { commonIcons } from '../icons';
import { v } from '@/lib/validation';
import { assessmentTypes, asArray, computeLetterGrade, studentName, type Row } from '../shared';
import { ChoiceChip, ListCard, useStudentTheme } from '../ui';

export function GradesSection({ ctx }: SectionProps) {
  const { colors } = useStudentTheme();
  const [showConfirm, setShowConfirm] = useState(false);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);

  const maxScore = Math.max(1, parseFloat(ctx.gradeMax) || 20);
  const marks = asArray<Row>(ctx.data?.student_marks);
  const classId = ctx.classId ?? ctx.selectedClassSubjectId;
  const selectedClass = ctx.activeClass as Row | undefined;
  const resolvedSubjectId = selectedClass?.subject_id || selectedClass?.subject?.subject_id || 1;

  // Keep the max-score input in sync with the selected assessment type default.
  useEffect(() => {
    const found = assessmentTypes.find((item) => item.id === ctx.assessmentType);
    ctx.setGradeMax(String(found?.max ?? 20));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.assessmentType]);

  function gradeToDate(studentId: number, numScore: number, hasValue: boolean) {
    const record = marks.find((item) => item.student_id === studentId);
    const otherMarks = (record?.marks || {}) as Record<string, unknown>;
    let total = 0;
    let hasAny = false;

    if (record?.total !== undefined && Number(record.total) > 0) {
      return { value: Math.min(100, Math.round(Number(record.total))), hasAny: true };
    }
    Object.keys(otherMarks).forEach((key) => {
      if (key !== ctx.assessmentType && typeof otherMarks[key] === 'number') {
        total += Number(otherMarks[key]);
        hasAny = true;
      }
    });
    if (hasValue) {
      total += numScore;
      hasAny = true;
    }
    let value = Math.min(100, Math.max(0, Math.round(total)));
    if (value === 0 && hasValue) {
      value = Math.round((numScore / maxScore) * 100);
      hasAny = true;
    }
    return { value, hasAny };
  }

  function validateGrades() {
    const errors: string[] = [];
    if (!classId) errors.push('Please select a class.');
    if (ctx.students.length === 0) errors.push('No students enrolled in this class.');

    let hasEmpty = false;
    let hasOutOfRange = false;
    ctx.students.forEach((student) => {
      const val = ctx.gradeScores[student.student_id];
      if (val === '' || val === undefined) {
        hasEmpty = true;
      } else {
        const num = parseFloat(val);
        if (isNaN(num) || num < 0 || num > maxScore) hasOutOfRange = true;
      }
    });
    if (hasEmpty) errors.push('All student scores must be entered before saving.');
    if (hasOutOfRange) errors.push(`Scores must be between 0 and the maximum score of ${maxScore}.`);

    const maxScoreError = v.number({ label: 'Maximum score', min: 1, max: 1000, required: true })(ctx.gradeMax, {});
    if (maxScoreError) errors.push(maxScoreError);

    setValidationErrors(errors);
    return errors.length === 0;
  }

  async function saveGrades(submitForApproval: boolean) {
    if (!validateGrades()) return;
    await ctx.saveAction(async () => {
      const gradeEntries = ctx.students.map((student) => ({
        student_id: student.student_id,
        type: ctx.assessmentType,
        score: parseFloat(ctx.gradeScores[student.student_id] || '0'),
        class_id: classId,
      }));
      const marksArray = gradeEntries.map((entry) => ({
        student_id: entry.student_id,
        score: entry.score,
      }));
      await ctx.request('/teacher/grades/bulk', 'POST', {
        class_id: classId,
        subject_id: resolvedSubjectId,
        type: ctx.assessmentType,
        submit_for_approval: submitForApproval,
        grades: gradeEntries,
        marks: marksArray,
      });
      if (submitForApproval) {
        ctx.setGradeStatus('SUBMITTED');
      }
    }, submitForApproval ? 'Grades officially submitted to Department Head for approval!' : 'Grades saved as draft successfully!');
    setShowConfirm(false);
  }

  function letterTone(letter: string) {
    if (letter === 'A') return colors.success;
    if (letter === 'B') return colors.info;
    if (letter === 'C') return colors.warning;
    if (letter === 'D') return colors.warning;
    if (letter === 'F') return colors.danger;
    return colors.faint;
  }

  function gradeToDateTone(value: number) {
    if (value >= 80) return colors.success;
    if (value >= 65) return colors.info;
    if (value >= 50) return colors.warning;
    return colors.danger;
  }

  return (
    <View>
      <SectionHeader
        title="Grade Management"
        subtitle="Continuous Assessment (CA) & Exam Entry with Department Head Approval"
        right={<StatusBadge value={ctx.gradeStatus} />}
      />

      {/* Assessment type selector + max score */}
      <ListCard>
        <TText style={{ color: colors.text, fontSize: 12.5, fontWeight: '700', marginBottom: 10 }}>
          Assessment Type
        </TText>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 8 }}>
          {assessmentTypes.map((type) => (
            <ChoiceChip
              key={type.id}
              label={`${type.label} (/${type.max})`}
              selected={ctx.assessmentType === type.id}
              onPress={() => ctx.setAssessmentType(type.id)}
              icon={commonIcons.chart}
            />
          ))}
        </ScrollView>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14 }}>
          <View style={{ flex: 1 }}>
            <TText style={{ color: colors.text, fontSize: 12.5, fontWeight: '700', marginBottom: 7 }}>
              Maximum Score
            </TText>
            <TTextInput
              value={ctx.gradeMax}
              onChangeText={(value) => {
                ctx.setGradeMax(value);
                setValidationErrors((current) => current.filter((e) => !e.startsWith('Maximum score')));
              }}
              keyboardType="decimal-pad"
              placeholder="20"
              placeholderTextColor={colors.faint}
              style={{
                minHeight: 46,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.surface,
                paddingHorizontal: 14,
                color: colors.text,
                fontSize: 14,
                fontWeight: '700',
              }}
            />
          </View>
          <TText style={{ color: colors.faint, fontSize: 11, fontWeight: '700', marginTop: 24 }}>PTS</TText>
        </View>
      </ListCard>

      {validationErrors.length > 0 ? (
        <View
          style={{
            borderRadius: 14,
            borderWidth: 1,
            borderColor: colors.dangerBorder,
            backgroundColor: colors.dangerSoft,
            padding: 13,
            marginBottom: 10,
          }}>
          {validationErrors.map((error, index) => (
            <TText key={index} style={{ color: colors.danger, fontSize: 12.5, lineHeight: 18 }}>
              • {error}
            </TText>
          ))}
        </View>
      ) : null}

      {/* Score entry list */}
      <ListCard style={{ paddingVertical: 6 }}>
        <View style={{ paddingHorizontal: 8, paddingTop: 8, paddingBottom: 6 }}>
          <TText style={{ color: colors.text, fontSize: 15, fontWeight: '800' }}>
            Enter Student Scores
          </TText>
          <TText style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>
            {ctx.students.length} students · max {maxScore} pts
          </TText>
        </View>

        {ctx.students.length === 0 ? (
          <EmptyState
            icon={commonIcons.users}
            title="No students"
            message="No students found in this class."
          />
        ) : (
          ctx.students.map((student, index) => {
            const scoreVal = ctx.gradeScores[student.student_id];
            const numScore = parseFloat(scoreVal || '0');
            const hasValue = scoreVal !== '' && scoreVal !== undefined && !isNaN(numScore);
            const pct = hasValue ? Math.round((numScore / maxScore) * 100) : null;
            const letter = hasValue ? computeLetterGrade(numScore, maxScore) : '-';
            const isInvalid = hasValue && (numScore < 0 || numScore > maxScore);
            const toDate = gradeToDate(student.student_id, numScore, hasValue);

            return (
              <View
                key={student.student_id}
                style={{
                  borderTopWidth: index === 0 ? 0 : StyleSheet.hairlineWidth,
                  borderTopColor: colors.border,
                  paddingVertical: 12,
                  paddingHorizontal: 8,
                }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <TText numberOfLines={1} style={{ color: colors.text, fontSize: 13.5, fontWeight: '700' }}>
                      {index + 1}. {studentName(student)}
                    </TText>
                    <TText numberOfLines={1} style={{ color: colors.faint, fontSize: 11 }}>
                      {student.user?.email || student.student_number || `STU-${student.student_id}`}
                    </TText>
                  </View>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 6,
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: isInvalid ? colors.danger : colors.border,
                      backgroundColor: isInvalid ? colors.dangerSoft : colors.surfaceAlt,
                      paddingHorizontal: 10,
                      height: 40,
                    }}>
                    <TTextInput
                      value={scoreVal ?? ''}
                      onChangeText={(value) =>
                        ctx.setGradeScores((current) => ({ ...current, [student.student_id]: value }))
                      }
                      keyboardType="decimal-pad"
                      placeholder="0.0"
                      placeholderTextColor={colors.faint}
                      style={{
                        width: 56,
                        color: isInvalid ? colors.danger : colors.text,
                        fontSize: 13.5,
                        fontWeight: '700',
                        textAlign: 'center',
                      }}
                    />
                    <TText style={{ color: colors.faint, fontSize: 11, fontWeight: '700' }}>/ {maxScore}</TText>
                  </View>
                </View>

                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10, paddingLeft: 4 }}>
                  <TText style={{ color: colors.muted, fontSize: 11.5, fontWeight: '600', width: 78 }}>
                    {pct !== null ? `${pct}%` : '—'}
                  </TText>
                  <View
                    style={{
                      width: 26,
                      height: 26,
                      borderRadius: 13,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: colors.surfaceAlt,
                      borderWidth: 1,
                      borderColor: letter === '-' ? colors.border : letterTone(letter),
                    }}>
                    <TText style={{ color: letterTone(letter), fontSize: 11, fontWeight: '800' }}>{letter}</TText>
                  </View>
                  <View style={{ flex: 1, alignItems: 'flex-end' }}>
                    {toDate.hasAny ? (
                      <View style={{ alignItems: 'flex-end' }}>
                        <Badge tone={toDate.value >= 80 ? 'success' : toDate.value >= 65 ? 'info' : toDate.value >= 50 ? 'warning' : 'danger'}>
                          {toDate.value} / 100
                        </Badge>
                        <View style={{ width: 72, marginTop: 4 }}>
                          <ProgressBar value={toDate.value} color={gradeToDateTone(toDate.value)} height={5} />
                        </View>
                      </View>
                    ) : (
                      <TText style={{ color: colors.faint, fontSize: 11 }}>- / 100</TText>
                    )}
                  </View>
                </View>
              </View>
            );
          })
        )}
      </ListCard>

      {/* Actions */}
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
        <View style={{ flex: 1 }}>
          <Button
            label={ctx.saving ? 'Saving Draft...' : 'Save Draft'}
            variant="secondary"
            icon={commonIcons.save}
            disabled={ctx.saving || ctx.students.length === 0}
            onPress={() => void saveGrades(false)}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Button
            label="Submit for Approval"
            icon={commonIcons.send}
            disabled={ctx.saving || ctx.students.length === 0}
            onPress={() => {
              if (validateGrades()) setShowConfirm(true);
            }}
          />
        </View>
      </View>

      {/* Confirm submission modal */}
      <Modal visible={showConfirm} transparent animationType="fade" onRequestClose={() => setShowConfirm(false)}>
        <View style={modalStyles.overlay}>
          <View style={[modalStyles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View
              style={{
                width: 46,
                height: 46,
                borderRadius: 23,
                backgroundColor: colors.warningSoft,
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 12,
              }}>
              <Icon ios="exclamationmark.triangle" android="warning" size={22} color={colors.warning} />
            </View>
            <TText style={{ color: colors.text, fontSize: 16, fontWeight: '800', marginBottom: 6 }}>
              Submit Grades for Approval?
            </TText>
            <TText style={{ color: colors.muted, fontSize: 12.5, lineHeight: 18, marginBottom: 16 }}>
              You are about to submit the {ctx.assessmentType} grades for{' '}
              <TText style={{ color: colors.text, fontWeight: '700' }}>
                {selectedClass?.school_class?.class_name || 'selected class'}
              </TText>{' '}
              to the Department Head. Once approved, grades become final and cannot be modified without
              departmental authorization.
            </TText>
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
              <Button label="Cancel" variant="ghost" onPress={() => setShowConfirm(false)} style={{ minHeight: 40, paddingHorizontal: 14 }} />
              <Button
                label={ctx.saving ? 'Submitting...' : 'Confirm & Submit'}
                loading={ctx.saving}
                onPress={() => void saveGrades(true)}
                style={{ minHeight: 40, paddingHorizontal: 16 }}
              />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const modalStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 18,
    borderWidth: 1,
    padding: 20,
  },
});
