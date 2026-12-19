import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  Badge,
  Card,
  Chips,
  EmptyState,
  Icon,
  SectionHeader,
  StatCard,
  StatusBadge,
} from '@/components/student/ui';

import { fileNameOf } from '@/lib/file-url';

import type { SectionProps } from '../context';
import { commonIcons } from '../icons';
import { useParentT } from '../i18n';
import {
  asArray,
  childName,
  formatDisplayDate,
  formatDisplayDateTime,
  letterGradeTone,
  type Row,
} from '../shared';
import { useStudentTheme } from '../ui';

type Filter = 'all' | 'open' | 'submitted' | 'graded';

function filterOptions(t: ReturnType<typeof useParentT>) {
  return [
    { id: 'all' as Filter, label: t.common.all },
    { id: 'open' as Filter, label: t.common.open },
    { id: 'submitted' as Filter, label: t.common.submitted },
    { id: 'graded' as Filter, label: t.common.graded },
  ];
}

function isUnexcusedMissed(assignment: Row) {
  return assignment.status === 'CLOSED' && !assignment.submission;
}

function FileLink({ path, onOpen }: { path: string; onOpen: (path: string) => Promise<void> }) {
  const { colors } = useStudentTheme();
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => void onOpen(path)}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, opacity: pressed ? 0.7 : 1 })}>
      <Icon {...commonIcons.file} size={16} color={colors.muted} />
      <Text numberOfLines={1} style={{ flex: 1, color: colors.primary, fontSize: 12.5, fontWeight: '600' }}>
        {fileNameOf(path)}
      </Text>
    </Pressable>
  );
}

export function AssignmentsSection({ ctx }: SectionProps) {
  const { colors } = useStudentTheme();
  const t = useParentT();
  const a = t.assignments;
  const c = t.common;
  const [filter, setFilter] = useState<Filter>('all');
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const assignments = asArray<Row>(ctx.records);

  const missedDeadlines = assignments.filter(isUnexcusedMissed);

  const filteredAssignments =
    filter === 'all'
      ? assignments
      : assignments.filter((a) => {
          if (filter === 'open') return a.status === 'OPEN';
          if (filter === 'submitted') return a.status === 'SUBMITTED';
          if (filter === 'graded') return a.status === 'GRADED';
          return true;
        });

  const openCount = assignments.filter((a) => a.status === 'OPEN').length;
  const submittedCount = assignments.filter((a) => a.status === 'SUBMITTED').length;
  const gradedCount = assignments.filter((a) => a.status === 'GRADED').length;

  if (!ctx.selectedChild) {
    return (
      <EmptyState
        icon={{ ios: 'person.2', android: 'groups' }}
        title={t.dashboard.noChildSelected}
        message={a.linkChild}
      />
    );
  }

  return (
    <View>
      <SectionHeader
        title={a.title}
        subtitle={`${childName(ctx.selectedChild)}${ctx.selectedChild.class_name ? ` · ${ctx.selectedChild.class_name}` : ''}`}
      />

      {missedDeadlines.length > 0 ? (
        <Card style={{ marginBottom: 14, borderColor: colors.dangerBorder, backgroundColor: colors.dangerSoft }}>
          <View style={styles.alertRow}>
            <View style={[styles.alertIconWrap, { backgroundColor: colors.dangerBorder }]}>
              <Icon ios="exclamationmark.triangle.fill" android="warning" size={20} color={colors.danger} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ color: colors.danger, fontSize: 14, fontWeight: '800' }}>
                {a.missedDeadlines}
              </Text>
              <Text style={{ color: colors.text, fontSize: 12.5, lineHeight: 17, marginTop: 4 }}>
                {a.missedDeadlinesMsg.replace('{count}', String(missedDeadlines.length))}
              </Text>
              <View style={styles.alertChips}>
                {missedDeadlines.map((a) => (
                  <View
                    key={a.assignment_id}
                    style={{
                      borderRadius: 8,
                      backgroundColor: colors.dangerSoft,
                      borderWidth: 1,
                      borderColor: colors.dangerBorder,
                      paddingHorizontal: 8,
                      paddingVertical: 3,
                    }}>
                    <Text style={{ color: colors.danger, fontSize: 11, fontWeight: '700' }} numberOfLines={1}>
                      {a.title ?? '—'}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          </View>
        </Card>
      ) : null}

      <View style={styles.statsRow}>
        <StatCard label={c.open} value={openCount} icon={commonIcons.file} tint="navy" />
        <StatCard label={c.submitted} value={submittedCount} icon={commonIcons.check} tint="warning" />
        <StatCard label={c.graded} value={gradedCount} icon={commonIcons.star} tint="success" />
      </View>

      <Chips options={filterOptions(t)} selected={filter} onSelect={(id) => setFilter(id as Filter)} />

      {filteredAssignments.length === 0 ? (
        <Card>
          <EmptyState
            icon={{ ios: 'doc.text', android: 'assignment' }}
            title={a.noAssignments}
            message={a.noAssignmentsFilter}
          />
        </Card>
      ) : (
        <View style={{ gap: 10 }}>
          {filteredAssignments.map((assignment) => {
            const id = Number(assignment.assignment_id);
            const isExpanded = expandedId === id;
            const submission = assignment.submission as Row | null | undefined;
            return (
              <Card key={assignment.assignment_id ?? id} padded={false} style={{ overflow: 'hidden' }}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setExpandedId(isExpanded ? null : id)}
                  style={({ pressed }) => [styles.assignmentHeader, { opacity: pressed ? 0.8 : 1 }]}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ color: colors.text, fontSize: 14.5, fontWeight: '700' }}>
                      {assignment.title ?? '—'}
                    </Text>
                    <Text style={{ color: colors.muted, fontSize: 12, marginTop: 3 }}>
                      {[assignment.subject, assignment.teacher_name].filter(Boolean).join(' · ')}
                    </Text>
                    <View style={styles.assignmentMeta}>
                      <Text style={{ color: colors.muted, fontSize: 12 }}>
                        {c.due}: <Text style={{ fontWeight: '600', color: colors.text }}>{formatDisplayDate(assignment.due_date)}</Text>
                      </Text>
                      {assignment.max_score != null ? (
                        <Text style={{ color: colors.muted, fontSize: 12 }}>
                          {a.maxScore} <Text style={{ fontWeight: '600', color: colors.text }}>{assignment.max_score}{a.pts}</Text>
                        </Text>
                      ) : null}
                    </View>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 6 }}>
                    {isUnexcusedMissed(assignment) ? (
                      <Badge tone="danger">{a.notSubmitted}</Badge>
                    ) : (
                      <StatusBadge value={assignment.status} />
                    )}
                    <Icon
                      ios={isExpanded ? 'chevron.up' : 'chevron.down'}
                      android={isExpanded ? 'keyboard_arrow_up' : 'keyboard_arrow_down'}
                      size={16}
                      color={colors.faint}
                    />
                  </View>
                </Pressable>

                {isExpanded ? (
                  <View style={[styles.assignmentBody, { borderTopColor: colors.border }]}>
                    {assignment.description ? (
                      <View style={{ marginBottom: 12 }}>
                        <Text style={{ color: colors.muted, fontSize: 11.5, fontWeight: '700', marginBottom: 4 }}>
                          {a.descriptionLabel}
                        </Text>
                        <Text style={{ color: colors.text, fontSize: 13, lineHeight: 18 }}>
                          {assignment.description}
                        </Text>
                      </View>
                    ) : null}

                    {asArray<string>(assignment.attachments).length > 0 ? (
                      <View style={{ marginBottom: 12 }}>
                        <Text style={{ color: colors.muted, fontSize: 11.5, fontWeight: '700', marginBottom: 6 }}>
                          {a.attachments}
                        </Text>
                        <View style={{ gap: 8 }}>
                          {asArray<string>(assignment.attachments).map((file) => (
                            <FileLink key={file} path={file} onOpen={ctx.openFile} />
                          ))}
                        </View>
                      </View>
                    ) : null}

                    {submission ? (
                      <View style={{ gap: 10 }}>
                        <View style={[styles.submissionBox, { backgroundColor: colors.surfaceAlt }]}>
                          <Text style={{ color: colors.text, fontSize: 12.5, fontWeight: '700', marginBottom: 8 }}>
                            {a.submission}
                          </Text>
                          {submission.file_url ? (
                            <FileLink path={submission.file_url} onOpen={ctx.openFile} />
                          ) : null}
                          <Text style={{ color: colors.muted, fontSize: 11.5, marginTop: 6 }}>
                            {a.submittedAt} {formatDisplayDateTime(submission.submitted_at)}
                            {submission.is_late ? (
                              <Text style={{ color: colors.danger, fontWeight: '700' }}> {a.lateTag}</Text>
                            ) : null}
                          </Text>
                        </View>

                        {submission.score != null ? (
                          <View
                            style={[
                              styles.gradeBox,
                              { backgroundColor: colors.successSoft, borderColor: colors.successBorder },
                            ]}>
                            <View>
                              <Text style={{ color: colors.success, fontSize: 12, fontWeight: '700' }}>{c.grade}</Text>
                              <Text style={{ color: colors.success, fontSize: 24, fontWeight: '800', marginTop: 2 }}>
                                {submission.score}
                                {assignment.max_score != null ? `/${assignment.max_score}` : ''}
                              </Text>
                            </View>
                            {submission.grade ? (
                              <Badge tone={letterGradeTone(submission.grade)}>{String(submission.grade).trim()}</Badge>
                            ) : null}
                          </View>
                        ) : null}

                        {submission.feedback ? (
                          <View
                            style={[
                              styles.feedbackBox,
                              { backgroundColor: colors.infoSoft, borderColor: colors.infoBorder },
                            ]}>
                            <Icon ios="bubble.left" android="chat" size={16} color={colors.info} />
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <Text style={{ color: colors.info, fontSize: 10.5, fontWeight: '800', letterSpacing: 0.4 }}>
                                {a.teacherFeedback}
                              </Text>
                              <Text style={{ color: colors.text, fontSize: 12.5, lineHeight: 17, marginTop: 4 }}>
                                {submission.feedback}
                              </Text>
                            </View>
                          </View>
                        ) : null}
                      </View>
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
  alertRow: {
    flexDirection: 'row',
    gap: 12,
  },
  alertIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  alertChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
  },
  assignmentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 15,
  },
  assignmentMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 6,
  },
  assignmentBody: {
    paddingHorizontal: 18,
    paddingBottom: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 14,
  },
  submissionBox: {
    borderRadius: 12,
    padding: 13,
  },
  gradeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 12,
    borderWidth: 1,
    padding: 13,
  },
  feedbackBox: {
    flexDirection: 'row',
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    padding: 13,
  },
});
