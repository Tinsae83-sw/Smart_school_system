import { useEffect, useMemo, useState } from 'react';
import { Alert, Linking, Pressable, StyleSheet, View } from 'react-native';

import { API_BASE } from '@/lib/teacher-api';
import { useMobileT } from '@/lib/use-mobile-translate';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Icon,
  ProgressBar,
  SectionHeader,
  StatusBadge,
  TText,
  TTextInput,
} from '@/components/student/ui';

import type { SectionProps } from '../context';
import { commonIcons } from '../icons';
import { v, validateForm, type ValidationRules } from '@/lib/validation';
import {
  asArray,
  computeLetterGrade,
  formatDisplayDate,
  formatDisplayDateTime,
  getStudentRoster,
  studentName,
  type Row,
  type Student,
} from '../shared';
import { ChoiceChip, ListCard, ToggleRow, useStudentTheme } from '../ui';

type Tab = 'list' | 'create' | 'grade';
type ScopeFilter = 'ALL' | 'CLASS' | 'INDIVIDUAL';

type IndividualExtra = { max_score: string; due_date: string; description: string };
type GradingEntry = { score: string; feedback: string; isSaving?: boolean };

function boolField(value: string | undefined) {
  return value === 'true' || value === '1';
}

export function AssignmentsSection({ ctx }: SectionProps) {
  const { colors } = useStudentTheme();
  const t = useMobileT();
  const assignments = asArray<Row>(ctx.records);

  const [tab, setTab] = useState<Tab>('list');
  const [selectedAssignmentId, setSelectedAssignmentId] = useState<number | null>(null);
  const [grading, setGrading] = useState<Record<number, GradingEntry>>({});
  const [listSearch, setListSearch] = useState('');
  const [listScopeFilter, setListScopeFilter] = useState<ScopeFilter>('ALL');
  const [listClassFilter, setListClassFilter] = useState('ALL');
  const [showErrors, setShowErrors] = useState(false);

  // Individual-mode class + roster (frontend keeps its own picker separate from the header class chips)
  const [individualClassSubjectId, setIndividualClassSubjectId] = useState<number | ''>(
    ctx.selectedClassSubjectId ?? ctx.classes[0]?.class_subject_id ?? '',
  );
  const [individualRoster, setIndividualRoster] = useState<Student[]>([]);
  const [rosterLoading, setRosterLoading] = useState(false);
  const [studentSearch, setStudentSearch] = useState('');
  const [individualExtra, setIndividualExtra] = useState<Record<number, IndividualExtra>>({});

  const form = (key: string, fallback = '') => ctx.form[key] ?? fallback;
  const scope = ctx.assignmentMode;

  const selectedAssignment = assignments.find((a) => a.assignment_id === selectedAssignmentId) ?? null;

  // Default the grade tab selection to the first assignment
  useEffect(() => {
    queueMicrotask(() => {
      if (selectedAssignmentId === null && assignments.length > 0) {
        setSelectedAssignmentId(assignments[0].assignment_id);
      }
    });
  }, [assignments, selectedAssignmentId]);

  // Load roster whenever the individual-mode class changes
  useEffect(() => {
    if (!individualClassSubjectId || !ctx.token) return;
    const selected = ctx.classes.find((c) => c.class_subject_id === individualClassSubjectId);
    const classId = selected?.class_id ?? selected?.school_class?.class_id;
    if (!classId) return;
    if (individualClassSubjectId === ctx.selectedClassSubjectId) {
      queueMicrotask(() => setIndividualRoster(ctx.students));
      return;
    }
    let active = true;
    queueMicrotask(() => {
      if (active) setRosterLoading(true);
    });
    void ctx
      .request(`/teacher/classes/${classId}/roster`, 'GET')
      .then((roster) => {
        if (active) setIndividualRoster(getStudentRoster(roster));
      })
      .catch((error) => ctx.handleError(error))
      .finally(() => {
        if (active) setRosterLoading(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [individualClassSubjectId, ctx.selectedClassSubjectId]);

  // Seed grading inputs from existing grades whenever the selection/records change
  useEffect(() => {
    if (!selectedAssignment?.submissions) return;
    const initial: Record<number, GradingEntry> = {};
    for (const sub of asArray<Row>(selectedAssignment.submissions)) {
      initial[sub.submission_id] = {
        score: sub.grade?.score !== undefined && sub.grade?.score !== null ? String(sub.grade.score) : '',
        feedback: sub.grade?.feedback || '',
      };
    }
    queueMicrotask(() => setGrading(initial));
  }, [selectedAssignmentId, ctx.records]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Individual student selection helpers ──────────────────────────────────

  function toggleStudent(student: Student) {
    const id = student.student_id;
    const selected = ctx.assignmentStudentIds.includes(id);
    if (selected) {
      ctx.setAssignmentStudentIds(ctx.assignmentStudentIds.filter((sid) => sid !== id));
      ctx.setIndividualAssignmentTitles((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      setIndividualExtra((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      return;
    }
    const firstName = (studentName(student).split(' ')[0] || 'Custom');
    ctx.setAssignmentStudentIds([...ctx.assignmentStudentIds, id]);
    ctx.setIndividualAssignmentTitles({
      ...ctx.individualAssignmentTitles,
      [id]: form('title') ? `${form('title')} - ${firstName}` : '',
    });
    setIndividualExtra((prev) => ({
      ...prev,
      [id]: {
        max_score: form('max_score') || '100',
        due_date: form('due_date'),
        description: form('description'),
      },
    }));
  }

  function selectAllStudents(select: boolean) {
    if (!select) {
      ctx.setAssignmentStudentIds([]);
      ctx.setIndividualAssignmentTitles({});
      setIndividualExtra({});
      return;
    }
    const titles: Record<number, string> = {};
    const extras: Record<number, IndividualExtra> = {};
    for (const student of individualRoster) {
      const firstName = (studentName(student).split(' ')[0] || 'Topic');
      titles[student.student_id] = form('title') ? `${form('title')} - ${firstName}` : '';
      extras[student.student_id] = {
        max_score: form('max_score') || '100',
        due_date: form('due_date'),
        description: form('description'),
      };
    }
    ctx.setAssignmentStudentIds(individualRoster.map((s) => s.student_id));
    ctx.setIndividualAssignmentTitles(titles);
    setIndividualExtra(extras);
  }

  function handleIndividualClassChange(classSubjectId: number) {
    setIndividualClassSubjectId(classSubjectId);
    ctx.setAssignmentStudentIds([]);
    ctx.setIndividualAssignmentTitles({});
    setIndividualExtra({});
    setStudentSearch('');
  }

  // ── Validation (mirrors the web page) ─────────────────────────────────────

  const validationErrors = useMemo(() => {
    const errors: string[] = [];
    const dueDate = form('due_date');
    const maxScore = parseFloat(form('max_score', '100'));
    const allowResub = boolField(form('allow_resubmission'));

    if (scope === 'class') {
      if (ctx.assignmentClassIds.length === 0) {
        errors.push('Please select at least one class to receive this assignment.');
      }
      const title = form('title').trim();
      if (!title) errors.push('Assignment title is required.');
      else if (title.length < 3) errors.push('Title must be at least 3 characters.');
      else if (title.length > 200) errors.push('Title cannot exceed 200 characters.');
    } else {
      if (!individualClassSubjectId) {
        errors.push('Please choose a class to assign students from.');
      }
      if (ctx.assignmentStudentIds.length === 0) {
        errors.push('Select at least one student to give an individual assignment.');
      } else {
        for (const id of ctx.assignmentStudentIds) {
          const student = individualRoster.find((s) => s.student_id === id);
          const name = student ? studentName(student) : `Student #${id}`;
          const title = (ctx.individualAssignmentTitles[id] ?? '').trim();
          if (!title || title.length < 3) {
            errors.push(`Title for ${name} must be at least 3 characters.`);
          }
          const extra = individualExtra[id];
          const score = extra?.max_score ? parseFloat(extra.max_score) : NaN;
          if (extra?.max_score && (isNaN(score) || score <= 0 || score > 100)) {
            errors.push(`Score for ${name} must be between 1 and 100.`);
          }
          if (extra?.due_date && isNaN(new Date(extra.due_date).getTime())) {
            errors.push(`Due date for ${name} is invalid.`);
          }
        }
      }
    }

    if (!dueDate) {
      errors.push('Due date is required.');
    } else {
      const dueDateObj = new Date(dueDate);
      if (isNaN(dueDateObj.getTime())) {
        errors.push('Please enter a valid due date.');
      } else if (dueDateObj <= new Date()) {
        errors.push('Due date must be set in the future.');
      }
    }

    if (!form('max_score') || isNaN(maxScore) || maxScore <= 0 || maxScore > 100) {
      errors.push('Maximum score must be a number between 1 and 100.');
    }

    const resubDeadline = form('resubmission_deadline');
    if (allowResub && resubDeadline) {
      const resubDate = new Date(resubDeadline);
      const dueDateObj = new Date(dueDate);
      if (!isNaN(resubDate.getTime()) && !isNaN(dueDateObj.getTime()) && resubDate <= dueDateObj) {
        errors.push('Resubmission deadline must be after the original due date.');
      }
    }

    if (allowResub) {
      const resubCount = parseInt(form('max_resubmissions', '1'), 10);
      if (!Number.isInteger(resubCount) || resubCount < 1 || resubCount > 10) {
        errors.push('Max resubmissions must be a whole number between 1 and 10.');
      }
    }

    if (form('description').length > 5000) {
      errors.push('Instructions must be at most 5000 characters.');
    }

    return errors;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    scope,
    ctx.assignmentClassIds,
    ctx.assignmentStudentIds,
    ctx.individualAssignmentTitles,
    ctx.form,
    individualClassSubjectId,
    individualRoster,
    individualExtra,
  ]);

  function resetCreateForm() {
    for (const key of [
      'title',
      'due_date',
      'description',
      'resubmission_deadline',
    ]) {
      ctx.setField(key, '');
    }
    ctx.setField('max_score', '100');
    ctx.setField('allow_resubmission', 'false');
    ctx.setField('max_resubmissions', '1');
    ctx.setAssignmentStudentIds([]);
    ctx.setIndividualAssignmentTitles({});
    setIndividualExtra({});
    setShowErrors(false);
  }

  function handleCreate() {
    setShowErrors(true);
    if (validationErrors.length > 0) {
      ctx.notify('Please correct the highlighted validation errors.', 'error');
      return;
    }

    const dueDateIso = new Date(form('due_date')).toISOString();
    const allowResub = boolField(form('allow_resubmission'));
    const resubDeadline = form('resubmission_deadline');

    const payload: Row =
      scope === 'class'
        ? {
            class_subject_ids: ctx.assignmentClassIds,
            title: form('title').trim(),
            description: form('description').trim() || null,
            due_date: dueDateIso,
            max_score: parseFloat(form('max_score', '100')),
            attachments: [],
            allow_resubmission: allowResub,
            resubmission_deadline:
              allowResub && resubDeadline ? new Date(resubDeadline).toISOString() : null,
            max_resubmissions: parseInt(form('max_resubmissions', '1'), 10) || 1,
          }
        : {
            class_subject_id: individualClassSubjectId,
            due_date: dueDateIso,
            max_score: parseFloat(form('max_score', '100')),
            description: form('description').trim() || null,
            allow_resubmission: allowResub,
            individual_assignments: ctx.assignmentStudentIds.map((id) => {
              const extra = individualExtra[id] ?? { max_score: '', due_date: '', description: '' };
              const score = extra.max_score ? parseFloat(extra.max_score) : NaN;
              return {
                student_id: id,
                title: (ctx.individualAssignmentTitles[id] ?? '').trim(),
                description: extra.description.trim() || form('description').trim() || null,
                max_score: !isNaN(score) ? score : parseFloat(form('max_score', '100')),
                due_date: extra.due_date
                  ? new Date(extra.due_date).toISOString()
                  : dueDateIso,
              };
            }),
          };

    const expectedCount =
      scope === 'class' ? ctx.assignmentClassIds.length : ctx.assignmentStudentIds.length;
    const successMessage =
      scope === 'class'
        ? expectedCount > 1
          ? `Successfully created assignment across ${expectedCount} classes!`
          : 'Assignment created successfully!'
        : `Successfully published ${expectedCount} individual assignments with custom titles!`;

    void ctx.saveAction(async () => {
      await ctx.request('/teacher/assignments', 'POST', payload);
      resetCreateForm();
      setTab('list');
    }, successMessage);
  }

  function handleDelete(assignmentId: number) {
    Alert.alert(
      t('Delete Assignment'),
      t('Are you sure you want to delete this assignment? All submissions will also be deleted.'),
      [
        { text: t('Cancel'), style: 'cancel' },
        {
          text: t('Delete'),
          style: 'destructive',
          onPress: () => {
            void ctx.saveAction(async () => {
              await ctx.request(`/teacher/assignments/${assignmentId}`, 'DELETE');
              ctx.setRecords((prev) => prev.filter((a) => a.assignment_id !== assignmentId));
              if (selectedAssignmentId === assignmentId) {
                setSelectedAssignmentId(assignments[0]?.assignment_id ?? null);
              }
            }, 'Assignment deleted successfully!');
          },
        },
      ],
    );
  }

  async function handleGrade(submissionId: number) {
    if (!selectedAssignment) return;
    const entry = grading[submissionId];
    const maxScore = Number(selectedAssignment.max_score ?? 100);
    const rules: ValidationRules = {
      score: [v.required('Score'), v.number({ label: 'Score', min: 0, max: maxScore })],
      feedback: [v.maxLength(2000, 'Feedback')],
    };
    const { isValid, errors } = validateForm(
      { score: entry?.score ?? '', feedback: entry?.feedback ?? '' },
      rules,
    );
    if (!isValid) {
      ctx.notify(Object.values(errors)[0], 'error');
      return;
    }
    const scoreNum = parseFloat(entry?.score ?? '');
    setGrading((prev) => ({
      ...prev,
      [submissionId]: { ...prev[submissionId], isSaving: true },
    }));
    try {
      await ctx.request(`/teacher/assignments/${selectedAssignment.assignment_id}/grade`, 'POST', {
        submission_id: submissionId,
        score: scoreNum,
        letter_grade: computeLetterGrade(scoreNum, maxScore),
        feedback: (entry?.feedback ?? '').trim(),
      });
      // refresh() clears the notice, so the message has to come after it.
      ctx.refresh();
      ctx.notify('Submission graded successfully!', 'success');
    } catch (error) {
      await ctx.handleError(error);
    } finally {
      setGrading((prev) => ({
        ...prev,
        [submissionId]: { ...prev[submissionId], isSaving: false },
      }));
    }
  }

  // ── Filtered list ─────────────────────────────────────────────────────────

  const filteredAssignments = useMemo(() => {
    const query = listSearch.trim().toLowerCase();
    return assignments.filter((assign) => {
      const isIndividual = assign.student_id !== null && assign.student_id !== undefined;
      if (listScopeFilter === 'CLASS' && isIndividual) return false;
      if (listScopeFilter === 'INDIVIDUAL' && !isIndividual) return false;
      if (listClassFilter !== 'ALL' && assign.class_subject_id !== Number(listClassFilter)) return false;
      if (!query) return true;
      const cs = assign.class_subject ?? {};
      return Boolean(
        String(assign.title ?? '').toLowerCase().includes(query) ||
          String(assign.description ?? '').toLowerCase().includes(query) ||
          String(assign.student?.user?.full_name ?? '').toLowerCase().includes(query) ||
          String(assign.student?.student_number ?? '').toLowerCase().includes(query) ||
          String(cs.school_class?.class_name ?? '').toLowerCase().includes(query) ||
          String(cs.subject?.subject_name ?? '').toLowerCase().includes(query),
      );
    });
  }, [assignments, listScopeFilter, listClassFilter, listSearch]);

  const filteredRoster = useMemo(() => {
    const term = studentSearch.trim().toLowerCase();
    if (!term) return individualRoster;
    return individualRoster.filter((s) =>
      studentName(s).toLowerCase().includes(term) ||
      String(s.student_number ?? '').toLowerCase().includes(term),
    );
  }, [individualRoster, studentSearch]);

  // ── Render helpers ────────────────────────────────────────────────────────

  const fieldError = (needle: string) =>
    showErrors ? validationErrors.find((e) => e.toLowerCase().includes(needle)) : undefined;

  const errorBox = showErrors && validationErrors.length > 0 ? (
    <View style={[styles.errorBox, { borderColor: colors.dangerBorder, backgroundColor: colors.dangerSoft }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 }}>
        <Icon ios="exclamationmark.triangle" android="warning" size={15} color={colors.danger} />
        <TText style={{ color: colors.danger, fontSize: 13, fontWeight: '800' }}>Validation Errors:</TText>
      </View>
      {validationErrors.map((err, i) => (
        <TText key={i} style={{ color: colors.danger, fontSize: 11.5, fontWeight: '600', marginTop: 2 }}>
          • {err}
        </TText>
      ))}
    </View>
  ) : null;

  const tabs: { id: Tab; label: string }[] = [
    { id: 'list', label: `All Assignments (${assignments.length})` },
    { id: 'create', label: '+ Create Assignment' },
    { id: 'grade', label: 'Grade Submissions' },
  ];

  return (
    <View>
      <SectionHeader
        title="Assignments & Assessments"
        subtitle="Create multi-class coursework, assign individualized topics, and grade submissions."
      />

      <View style={styles.tabRow}>
        {tabs.map((item) => (
          <ChoiceChip
            key={item.id}
            label={item.label}
            selected={tab === item.id}
            onPress={() => setTab(item.id)}
          />
        ))}
      </View>

      {/* ── LIST TAB ─────────────────────────────────────────────────────── */}
      {tab === 'list' ? (
        <View>
          <ListCard>
            <TTextInput
              value={listSearch}
              onChangeText={setListSearch}
              placeholder="Search by title, student name, class or subject..."
              placeholderTextColor={colors.faint}
              style={[styles.searchInput, { borderColor: colors.border, backgroundColor: colors.surfaceAlt, color: colors.text }]}
            />
            <View style={styles.filterRow}>
              {(['ALL', 'CLASS', 'INDIVIDUAL'] as ScopeFilter[]).map((value) => (
                <ChoiceChip
                  key={value}
                  label={value === 'ALL' ? 'All Scopes' : value === 'CLASS' ? 'Class-wide' : 'Individual'}
                  selected={listScopeFilter === value}
                  onPress={() => setListScopeFilter(value)}
                />
              ))}
            </View>
            <View style={styles.filterRow}>
              <ChoiceChip
                label="All Classes"
                selected={listClassFilter === 'ALL'}
                onPress={() => setListClassFilter('ALL')}
              />
              {ctx.classes.map((cls) => (
                <ChoiceChip
                  key={cls.class_subject_id}
                  label={`${cls.school_class?.class_name ?? `Class ${cls.class_id}`} · ${cls.subject?.subject_name ?? ''}`}
                  selected={listClassFilter === String(cls.class_subject_id)}
                  onPress={() => setListClassFilter(String(cls.class_subject_id))}
                />
              ))}
            </View>
          </ListCard>

          {filteredAssignments.length === 0 ? (
            <Card>
              <EmptyState
                icon={commonIcons.file}
                title="No assignments found"
                message={
                  assignments.length === 0
                    ? "You haven't created any assignments yet. Switch to 'Create Assignment' to publish your first coursework."
                    : 'No assignments match the selected filter or search term.'
                }
              />
              {assignments.length === 0 ? (
                <Button label="Create First Assignment" onPress={() => setTab('create')} style={{ marginTop: 4 }} />
              ) : null}
            </Card>
          ) : (
            filteredAssignments.map((assign) => {
              const submissions = asArray<Row>(assign.submissions);
              const total = submissions.length;
              const graded = submissions.filter((s) => s.grade !== null && s.grade !== undefined).length;
              const isOverdue = new Date(assign.due_date) < new Date();
              const isIndividual = assign.student_id !== null && assign.student_id !== undefined;
              const cs = assign.class_subject ?? {};

              return (
                <ListCard key={assign.assignment_id}>
                  <View style={styles.badgeRow}>
                    {isIndividual ? (
                      <Badge tone="info">Individual Task</Badge>
                    ) : (
                      <Badge tone="primary">Class Assignment</Badge>
                    )}
                    <StatusBadge value={isOverdue ? 'OVERDUE' : 'ACTIVE'} />
                  </View>

                  {isIndividual && assign.student ? (
                    <View style={[styles.studentBox, { borderColor: colors.border, backgroundColor: colors.surfaceAlt }]}>
                      <TText style={{ color: colors.muted, fontSize: 10, fontWeight: '800', letterSpacing: 0.6 }}>
                        ASSIGNED TO STUDENT
                      </TText>
                      <TText style={{ color: colors.text, fontSize: 13.5, fontWeight: '800', marginTop: 3 }}>
                        {assign.student.user?.full_name ?? 'Assigned Student'}
                      </TText>
                      <TText style={{ color: colors.muted, fontSize: 11, marginTop: 1 }}>
                        {assign.student.student_number ?? `ID: ${assign.student.student_id}`}
                      </TText>
                    </View>
                  ) : null}

                  <TText style={{ color: colors.text, fontSize: 15.5, fontWeight: '800', marginTop: 6 }}>
                    {assign.title}
                  </TText>
                  <TText style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>
                    {cs.school_class?.class_name ?? '—'} • {cs.subject?.subject_name ?? '—'}
                  </TText>
                  {assign.description ? (
                    <TText numberOfLines={2} style={{ color: colors.muted, fontSize: 12, marginTop: 6, lineHeight: 17 }}>
                      {assign.description}
                    </TText>
                  ) : null}

                  <View style={styles.dueRow}>
                    <TText style={{ color: colors.muted, fontSize: 12 }}>
                      Due: <TText style={{ color: colors.text, fontWeight: '700' }}>{formatDisplayDate(assign.due_date)}</TText>
                    </TText>
                    <TText style={{ color: colors.muted, fontSize: 12 }}>
                      Max: <TText style={{ color: colors.text, fontWeight: '700' }}>{assign.max_score} pts</TText>
                    </TText>
                  </View>

                  <View style={[styles.submissionBox, { backgroundColor: colors.surfaceAlt }]}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
                      <TText style={{ color: colors.text, fontSize: 11.5, fontWeight: '700' }}>Submissions</TText>
                      <TText style={{ color: colors.muted, fontSize: 11.5, fontWeight: '700' }}>
                        {graded} / {total} Graded
                      </TText>
                    </View>
                    <ProgressBar value={total > 0 ? (graded / total) * 100 : 0} height={6} />
                  </View>

                  <View style={styles.cardActions}>
                    <Button
                      label="Delete"
                      variant="danger"
                      onPress={() => handleDelete(assign.assignment_id)}
                      style={styles.actionButton}
                      labelStyle={{ fontSize: 12 }}
                    />
                    <Button
                      label={`Grade (${total})`}
                      onPress={() => {
                        setSelectedAssignmentId(assign.assignment_id);
                        setTab('grade');
                      }}
                      style={styles.actionButton}
                      labelStyle={{ fontSize: 12 }}
                    />
                  </View>
                </ListCard>
              );
            })
          )}
        </View>
      ) : null}

      {/* ── CREATE TAB ───────────────────────────────────────────────────── */}
      {tab === 'create' ? (
        <Card>
          <TText style={{ color: colors.text, fontSize: 17, fontWeight: '800' }}>Create New Assignment</TText>
          <TText style={{ color: colors.muted, fontSize: 12, marginTop: 4, marginBottom: 14, lineHeight: 17 }}>
            Publish coursework for multiple classes at once, or assign individual custom topics to specific students.
          </TText>

          {errorBox}

          <TText style={styles.label}>Assignment Target Scope *</TText>
          <View style={styles.scopeRow}>
            {(
              [
                { id: 'class' as const, title: 'Entire Class / Multiple Classes', desc: 'Distribute the same assignment across one or several classes you teach' },
                { id: 'individual' as const, title: 'Individual Students (Different Titles)', desc: 'Assign customized topics and individual titles to specific students' },
              ]
            ).map((option) => {
              const selected = scope === option.id;
              return (
                <Pressable
                  key={option.id}
                  onPress={() => ctx.setAssignmentMode(option.id)}
                  style={[
                    styles.scopeCard,
                    {
                      borderColor: selected ? colors.primary : colors.border,
                      backgroundColor: selected ? colors.primarySoft : colors.surfaceAlt,
                    },
                  ]}>
                  <Icon
                    {...(option.id === 'class' ? commonIcons.users : commonIcons.user)}
                    size={20}
                    color={selected ? colors.primary : colors.muted}
                  />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <TText style={{ color: colors.text, fontSize: 12.5, fontWeight: '800' }}>{option.title}</TText>
                    <TText style={{ color: colors.muted, fontSize: 10.5, marginTop: 3, lineHeight: 14 }}>{option.desc}</TText>
                  </View>
                </Pressable>
              );
            })}
          </View>

          {scope === 'class' ? (
            <View style={[styles.panel, { borderColor: colors.border, backgroundColor: colors.surfaceAlt }]}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <TText style={[styles.label, { marginBottom: 0 }]}>Select Target Classes *</TText>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Pressable onPress={() => ctx.setAssignmentClassIds(ctx.classes.map((c) => c.class_subject_id))}>
                    <TText style={{ color: colors.primary, fontSize: 11.5, fontWeight: '700' }}>Select All</TText>
                  </Pressable>
                  <Pressable onPress={() => ctx.setAssignmentClassIds([])}>
                    <TText style={{ color: colors.muted, fontSize: 11.5, fontWeight: '700' }}>Clear</TText>
                  </Pressable>
                </View>
              </View>
              <TText style={{ color: colors.muted, fontSize: 11, marginBottom: 10 }}>
                Select one or more classes to publish this assignment simultaneously.
              </TText>
              {ctx.classes.map((cls) => {
                const checked = ctx.assignmentClassIds.includes(cls.class_subject_id);
                return (
                  <Pressable
                    key={cls.class_subject_id}
                    onPress={() => {
                      ctx.setAssignmentClassIds(
                        checked
                          ? ctx.assignmentClassIds.filter((id) => id !== cls.class_subject_id)
                          : [...ctx.assignmentClassIds, cls.class_subject_id],
                      );
                      setShowErrors(false);
                    }}
                    style={[
                      styles.checkRow,
                      {
                        borderColor: checked ? colors.primary : colors.border,
                        backgroundColor: checked ? colors.surface : 'transparent',
                      },
                    ]}>
                    <Icon
                      ios={checked ? 'checkmark.square.fill' : 'square'}
                      android={checked ? 'check_box' : 'check_box_outline_blank'}
                      size={17}
                      color={checked ? colors.primary : colors.faint}
                    />
                    <View style={{ flex: 1 }}>
                      <TText style={{ color: colors.text, fontSize: 12, fontWeight: '800' }}>
                        {cls.school_class?.class_name ?? `Class ${cls.class_id}`}
                      </TText>
                      <TText style={{ color: colors.muted, fontSize: 11 }}>{cls.subject?.subject_name ?? '—'}</TText>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ) : (
            <View style={[styles.panel, { borderColor: colors.border, backgroundColor: colors.surfaceAlt }]}>
              <TText style={styles.label}>Step 1: Choose Class & Subject *</TText>
              <View style={styles.filterRow}>
                {ctx.classes.map((cls) => (
                  <ChoiceChip
                    key={cls.class_subject_id}
                    label={`${cls.school_class?.class_name ?? `Class ${cls.class_id}`} · ${cls.subject?.subject_name ?? ''}`}
                    selected={individualClassSubjectId === cls.class_subject_id}
                    onPress={() => handleIndividualClassChange(cls.class_subject_id)}
                  />
                ))}
              </View>

              <TText style={styles.label}>Search Students in Class</TText>
              <TTextInput
                value={studentSearch}
                onChangeText={setStudentSearch}
                placeholder="Filter by student name or ID..."
                placeholderTextColor={colors.faint}
                style={[styles.searchInput, { borderColor: colors.border, backgroundColor: colors.surface, color: colors.text }]}
              />

              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10, marginBottom: 8 }}>
                <TText style={[styles.label, { marginBottom: 0, flex: 1 }]}>
                  Step 2: Select Students ({ctx.assignmentStudentIds.length} selected)
                </TText>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Pressable onPress={() => selectAllStudents(true)}>
                    <TText style={{ color: colors.primary, fontSize: 11.5, fontWeight: '700' }}>Select All</TText>
                  </Pressable>
                  <Pressable onPress={() => selectAllStudents(false)}>
                    <TText style={{ color: colors.muted, fontSize: 11.5, fontWeight: '700' }}>Clear</TText>
                  </Pressable>
                </View>
              </View>

              {rosterLoading ? (
                <TText style={{ color: colors.muted, fontSize: 12, textAlign: 'center', paddingVertical: 18 }}>
                  Loading class student roster...
                </TText>
              ) : filteredRoster.length === 0 ? (
                <TText style={{ color: colors.muted, fontSize: 12, textAlign: 'center', paddingVertical: 18 }}>
                  No students currently enrolled in this class.
                </TText>
              ) : (
                filteredRoster.map((student) => {
                  const id = student.student_id;
                  const selected = ctx.assignmentStudentIds.includes(id);
                  const title = ctx.individualAssignmentTitles[id] ?? '';
                  const firstName = studentName(student).split(' ')[0] || 'Student';
                  return (
                    <View
                      key={id}
                      style={[
                        styles.studentCard,
                        {
                          borderColor: selected ? colors.primary : colors.border,
                          backgroundColor: colors.surface,
                        },
                      ]}>
                      <Pressable onPress={() => toggleStudent(student)} style={styles.checkRowInner}>
                        <Icon
                          ios={selected ? 'checkmark.square.fill' : 'square'}
                          android={selected ? 'check_box' : 'check_box_outline_blank'}
                          size={17}
                          color={selected ? colors.primary : colors.faint}
                        />
                        <View style={{ flex: 1 }}>
                          <TText style={{ color: colors.text, fontSize: 12.5, fontWeight: '800' }}>
                            {studentName(student)}
                          </TText>
                          <TText style={{ color: colors.muted, fontSize: 10.5 }}>
                            {student.student_number ?? `STU-${id}`}
                          </TText>
                        </View>
                        {selected ? (
                          <Badge tone="info">Custom Topic</Badge>
                        ) : null}
                      </Pressable>
                      {selected ? (
                        <View style={{ marginTop: 10, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }}>
                          <TText style={{ color: colors.muted, fontSize: 11, fontWeight: '700', marginBottom: 5 }}>
                            Individual Title for {firstName} *
                          </TText>
                          <TTextInput
                            value={title}
                            onChangeText={(value) =>
                              ctx.setIndividualAssignmentTitles({ ...ctx.individualAssignmentTitles, [id]: value })
                            }
                            placeholder={`e.g. Case Study Topic for ${studentName(student)}`}
                            placeholderTextColor={colors.faint}
                            style={[
                              styles.titleInput,
                              {
                                borderColor: title.trim().length >= 3 ? colors.border : colors.dangerBorder,
                                backgroundColor: colors.surfaceAlt,
                                color: colors.text,
                              },
                            ]}
                          />
                          {title.trim().length < 3 ? (
                            <TText style={{ color: colors.danger, fontSize: 10, marginTop: 3 }}>
                              Title must be between 3 and 200 characters.
                            </TText>
                          ) : null}
                          <View style={styles.extraRow}>
                            <View style={{ flex: 1 }}>
                              <TText style={{ color: colors.muted, fontSize: 10.5, fontWeight: '700', marginBottom: 4 }}>
                                Max Score
                              </TText>
                              <TTextInput
                                value={individualExtra[id]?.max_score ?? ''}
                                onChangeText={(value) =>
                                  setIndividualExtra((prev) => ({
                                    ...prev,
                                    [id]: { max_score: value, due_date: prev[id]?.due_date ?? '', description: prev[id]?.description ?? '' },
                                  }))
                                }
                                keyboardType="decimal-pad"
                                placeholder="100"
                                placeholderTextColor={colors.faint}
                                style={[styles.miniInput, { borderColor: colors.border, backgroundColor: colors.surfaceAlt, color: colors.text }]}
                              />
                            </View>
                            <View style={{ flex: 1.6 }}>
                              <TText style={{ color: colors.muted, fontSize: 10.5, fontWeight: '700', marginBottom: 4 }}>
                                Due Date (optional)
                              </TText>
                              <TTextInput
                                value={individualExtra[id]?.due_date ?? ''}
                                onChangeText={(value) =>
                                  setIndividualExtra((prev) => ({
                                    ...prev,
                                    [id]: { max_score: prev[id]?.max_score ?? '', due_date: value, description: prev[id]?.description ?? '' },
                                  }))
                                }
                                placeholder="YYYY-MM-DD"
                                placeholderTextColor={colors.faint}
                                style={[styles.miniInput, { borderColor: colors.border, backgroundColor: colors.surfaceAlt, color: colors.text }]}
                              />
                            </View>
                          </View>
                        </View>
                      ) : null}
                    </View>
                  );
                })
              )}
            </View>
          )}

          <Field
            label={scope === 'class' ? 'Assignment Title *' : 'Base Title / Project Theme (Optional Default)'}
            value={form('title')}
            maxLength={200}
            onChangeText={(value) => ctx.setField('title', value)}
            placeholder={
              scope === 'class'
                ? 'e.g., Midterm Project: Ecosystems Research Report'
                : 'e.g., Biology Individual Case Studies (Used as default prefix)'
            }
          />
          {showErrors && scope === 'class' && form('title').trim() && validationErrors.some((e) => e.includes('Title')) ? (
            <TText style={{ color: colors.danger, fontSize: 11, marginTop: -8, marginBottom: 10 }}>{validationErrors.find((e) => e.includes('Title'))}</TText>
          ) : null}

          <View style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Field
                label="Due Date *"
                value={form('due_date')}
                onChangeText={(value) => ctx.setField('due_date', value)}
                placeholder="YYYY-MM-DD or ISO datetime"
                error={fieldError('due date')}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                label="Maximum Points *"
                value={form('max_score', '100')}
                onChangeText={(value) => ctx.setField('max_score', value)}
                placeholder="100"
                keyboardType="decimal-pad"
                error={fieldError('maximum score')}
              />
            </View>
          </View>
          <TText style={{ color: colors.faint, fontSize: 10.5, marginTop: -8, marginBottom: 12 }}>
            Due date must be in the future. Score scale 1 - 100 points.
          </TText>

          <Field
            label="Instructions & Grading Rubric"
            value={form('description')}
            onChangeText={(value) => ctx.setField('description', value)}
            placeholder="Specify requirements, submission format, and grading criteria..."
            multiline
            maxLength={5000}
            error={fieldError('instructions')}
          />

          <ListCard>
            <ToggleRow
              label="Allow Resubmission"
              description="Enable students to submit revised drafts if needed."
              value={boolField(form('allow_resubmission'))}
              onValueChange={(value) => ctx.setField('allow_resubmission', value ? 'true' : 'false')}
            />
            {boolField(form('allow_resubmission')) ? (
              <View style={{ marginTop: 8, gap: 10 }}>
                <Field
                  label="Resubmission Deadline"
                  value={form('resubmission_deadline')}
                  onChangeText={(value) => ctx.setField('resubmission_deadline', value)}
                  placeholder="YYYY-MM-DD or ISO datetime"
                  error={fieldError('resubmission deadline')}
                />
                <Field
                  label="Max Resubmissions Allowed"
                  value={form('max_resubmissions', '1')}
                  onChangeText={(value) => ctx.setField('max_resubmissions', value)}
                  placeholder="1"
                  keyboardType="decimal-pad"
                  error={fieldError('max resubmissions')}
                />
              </View>
            ) : null}
          </ListCard>

          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
            <Button label="Cancel" variant="ghost" onPress={() => setTab('list')} style={{ flex: 1 }} />
            <Button
              label={
                scope === 'class'
                  ? ctx.assignmentClassIds.length > 1
                    ? `Publish to ${ctx.assignmentClassIds.length} Classes`
                    : 'Publish Assignment'
                  : `Publish ${ctx.assignmentStudentIds.length} Individual Assignments`
              }
              onPress={handleCreate}
              loading={ctx.saving}
              disabled={ctx.saving}
              style={{ flex: 2 }}
            />
          </View>
        </Card>
      ) : null}

      {/* ── GRADE TAB ────────────────────────────────────────────────────── */}
      {tab === 'grade' ? (
        <View>
          <ListCard>
            <TText style={[styles.label, { marginBottom: 10 }]}>Select Assignment to Grade</TText>
            {assignments.length === 0 ? (
              <TText style={{ color: colors.muted, fontSize: 12 }}>No assignments available.</TText>
            ) : (
              assignments.map((assign) => {
                const selected = selectedAssignmentId === assign.assignment_id;
                const cs = assign.class_subject ?? {};
                return (
                  <Pressable
                    key={assign.assignment_id}
                    onPress={() => setSelectedAssignmentId(assign.assignment_id)}
                    style={[
                      styles.pickerRow,
                      {
                        borderColor: selected ? colors.primary : colors.border,
                        backgroundColor: selected ? colors.primarySoft : 'transparent',
                      },
                    ]}>
                    <Icon
                      ios={selected ? 'checkmark.circle.fill' : 'circle'}
                      android={selected ? 'radio_button_checked' : 'radio_button_unchecked'}
                      size={16}
                      color={selected ? colors.primary : colors.faint}
                    />
                    <TText numberOfLines={2} style={{ flex: 1, color: colors.text, fontSize: 12, fontWeight: '600' }}>
                      {assign.student_id ? '[Individual] ' : '[Class] '}
                      {assign.title} ({cs.school_class?.class_name ?? '—'} • Due: {formatDisplayDate(assign.due_date)})
                    </TText>
                  </Pressable>
                );
              })
            )}
          </ListCard>

          {selectedAssignment ? (
            <View>
              <Card style={{ marginBottom: 14 }}>
                <View style={styles.badgeRow}>
                  {selectedAssignment.student_id ? (
                    <Badge tone="info">Individual Assignment</Badge>
                  ) : (
                    <Badge tone="primary">Class Assignment</Badge>
                  )}
                  <TText style={{ color: colors.faint, fontSize: 11 }}>
                    Due: {formatDisplayDateTime(selectedAssignment.due_date)}
                  </TText>
                </View>
                <TText style={{ color: colors.text, fontSize: 17, fontWeight: '800', marginTop: 6 }}>
                  {selectedAssignment.title}
                </TText>
                <TText style={{ color: colors.muted, fontSize: 11.5, marginTop: 4 }}>
                  Class: {selectedAssignment.class_subject?.school_class?.class_name ?? '—'} • Subject:{' '}
                  {selectedAssignment.class_subject?.subject?.subject_name ?? '—'} • Max:{' '}
                  {selectedAssignment.max_score} pts
                </TText>
                <View style={[styles.gradedSummary, { backgroundColor: colors.successSoft, borderColor: colors.successBorder }]}>
                  <TText style={{ color: colors.success, fontSize: 11, fontWeight: '800' }}>SUBMISSIONS</TText>
                  <TText style={{ color: colors.text, fontSize: 16, fontWeight: '800', marginTop: 2 }}>
                    {asArray<Row>(selectedAssignment.submissions).filter((s) => s.grade).length} /{' '}
                    {asArray<Row>(selectedAssignment.submissions).length} Graded
                  </TText>
                </View>
              </Card>

              {asArray<Row>(selectedAssignment.submissions).length === 0 ? (
                <Card>
                  <EmptyState
                    icon={commonIcons.inbox}
                    title="No submissions yet"
                    message="No student submissions recorded yet for this assignment."
                  />
                </Card>
              ) : (
                asArray<Row>(selectedAssignment.submissions).map((sub) => {
                  const entry = grading[sub.submission_id] ?? { score: '', feedback: '' };
                  const isSaving = entry.isSaving ?? false;
                  const scoreNum = parseFloat(entry.score);
                  const maxScore = Number(selectedAssignment.max_score ?? 100);
                  const hasValidScore = !isNaN(scoreNum) && scoreNum >= 0 && scoreNum <= maxScore;
                  const letter = entry.score !== '' && hasValidScore ? computeLetterGrade(scoreNum, maxScore) : '-';
                  const fileUrl = sub.file_url
                    ? String(sub.file_url).startsWith('http')
                      ? String(sub.file_url)
                      : `${API_BASE}${sub.file_url}`
                    : null;

                  return (
                    <Card key={sub.submission_id} style={{ marginBottom: 14 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                        <View style={{ flex: 1 }}>
                          <TText style={{ color: colors.text, fontSize: 14.5, fontWeight: '800' }}>
                            {sub.student?.user?.full_name ?? sub.student?.full_name ?? 'Student'}
                          </TText>
                          <TText style={{ color: colors.faint, fontSize: 11, marginTop: 2 }}>
                            {sub.student?.student_number ?? `STU-${sub.student_id}`}
                          </TText>
                        </View>
                        <TText style={{ color: colors.faint, fontSize: 10.5 }}>
                          {formatDisplayDateTime(sub.submitted_at)}
                        </TText>
                      </View>

                      {sub.content ? (
                        <View style={[styles.workBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                          <TText style={{ color: colors.faint, fontSize: 10.5, fontWeight: '800', marginBottom: 4 }}>
                            STUDENT WORK / TEXT
                          </TText>
                          <TText style={{ color: colors.text, fontSize: 12.5, lineHeight: 18 }}>{sub.content}</TText>
                        </View>
                      ) : null}

                      {fileUrl ? (
                        <Pressable
                          onPress={() => void Linking.openURL(fileUrl).catch(() => ctx.notify('Could not open attachment.', 'error'))}
                          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 }}>
                          <Icon {...commonIcons.attach} size={14} color={colors.primary} />
                          <TText style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>
                            View Attached Submission Document
                          </TText>
                        </Pressable>
                      ) : null}

                      <View style={{ marginTop: 12, gap: 10 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
                          <View style={{ flex: 1 }}>
                            <TText style={styles.miniLabel}>Score (out of {maxScore})</TText>
                            <TTextInput
                              value={entry.score}
                              onChangeText={(value) =>
                                setGrading((prev) => ({
                                  ...prev,
                                  [sub.submission_id]: { ...entry, score: value },
                                }))
                              }
                              keyboardType="decimal-pad"
                              placeholder="0"
                              placeholderTextColor={colors.faint}
                              style={[
                                styles.scoreInput,
                                {
                                  borderColor: entry.score !== '' && !hasValidScore ? colors.dangerBorder : colors.border,
                                  backgroundColor: colors.surfaceAlt,
                                  color: colors.text,
                                },
                              ]}
                            />
                            {entry.score !== '' && !hasValidScore ? (
                              <TText style={{ color: colors.danger, fontSize: 10, marginTop: 3 }}>
                                Score must be between 0 and {maxScore}.
                              </TText>
                            ) : null}
                          </View>
                          <View style={{ alignItems: 'center', minWidth: 44 }}>
                            <TText style={[styles.miniLabel, { textAlign: 'center' }]}>Grade</TText>
                            <View style={[styles.letterBox, { borderColor: colors.border, backgroundColor: colors.surface }]}>
                              <TText style={{ color: colors.primary, fontSize: 15, fontWeight: '800' }}>{letter}</TText>
                            </View>
                          </View>
                        </View>

                        <View>
                          <TText style={styles.miniLabel}>Feedback / Teacher Comments</TText>
                          <TTextInput
                            value={entry.feedback}
                            onChangeText={(value) =>
                              setGrading((prev) => ({
                                ...prev,
                                [sub.submission_id]: { ...entry, feedback: value },
                              }))
                            }
                            placeholder="Constructive feedback to student..."
                            placeholderTextColor={colors.faint}
                            multiline
                            maxLength={2000}
                            style={[styles.feedbackInput, { borderColor: colors.border, backgroundColor: colors.surfaceAlt, color: colors.text }]}
                          />
                        </View>

                        <View style={{ alignItems: 'flex-end' }}>
                          <Button
                            label={isSaving ? 'Saving...' : sub.grade ? 'Update Grade' : 'Save Grade'}
                            onPress={() => void handleGrade(sub.submission_id)}
                            loading={isSaving}
                            disabled={isSaving || (entry.score !== '' && !hasValidScore)}
                            style={{ minHeight: 40, paddingHorizontal: 20 }}
                            labelStyle={{ fontSize: 12.5 }}
                          />
                        </View>
                      </View>
                    </Card>
                  );
                })
              )}
            </View>
          ) : (
            <Card>
              <EmptyState
                icon={commonIcons.file}
                title="Select an assignment"
                message="Please select an assignment to view submissions."
              />
            </Card>
          )}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tabRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  searchInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 10,
    fontSize: 13,
  },
  label: {
    fontSize: 13,
    fontWeight: '800',
    marginBottom: 8,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  studentBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    marginTop: 8,
  },
  dueRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(128,128,128,0.25)',
  },
  submissionBox: {
    borderRadius: 12,
    padding: 10,
    marginTop: 12,
  },
  cardActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(128,128,128,0.25)',
  },
  actionButton: {
    flex: 0,
    minHeight: 36,
    paddingHorizontal: 14,
  },
  errorBox: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    marginBottom: 14,
  },
  scopeRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  scopeCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderWidth: 1.5,
    borderRadius: 14,
    padding: 12,
  },
  panel: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    marginBottom: 16,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    padding: 11,
    marginBottom: 8,
  },
  checkRowInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  studentCard: {
    borderWidth: 1.5,
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
  },
  titleInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 8,
    fontSize: 12,
  },
  extraRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 10,
  },
  miniInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 12,
  },
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderRadius: 12,
    padding: 11,
    marginBottom: 8,
  },
  gradedSummary: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginTop: 14,
    alignItems: 'center',
  },
  workBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 11,
    marginTop: 10,
  },
  miniLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: 5,
  },
  scoreInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    fontWeight: '700',
  },
  letterBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  feedbackInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 12,
    minHeight: 64,
    textAlignVertical: 'top',
  },
});
