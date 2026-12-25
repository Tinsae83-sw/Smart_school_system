import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  Badge,
  Button,
  Card,
  Chips,
  EmptyState,
  Icon,
  SectionHeader,
  StatCard,
  StatusBadge,
  TText,
} from '@/components/student/ui';
import { useStudentTheme } from '@/components/student/theme';
import { fileNameOf } from '@/lib/file-url';
import { studentApi } from '@/lib/student-api';

import type { SectionProps } from '../context';
import { commonIcons } from '../icons';
import { asArray, formatDisplayDate, formatDisplayDateTime, type Row } from '../shared';

const NOW = Date.now();
const allowedExtensions = ['pdf', 'docx', 'doc', 'jpg', 'jpeg', 'png'];
const maxFileSize = 10 * 1024 * 1024;

type Filter = 'ALL' | 'OPEN' | 'OVERDUE' | 'SUBMITTED' | 'GRADED';

const filterOptions: { id: Filter; label: string }[] = [
  { id: 'ALL', label: 'All' },
  { id: 'OPEN', label: 'Open' },
  { id: 'OVERDUE', label: 'Overdue' },
  { id: 'SUBMITTED', label: 'Submitted' },
  { id: 'GRADED', label: 'Graded' },
];

export function AssignmentsSection({ ctx }: SectionProps) {
  const { colors } = useStudentTheme();
  const [filter, setFilter] = useState<Filter>('ALL');
  const [pickerFor, setPickerFor] = useState<number | null>(null);

  const assignments = asArray<Row>(ctx.records);

  const counts: Record<Filter, number> = {
    ALL: assignments.length,
    OPEN: assignments.filter((a) => a.status === 'OPEN').length,
    OVERDUE: assignments.filter((a) => a.status === 'OVERDUE').length,
    SUBMITTED: assignments.filter((a) => a.status === 'SUBMITTED').length,
    GRADED: assignments.filter((a) => a.status === 'GRADED').length,
  };

  const filtered = filter === 'ALL' ? assignments : assignments.filter((a) => a.status === filter);

  const chooseFile = (assignmentId: number) => {
    setPickerFor(assignmentId);
    void ctx.selectDocument();
  };

  const submitAssignment = (assignment: Row) => {
    const id = Number(assignment.assignment_id);
    const file = pickerFor === id ? ctx.messageFile : null;
    if (!file) {
      ctx.notify('Please choose a file before submitting.', 'error');
      return;
    }
    const extension = file.name.split('.').pop()?.toLowerCase() || '';
    if (!allowedExtensions.includes(extension)) {
      ctx.notify(`Invalid file format. Allowed: ${allowedExtensions.join(', ')}.`, 'error');
      return;
    }
    if (file.size && file.size > maxFileSize) {
      ctx.notify('File size must be 10MB or smaller.', 'error');
      return;
    }
    void ctx.saveAction(async () => {
      const body = ctx.uploadAsset(file, 'file');
      await studentApi(`/student/assignments/${id}/submit`, ctx.token!, {
        method: 'POST',
        body,
      });
      setPickerFor(null);
      ctx.setMessageFile(null);
    }, 'Submission successful!');
  };

  return (
    <View>
      <SectionHeader
        title="Assignments"
        subtitle="View open work and submit before deadlines."
      />

      <View style={styles.statsRow}>
        <StatCard label="Open" value={counts.OPEN} icon={commonIcons.file} tint="navy" />
        <StatCard label="Overdue" value={counts.OVERDUE} icon={commonIcons.alert} tint="danger" />
        <StatCard label="Submitted" value={counts.SUBMITTED} icon={commonIcons.check} tint="warning" />
        <StatCard label="Graded" value={counts.GRADED} icon={commonIcons.star} tint="success" />
      </View>

      <Chips
        options={filterOptions.map((option) => ({
          id: option.id,
          label: `${option.label} (${counts[option.id]})`,
        }))}
        selected={filter}
        onSelect={(id) => setFilter(id as Filter)}
      />

      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={commonIcons.file}
            title="No assignments"
            message="No assignments match the selected filter."
          />
        </Card>
      ) : (
        <View style={{ gap: 12 }}>
          {filtered.map((assignment) => {
            const id = Number(assignment.assignment_id);
            const submission = assignment.submission as Row | null | undefined;
            const dueDate = new Date(String(assignment.due_date));
            const canSubmit = !Number.isNaN(dueDate.getTime()) && dueDate.getTime() > NOW;
            const isOverdue = !canSubmit && !submission;
            const file = pickerFor === id ? ctx.messageFile : null;
            const showSubmitArea = canSubmit || assignment.status === 'SUBMITTED';
            return (
              <Card key={assignment.assignment_id ?? id}>
                <View style={styles.assignmentHeader}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <TText style={{ color: colors.muted, fontSize: 11.5, fontWeight: '600' }}>
                      {assignment.subject || `Class ${assignment.class_id}`}
                    </TText>
                    <View style={styles.titleRow}>
                      <TText style={{ color: colors.text, fontSize: 15.5, fontWeight: '800', flex: 1 }} numberOfLines={2}>
                        {assignment.title ?? '—'}
                      </TText>
                      {assignment.is_individual ? (
                        <Badge tone="primary">Individual Task</Badge>
                      ) : null}
                    </View>
                  </View>
                  <StatusBadge value={assignment.status} />
                </View>

                {assignment.description ? (
                  <TText style={{ color: colors.text, fontSize: 13, lineHeight: 18, marginBottom: 10 }}>
                    {assignment.description}
                  </TText>
                ) : null}

                <View style={styles.metaRow}>
                  <TText style={{ color: colors.muted, fontSize: 12.5 }}>
                    Due{' '}
                    <TText style={{ color: colors.text, fontWeight: '700' }}>
                      {formatDisplayDate(assignment.due_date)}
                    </TText>
                  </TText>
                  <TText style={{ color: colors.muted, fontSize: 12.5 }}>
                    Max{' '}
                    <TText style={{ color: colors.text, fontWeight: '700' }}>
                      {assignment.max_score ?? '—'} pts
                    </TText>
                  </TText>
                  {isOverdue ? (
                    <TText style={{ color: colors.danger, fontSize: 12.5, fontWeight: '700' }}>Overdue</TText>
                  ) : null}
                </View>

                {asArray<string>(assignment.attachments).length > 0 ? (
                  <View style={{ marginTop: 12 }}>
                    <TText style={[styles.sectionLabel, { color: colors.muted }]}>RESOURCES</TText>
                    <View style={styles.chipWrap}>
                      {asArray<string>(assignment.attachments).map((attachment) => (
                        <Pressable
                          key={attachment}
                          accessibilityRole="link"
                          onPress={() => void ctx.openFile(attachment)}
                          style={({ pressed }) => [
                            styles.resourceChip,
                            { backgroundColor: colors.surfaceAlt, borderColor: colors.border, opacity: pressed ? 0.7 : 1 },
                          ]}>
                          <Icon {...commonIcons.file} size={14} color={colors.primary} />
                          <TText style={{ flexShrink: 1, color: colors.primary, fontSize: 11.5, fontWeight: '600' }} numberOfLines={1}>
                            {fileNameOf(attachment)}
                          </TText>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                ) : null}

                {showSubmitArea ? (
                  <View style={[styles.submitArea, { borderTopColor: colors.border }]}>
                    {file ? (
                      <View style={[styles.selectedFile, { backgroundColor: colors.surfaceAlt }]}>
                        <Icon {...commonIcons.file} size={15} color={colors.muted} />
                        <TText style={{ color: colors.text, fontSize: 12, flex: 1 }} numberOfLines={1}>
                          {file.name}
                          {file.size ? ` (${(file.size / 1024).toFixed(1)} KB)` : ''}
                        </TText>
                        <Pressable onPress={() => { setPickerFor(null); ctx.setMessageFile(null); }} hitSlop={8}>
                          <Icon {...commonIcons.close} size={14} color={colors.danger} />
                        </Pressable>
                      </View>
                    ) : null}
                    <View style={styles.submitButtons}>
                      <Button
                        label={file ? 'Change File' : 'Choose File'}
                        variant="secondary"
                        icon={commonIcons.attach}
                        onPress={() => chooseFile(id)}
                        style={{ flex: 1 }}
                      />
                      <Button
                        label={ctx.saving ? 'Submitting…' : submission ? 'Update Submission' : 'Submit'}
                        icon={commonIcons.check}
                        loading={ctx.saving}
                        onPress={() => submitAssignment(assignment)}
                        style={{ flex: 1 }}
                      />
                    </View>
                  </View>
                ) : null}

                {submission ? (
                  <View style={[styles.submissionBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                    <TText style={[styles.sectionLabel, { color: colors.muted }]}>SUBMISSION</TText>
                    {submission.file_url ? (
                      <Pressable
                        onPress={() => void ctx.openFile(submission.file_url)}
                        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, opacity: pressed ? 0.7 : 1 })}>
                        <Icon {...commonIcons.file} size={16} color={colors.primary} />
                        <TText numberOfLines={1} style={{ flex: 1, color: colors.primary, fontSize: 12.5, fontWeight: '700' }}>
                          {String(submission.file_url).split('/').pop() || String(submission.file_url)}
                        </TText>
                      </Pressable>
                    ) : null}
                    <TText style={{ color: colors.muted, fontSize: 11.5, marginTop: 6 }}>
                      Submitted: {formatDisplayDateTime(submission.submitted_at)}
                    </TText>
                    <TText style={{ color: colors.text, fontSize: 12.5, marginTop: 2 }}>
                      Status:{' '}
                      <TText style={{ fontWeight: '700', color: submission.is_late ? colors.danger : colors.success }}>
                        {submission.is_late ? 'Late' : 'On time'}
                      </TText>
                    </TText>
                    {submission.score != null ? (
                      <View style={[styles.gradeRow, { borderTopColor: colors.border }]}>
                        <TText style={{ color: colors.text, fontSize: 12.5 }}>
                          Score:{' '}
                          <TText style={{ fontWeight: '800' }}>
                            {submission.score}/{assignment.max_score ?? '—'}
                          </TText>
                        </TText>
                        {submission.grade ? (
                          <Badge tone="success">{String(submission.grade)}</Badge>
                        ) : null}
                      </View>
                    ) : null}
                    {submission.feedback ? (
                      <TText style={{ color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: 6 }}>
                        Feedback: {submission.feedback}
                      </TText>
                    ) : null}
                  </View>
                ) : null}
              </Card>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  statsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 14,
  },
  assignmentHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 3,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 4,
  },
  sectionLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.6,
    marginBottom: 8,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  resourceChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 5,
    maxWidth: '100%',
  },
  submitArea: {
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  selectedFile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 10,
    padding: 10,
  },
  submitButtons: {
    flexDirection: 'row',
    gap: 10,
  },
  submissionBox: {
    marginTop: 14,
    borderRadius: 12,
    borderWidth: 1,
    padding: 13,
  },
  gradeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: 10,
    paddingTop: 10,
  },
});
