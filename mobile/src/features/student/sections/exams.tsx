import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  Badge,
  Card,
  Chips,
  EmptyState,
  Icon,
  ProgressBar,
  SectionHeader,
  StatCard,
  TText,
} from '@/components/student/ui';
import { useStudentTheme } from '@/components/student/theme';

import type { SectionProps } from '../context';
import { commonIcons } from '../icons';
import { asArray, formatDisplayDate, letterGradeTone, type Row } from '../shared';

type TabType = 'schedule' | 'results';
type ResultFilter = 'ALL' | 'FINAL' | 'MID' | 'TEST';

const NOW = Date.now();

const tabOptions: { id: TabType; label: string }[] = [
  { id: 'schedule', label: 'Exam Schedule' },
  { id: 'results', label: 'My Results' },
];

const filterOptions: { id: ResultFilter; label: string }[] = [
  { id: 'ALL', label: 'All' },
  { id: 'FINAL', label: 'Final Exam' },
  { id: 'MID', label: 'Midterm' },
  { id: 'TEST', label: 'Test' },
];

function getTypeLabel(type: unknown): string {
  const labels: Record<string, string> = {
    FINAL: 'Final Exam',
    MID: 'Midterm',
    TEST: 'Test',
    QUIZ: 'Quiz',
  };
  return labels[String(type || '')] || String(type || '—');
}

function typeTone(type: unknown): 'danger' | 'warning' | 'primary' | 'neutral' {
  const value = String(type || '').toUpperCase();
  if (value === 'FINAL') return 'danger';
  if (value === 'MID') return 'warning';
  if (value === 'TEST') return 'primary';
  return 'neutral';
}

function scoreBarColor(score: number, colors: ReturnType<typeof useStudentTheme>['colors']) {
  if (score >= 80) return colors.success;
  if (score >= 60) return colors.info;
  if (score >= 50) return colors.warning;
  return colors.danger;
}

function num(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function isUpcoming(dateStr: unknown): boolean {
  const time = new Date(String(dateStr)).getTime();
  return !Number.isNaN(time) && time >= NOW;
}

function shortDate(value: unknown): string {
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

function longDate(value: unknown): string {
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
}

export function ExamsSection({ ctx }: SectionProps) {
  const { colors } = useStudentTheme();
  const [activeTab, setActiveTab] = useState<TabType>('schedule');
  const [filterType, setFilterType] = useState<ResultFilter>('ALL');
  const [expandedExam, setExpandedExam] = useState<number | null>(null);

  const schedule = asArray<Row>(ctx.data?.schedule);
  const results = asArray<Row>(ctx.data?.results);

  const upcomingExams = schedule.filter((e) => isUpcoming(e.exam_date));
  const pastExams = schedule.filter((e) => !isUpcoming(e.exam_date));
  const filteredResults = filterType === 'ALL' ? results : results.filter((r) => r.type === filterType);

  const avgPercentage = results.length
    ? (results.reduce((sum, r) => sum + num(r.percentage), 0) / results.length).toFixed(1)
    : '0';
  const highestScore = results.length ? Math.max(...results.map((r) => num(r.percentage))) : 0;

  return (
    <View>
      <Card style={styles.heroCard}>
        <View style={styles.heroRow}>
          <View style={styles.heroIcon}>
            <Icon ios="book.closed" android="menu_book" size={20} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <TText style={styles.heroTitle}>Exams</TText>
            <TText style={styles.heroSub}>View your exam schedule and personal results.</TText>
          </View>
        </View>
        {upcomingExams.length > 0 ? (
          <View style={styles.heroBadge}>
            <Icon ios="exclamationmark.triangle" android="warning" size={14} color="#FFFFFF" />
            <TText style={styles.heroBadgeText}>
              {upcomingExams.length} upcoming exam{upcomingExams.length !== 1 ? 's' : ''}
            </TText>
          </View>
        ) : null}
      </Card>

      <Chips options={tabOptions} selected={activeTab} onSelect={(id) => setActiveTab(id as TabType)} />

      {/* ── SCHEDULE TAB ── */}
      {activeTab === 'schedule' ? (
        <View>
          <SectionHeader
            title={`Upcoming Exams (${upcomingExams.length})`}
            subtitle="Exams scheduled from today onward"
          />
          {upcomingExams.length > 0 ? (
            <View style={{ gap: 10, marginBottom: 18 }}>
              {upcomingExams.map((exam) => {
                const examId = Number(exam.exam_id);
                const isExpanded = expandedExam === examId;
                const daysLeft = Math.ceil((new Date(String(exam.exam_date)).getTime() - NOW) / 86400000);
                return (
                  <Card key={exam.exam_id ?? examId}>
                    <View style={styles.examHeader}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <View style={styles.badgeRow}>
                          <Badge tone={typeTone(exam.type)}>{getTypeLabel(exam.type)}</Badge>
                          {daysLeft <= 3 && !Number.isNaN(daysLeft) ? (
                            <Badge tone="danger">{daysLeft === 0 ? 'Today!' : `${daysLeft}d left`}</Badge>
                          ) : null}
                        </View>
                        <TText style={{ color: colors.text, fontSize: 15.5, fontWeight: '800', marginTop: 6 }}>
                          {exam.title ?? '—'}
                        </TText>
                        <TText style={{ color: colors.primary, fontSize: 12.5, fontWeight: '700', marginTop: 2 }}>
                          {exam.subject_name ?? '—'}
                          {exam.subject_code ? ` • ${exam.subject_code}` : ''}
                        </TText>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <TText style={{ color: colors.text, fontSize: 13, fontWeight: '800' }}>
                          {shortDate(exam.exam_date)}
                        </TText>
                        <TText style={{ color: colors.muted, fontSize: 11.5, marginTop: 2 }}>
                          {exam.start_time ? `${exam.start_time}${exam.end_time ? ` – ${exam.end_time}` : ''}` : '—'}
                        </TText>
                      </View>
                    </View>

                    <View style={styles.examMeta}>
                      {exam.duration_minutes ? (
                        <MetaItem icon={{ ios: 'clock', android: 'schedule' }} label={`${exam.duration_minutes} min`} colors={colors} />
                      ) : null}
                      {exam.total_marks ? (
                        <MetaItem icon={commonIcons.file} label={`${exam.total_marks} marks`} colors={colors} />
                      ) : null}
                      {exam.venue ? (
                        <MetaItem icon={commonIcons.pin} label={String(exam.venue)} colors={colors} />
                      ) : null}
                    </View>

                    {exam.instructions ? (
                      <Pressable
                        onPress={() => setExpandedExam(isExpanded ? null : examId)}
                        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 10, opacity: pressed ? 0.7 : 1 })}>
                        <Icon
                          ios={isExpanded ? 'chevron.up' : 'chevron.down'}
                          android={isExpanded ? 'keyboard_arrow_up' : 'keyboard_arrow_down'}
                          size={14}
                          color={colors.primary}
                        />
                        <TText style={{ color: colors.primary, fontSize: 12.5, fontWeight: '700' }}>
                          {isExpanded ? 'Hide' : 'Show'} instructions
                        </TText>
                      </Pressable>
                    ) : null}

                    {isExpanded && exam.instructions ? (
                      <View style={[styles.instructionsBox, { backgroundColor: colors.infoSoft, borderColor: colors.infoBorder }]}>
                        <TText style={{ color: colors.info, fontSize: 10, fontWeight: '800', letterSpacing: 0.6, marginBottom: 5 }}>
                          INSTRUCTIONS
                        </TText>
                        <TText style={{ color: colors.text, fontSize: 12.5, lineHeight: 18 }}>{exam.instructions}</TText>
                      </View>
                    ) : null}
                  </Card>
                );
              })}
            </View>
          ) : (
            <Card style={{ marginBottom: 18 }}>
              <EmptyState
                icon={{ ios: 'checkmark.circle', android: 'check_circle' }}
                title="No upcoming exams scheduled"
                message="You're all clear for now!"
              />
            </Card>
          )}

          {pastExams.length > 0 ? (
            <View>
              <SectionHeader title={`Past Exams (${pastExams.length})`} />
              <View style={{ gap: 8, marginBottom: 14 }}>
                {pastExams.map((exam) => (
                  <Card key={exam.exam_id} padded={false} style={{ opacity: 0.8 }}>
                    <View style={styles.pastRow}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <View style={{ marginBottom: 5 }}>
                          <Badge tone={typeTone(exam.type)}>{getTypeLabel(exam.type)}</Badge>
                        </View>
                        <TText style={{ color: colors.text, fontSize: 13.5, fontWeight: '700' }} numberOfLines={1}>
                          {exam.title ?? '—'}
                        </TText>
                        <TText style={{ color: colors.muted, fontSize: 12, marginTop: 2 }} numberOfLines={1}>
                          {exam.subject_name ?? '—'}
                        </TText>
                      </View>
                      <TText style={{ color: colors.faint, fontSize: 12 }}>{formatDisplayDate(exam.exam_date)}</TText>
                    </View>
                  </Card>
                ))}
              </View>
            </View>
          ) : null}

          {schedule.length === 0 ? (
            <Card>
              <EmptyState
                icon={commonIcons.calendar}
                title="No Exam Schedule Available"
                message="Your exam schedule will appear here once it's published by school administration."
              />
            </Card>
          ) : null}
        </View>
      ) : null}

      {/* ── RESULTS TAB ── */}
      {activeTab === 'results' ? (
        <View>
          {results.length > 0 ? (
            <View style={styles.statsGrid}>
              <StatCard label="Total Results" value={results.length} icon={commonIcons.file} tint="primary" />
              <StatCard label="Average Score" value={`${avgPercentage}%`} icon={commonIcons.chart} tint="navy" />
              <StatCard label="Best Score" value={`${highestScore}%`} icon={commonIcons.star} tint="success" />
            </View>
          ) : null}

          <Chips
            options={filterOptions.map((option) => ({
              id: option.id,
              label: `${option.id === 'ALL' ? 'All' : getTypeLabel(option.id)} (${option.id === 'ALL' ? results.length : results.filter((r) => r.type === option.id).length})`,
            }))}
            selected={filterType}
            onSelect={(id) => setFilterType(id as ResultFilter)}
          />

          {filteredResults.length > 0 ? (
            <View style={{ gap: 10 }}>
              {filteredResults.map((result, index) => {
                const percentage = num(result.percentage);
                const letterGrade = result.letter_grade ? String(result.letter_grade) : null;
                return (
                  <Card key={result.result_id ?? result.mark_id ?? index}>
                    <View style={styles.resultRow}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <View style={styles.badgeRow}>
                          <Badge tone={typeTone(result.type)}>{getTypeLabel(result.type)}</Badge>
                          {result.academic_year ? (
                            <TText style={{ color: colors.faint, fontSize: 10.5 }}>
                              {result.academic_year}
                              {result.term ? ` • Term ${result.term}` : ''}
                            </TText>
                          ) : null}
                        </View>
                        <TText style={{ color: colors.text, fontSize: 14.5, fontWeight: '800', marginTop: 6 }}>
                          {result.subject_name ?? '—'}
                          {result.subject_code ? (
                            <TText style={{ color: colors.muted, fontSize: 12, fontWeight: '500' }}>
                              {' '}
                              ({result.subject_code})
                            </TText>
                          ) : null}
                        </TText>
                        <TText style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>
                          {result.teacher_name ?? ''}
                        </TText>
                        {result.remarks ? (
                          <TText style={{ color: colors.muted, fontSize: 12, fontStyle: 'italic', marginTop: 6 }} numberOfLines={2}>
                            “{result.remarks}”
                          </TText>
                        ) : null}
                        <TText style={{ color: colors.faint, fontSize: 10.5, marginTop: 6 }}>
                          {result.graded_at ? longDate(result.graded_at) : ''}
                        </TText>
                      </View>

                      <View style={{ alignItems: 'flex-end' }}>
                        {letterGrade ? (
                          <View
                            style={[
                              styles.gradeBox,
                              {
                                backgroundColor:
                                  letterGradeTone(letterGrade) === 'success'
                                    ? colors.successSoft
                                    : letterGradeTone(letterGrade) === 'primary'
                                      ? colors.infoSoft
                                      : letterGradeTone(letterGrade) === 'warning'
                                        ? colors.warningSoft
                                        : letterGradeTone(letterGrade) === 'danger'
                                          ? colors.dangerSoft
                                          : colors.surfaceAlt,
                              },
                            ]}>
                            <TText style={{ color: colors.text, fontSize: 18, fontWeight: '800' }}>{letterGrade}</TText>
                          </View>
                        ) : null}
                        <TText style={{ color: colors.text, fontSize: 13.5, fontWeight: '800', marginTop: 6 }}>
                          {result.score ?? '—'}/{result.max_score ?? '—'}
                        </TText>
                        <View style={{ width: 110, marginTop: 6, alignItems: 'flex-end' }}>
                          <ProgressBar value={Math.min(percentage, 100)} color={scoreBarColor(percentage, colors)} height={6} />
                          <TText style={{ color: colors.muted, fontSize: 11.5, fontWeight: '700', marginTop: 3 }}>
                            {percentage}%
                          </TText>
                        </View>
                      </View>
                    </View>
                  </Card>
                );
              })}
            </View>
          ) : (
            <Card>
              <EmptyState
                icon={commonIcons.chart}
                title="No Results Yet"
                message={
                  filterType === 'ALL'
                    ? 'Your exam results will appear here once your teachers post them.'
                    : `No ${getTypeLabel(filterType)} results available. Try a different filter.`
                }
              />
            </Card>
          )}
        </View>
      ) : null}
    </View>
  );
}

function MetaItem({
  icon,
  label,
  colors,
}: {
  icon: { ios: string; android: string };
  label: string;
  colors: ReturnType<typeof useStudentTheme>['colors'];
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <Icon ios={icon.ios} android={icon.android} size={13} color={colors.muted} />
      <TText style={{ color: colors.muted, fontSize: 11.5 }} numberOfLines={1}>
        {label}
      </TText>
    </View>
  );
}

const styles = StyleSheet.create({
  heroCard: {
    backgroundColor: '#6D28D9',
    borderColor: '#6D28D9',
    borderWidth: 0,
    marginBottom: 14,
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  heroIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '800',
  },
  heroSub: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 12,
    marginTop: 2,
  },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginTop: 12,
  },
  heroBadgeText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  examHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  examMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 12,
  },
  instructionsBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    marginTop: 12,
  },
  pastRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 14,
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  gradeBox: {
    minWidth: 52,
    height: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
