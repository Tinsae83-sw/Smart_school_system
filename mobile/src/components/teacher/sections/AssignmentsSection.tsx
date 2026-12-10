import { Alert, Pressable, Switch, Text, TextInput, View } from 'react-native';

import type { SectionProps } from '@/features/teacher/context';
import { asArray, classTitle, displayValue, studentName, type Row } from '@/features/teacher/shared';

import { ClassPicker } from '../ClassPicker';
import { teacherStyles as styles } from '../styles';
import { Empty, Field, Panel, PickerChips, PrimaryButton, SubmissionGrade } from '../ui';

const asg = {
  dueBadge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, overflow: 'hidden' as const },
  dueBadgeText: { fontSize: 10.5, fontWeight: '800' as const },
  metaChip: { backgroundColor: '#E6F0F0', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  metaChipText: { color: '#0F5257', fontSize: 10.5, fontWeight: '700' as const },
};

function dueInfo(dueDate: unknown) {
  if (!dueDate) return null;
  const date = new Date(String(dueDate));
  if (Number.isNaN(date.getTime())) return null;
  const diff = Math.ceil((date.getTime() - new Date().getTime()) / 86400000);
  if (diff < 0) return { label: `Overdue by ${Math.abs(diff)}d`, bg: '#FDECEC', fg: '#B42318' };
  if (diff === 0) return { label: 'Due today', bg: '#FDECEC', fg: '#B42318' };
  if (diff === 1) return { label: 'Due tomorrow', bg: '#FEF6E0', fg: '#926F28' };
  if (diff <= 3) return { label: `Due in ${diff}d`, bg: '#FEF6E0', fg: '#926F28' };
  return { label: date.toLocaleDateString(), bg: '#E6F0F0', fg: '#0F5257' };
}

export function AssignmentsSection({ ctx }: SectionProps) {
  const {
    classes,
    students,
    selectedClassSubjectId,
    assignmentMode,
    setAssignmentMode,
    assignmentClassIds,
    setAssignmentClassIds,
    assignmentStudentIds,
    setAssignmentStudentIds,
    individualAssignmentTitles,
    setIndividualAssignmentTitles,
    form,
    setField,
    setForm,
    records,
    saving,
    saveAction,
    request,
  } = ctx;

  return (
    <>
      <ClassPicker ctx={ctx} />
      <Panel>
        <Text style={styles.panelTitle}>Create assignment</Text>
        <PickerChips
          options={[
            { id: 'class', label: 'Class assignment' },
            { id: 'individual', label: 'Individual assignments' },
          ]}
          selected={assignmentMode}
          onSelect={(value) => setAssignmentMode(String(value) as 'class' | 'individual')}
        />
        {assignmentMode === 'class' ? (
          <>
            <Text style={styles.fieldLabel}>Assign to classes</Text>
            <View style={styles.chips}>
              {classes.map((item) => {
                const selected = assignmentClassIds.includes(item.class_subject_id);
                return (
                  <Pressable
                    key={item.class_subject_id}
                    onPress={() =>
                      setAssignmentClassIds((current) =>
                        selected
                          ? current.filter((id) => id !== item.class_subject_id)
                          : [...current, item.class_subject_id],
                      )
                    }
                    style={[styles.chip, selected && styles.chipSelected]}>
                    <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                      {classTitle(item)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : (
          <>
            <Text style={styles.fieldLabel}>Select students · {assignmentStudentIds.length} selected</Text>
            {students.length ? students.map((student) => {
              const selected = assignmentStudentIds.includes(student.student_id);
              return (
                <View key={student.student_id} style={styles.listRow}>
                  <Pressable
                    onPress={() => setAssignmentStudentIds((current) =>
                      selected
                        ? current.filter((id) => id !== student.student_id)
                        : [...current, student.student_id],
                    )}
                    style={[styles.smallAction, selected && styles.chipSelected]}>
                    <Text style={[styles.smallActionText, selected && styles.chipTextSelected]}>
                      {selected ? 'Selected' : 'Select'}
                    </Text>
                  </Pressable>
                  <Text style={[styles.rowTitle, styles.flex]}>{studentName(student)}</Text>
                  {selected ? (
                    <TextInput
                      value={individualAssignmentTitles[student.student_id] || ''}
                      onChangeText={(value) =>
                        setIndividualAssignmentTitles((current) => ({ ...current, [student.student_id]: value }))
                      }
                      placeholder="Assignment title"
                      style={styles.scoreInput}
                    />
                  ) : null}
                </View>
              );
            }) : <Empty text="Choose a class to load its students." />}
          </>
        )}
        <Field label="Title" value={form.assignment_title || ''} onChangeText={(value) => setField('assignment_title', value)} />
        <Field label="Description" value={form.assignment_description || ''} onChangeText={(value) => setField('assignment_description', value)} multiline />
        <Field label="Due date (YYYY-MM-DD)" value={form.assignment_due || ''} onChangeText={(value) => setField('assignment_due', value)} placeholder="2026-12-01" />
        <Field label="Maximum score" value={form.assignment_score || '100'} onChangeText={(value) => setField('assignment_score', value)} keyboardType="numeric" />
        <View style={styles.switchRow}>
          <Text style={[styles.rowTitle, styles.flex]}>Allow resubmissions</Text>
          <Switch
            value={form.assignment_resubmission === 'true'}
            onValueChange={(value) => setField('assignment_resubmission', String(value))}
            trackColor={{ true: '#0F5257' }}
          />
        </View>
        {form.assignment_resubmission === 'true' ? (
          <>
            <Field
              label="Resubmission deadline (optional)"
              value={form.assignment_resubmission_deadline || ''}
              onChangeText={(value) => setField('assignment_resubmission_deadline', value)}
              placeholder="2026-12-05"
            />
            <Field
              label="Maximum resubmissions"
              value={form.assignment_max_resubmissions || '1'}
              onChangeText={(value) => setField('assignment_max_resubmissions', value)}
              keyboardType="numeric"
            />
          </>
        ) : null}
        <PrimaryButton
          label={saving ? 'Creating…' : 'Create assignment'}
          disabled={
            saving ||
            !form.assignment_title?.trim() ||
            !form.assignment_due ||
            (assignmentMode === 'class'
              ? assignmentClassIds.length === 0
              : !selectedClassSubjectId || assignmentStudentIds.length === 0)
          }
          onPress={() =>
            void saveAction(async () => {
              if (!form.assignment_title || form.assignment_title.trim().length < 3) {
                throw new Error('Assignment title must be at least 3 characters.');
              }
              const due = new Date(form.assignment_due);
              if (Number.isNaN(due.getTime()) || due <= new Date()) {
                throw new Error('Choose a due date in the future.');
              }
              const maxScore = Number(form.assignment_score || 100);
              if (!Number.isFinite(maxScore) || maxScore < 1 || maxScore > 1000) {
                throw new Error('Maximum score must be between 1 and 1000.');
              }
              const allowResubmission = form.assignment_resubmission === 'true';
              const resubmissionDeadline = form.assignment_resubmission_deadline
                ? new Date(form.assignment_resubmission_deadline)
                : null;
              if (
                allowResubmission &&
                resubmissionDeadline &&
                (Number.isNaN(resubmissionDeadline.getTime()) || resubmissionDeadline <= due)
              ) {
                throw new Error('Resubmission deadline must be after the original due date.');
              }
              const maxResubmissions = Number(form.assignment_max_resubmissions || 1);
              if (allowResubmission && (!Number.isInteger(maxResubmissions) || maxResubmissions < 1 || maxResubmissions > 10)) {
                throw new Error('Maximum resubmissions must be a whole number from 1 to 10.');
              }
              if (assignmentMode === 'individual') {
                const individualAssignments = assignmentStudentIds.map((studentId) => {
                  const title = (individualAssignmentTitles[studentId] || form.assignment_title).trim();
                  if (title.length < 3 || title.length > 200) {
                    throw new Error('Each individual assignment title must be between 3 and 200 characters.');
                  }
                  return {
                    student_id: studentId,
                    title,
                    description: form.assignment_description?.trim() || null,
                    due_date: due.toISOString(),
                    max_score: maxScore,
                  };
                });
                await request('/teacher/assignments', 'POST', {
                  class_subject_id: selectedClassSubjectId,
                  due_date: due.toISOString(),
                  max_score: maxScore,
                  description: form.assignment_description?.trim() || null,
                  allow_resubmission: allowResubmission,
                  individual_assignments: individualAssignments,
                });
              } else {
                await request('/teacher/assignments', 'POST', {
                  class_subject_ids: assignmentClassIds,
                  title: form.assignment_title.trim(),
                  description: form.assignment_description?.trim() || null,
                  due_date: due.toISOString(),
                  max_score: maxScore,
                  attachments: [],
                  allow_resubmission: allowResubmission,
                  resubmission_deadline: allowResubmission && resubmissionDeadline
                    ? resubmissionDeadline.toISOString()
                    : null,
                  max_resubmissions: allowResubmission ? maxResubmissions : 1,
                });
              }
              setForm((current) => ({
                ...current,
                assignment_title: '',
                assignment_description: '',
                assignment_due: '',
              }));
              setAssignmentStudentIds([]);
              setIndividualAssignmentTitles({});
            }, 'Assignment created.')
          }
        />
      </Panel>
      <Panel>
        <Text style={styles.panelTitle}>Assignments and submissions</Text>
        <Text style={styles.muted}>{records.length} assignment{records.length === 1 ? '' : 's'} · {records.reduce((sum, a) => sum + asArray<Row>(a.submissions).length, 0)} submissions</Text>
        {records.length ? (
          records.map((assignment) => {
            const submissions = asArray<Row>(assignment.submissions);
            const due = dueInfo(assignment.due_date);
            return (
            <View key={assignment.assignment_id} style={styles.listCard}>
              <View style={styles.rowBetween}>
                <Text style={[styles.rowTitle, styles.flex]}>{displayValue(assignment.title)}</Text>
                {due ? (
                  <View style={[asg.dueBadge, { backgroundColor: due.bg }]}>
                    <Text style={[asg.dueBadgeText, { color: due.fg }]}>{due.label}</Text>
                  </View>
                ) : null}
              </View>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                <View style={asg.metaChip}>
                  <Text style={asg.metaChipText}>Max {displayValue(assignment.max_score)} pts</Text>
                </View>
                <View style={asg.metaChip}>
                  <Text style={asg.metaChipText}>{submissions.length} submission{submissions.length === 1 ? '' : 's'}</Text>
                </View>
                {assignment.allow_resubmission ? (
                  <View style={asg.metaChip}>
                    <Text style={asg.metaChipText}>Resubmissions on</Text>
                  </View>
                ) : null}
              </View>
              {assignment.description ? <Text style={styles.bodyText}>{displayValue(assignment.description)}</Text> : null}
              {submissions.map((submission) => (
                <SubmissionGrade
                  key={submission.submission_id}
                  submission={submission}
                  maxScore={Number(assignment.max_score || 100)}
                  saving={saving}
                  onSave={(score, feedback) =>
                    void saveAction(
                      () =>
                        request(`/teacher/assignments/${assignment.assignment_id}/grade`, 'POST', {
                          submission_id: submission.submission_id,
                          score,
                          feedback,
                        }).then(() => undefined),
                      'Submission graded.',
                    )
                  }
                />
              ))}
              <PrimaryButton
                label="Delete assignment"
                secondary
                onPress={() =>
                  Alert.alert('Delete assignment?', 'This cannot be undone.', [
                    { text: 'Cancel', style: 'cancel' },
                    {
                      text: 'Delete',
                      style: 'destructive',
                      onPress: () =>
                        void saveAction(
                          () => request(`/teacher/assignments/${assignment.assignment_id}`, 'DELETE').then(() => undefined),
                          'Assignment deleted.',
                        ),
                    },
                  ])
                }
              />
            </View>
            );
          })
        ) : (
          <Empty text="No assignments have been created yet." />
        )}
      </Panel>
    </>
  );
}
