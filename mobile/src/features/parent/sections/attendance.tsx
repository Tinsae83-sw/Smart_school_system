import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { StudentPalette } from '@/components/student/theme';
import {
  Badge,
  Card,
  Chips,
  EmptyState,
  Icon,
  ProgressBar,
  SectionHeader,
  StatCard,
  StatusBadge,
} from '@/components/student/ui';

import type { SectionProps } from '../context';
import { commonIcons } from '../icons';
import { useParentT } from '../i18n';
import { asArray, attendanceRemark, attendanceTotals, childName, type Row } from '../shared';
import { useStudentTheme } from '../ui';

type ViewMode = 'daily' | 'summary';

function longDate(value: unknown) {
  if (value === null || value === undefined || value === '') return '—';
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

function statusVisual(status: unknown) {
  const value = String(status ?? '').toUpperCase();
  if (value === 'PRESENT') return { icon: { ios: 'checkmark', android: 'check' }, tint: 'success' as const };
  if (value === 'ABSENT') return { icon: { ios: 'xmark', android: 'close' }, tint: 'danger' as const };
  if (value === 'LATE') return { icon: commonIcons.clock, tint: 'warning' as const };
  if (value === 'EXCUSED') return { icon: commonIcons.info, tint: 'info' as const };
  return { icon: commonIcons.info, tint: 'neutral' as const };
}

function monthTone(percentage: number): 'success' | 'warning' | 'danger' {
  if (percentage >= 90) return 'success';
  if (percentage >= 75) return 'warning';
  return 'danger';
}

function monthColor(colors: StudentPalette, percentage: number) {
  if (percentage >= 90) return colors.success;
  if (percentage >= 75) return colors.warning;
  return colors.danger;
}

export function AttendanceSection({ ctx }: SectionProps) {
  const { colors } = useStudentTheme();
  const t = useParentT();
  const a = t.attendance;
  const c = t.common;
  const [view, setView] = useState<ViewMode>('daily');
  const attendance = asArray<Row>(ctx.records);
  const summary = asArray<Row>(ctx.data?.summary);

  const totals = attendanceTotals(summary);

  const recentUnexcusedAbsences = attendance.filter(
    (entry) => entry.status === 'ABSENT' && !attendanceRemark(entry),
  );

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

      {recentUnexcusedAbsences.length > 0 ? (
        <Card style={{ marginBottom: 14, borderColor: colors.dangerBorder, backgroundColor: colors.dangerSoft }}>
          <View style={styles.alertRow}>
            <View style={[styles.alertIconWrap, { backgroundColor: colors.dangerBorder }]}>
              <Icon ios="exclamationmark.triangle.fill" android="warning" size={20} color={colors.danger} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ color: colors.danger, fontSize: 14, fontWeight: '800' }}>{a.absenceAlert}</Text>
              <Text style={{ color: colors.text, fontSize: 12.5, lineHeight: 17, marginTop: 4 }}>
                {a.unexcusedAbsences
                  .replace('{name}', childName(ctx.selectedChild))
                  .replace('{count}', String(recentUnexcusedAbsences.length))}
              </Text>
              <View style={styles.alertChips}>
                {recentUnexcusedAbsences.map((a, i) => (
                  <View
                    key={i}
                    style={{
                      borderRadius: 8,
                      backgroundColor: colors.dangerSoft,
                      borderWidth: 1,
                      borderColor: colors.dangerBorder,
                      paddingHorizontal: 8,
                      paddingVertical: 3,
                    }}>
                    <Text style={{ color: colors.danger, fontSize: 11, fontWeight: '700' }}>
                      {String(a.date ?? '—')}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          </View>
        </Card>
      ) : null}

      <View style={styles.statsGrid}>
        <StatCard label={a.overallRate} value={totals.rate === null ? '—' : `${totals.rate}%`} icon={commonIcons.percent} tint="primary" />
        <StatCard label={c.present} value={totals.present} icon={commonIcons.check} tint="success" />
        <StatCard label={c.absent} value={totals.absent} icon={{ ios: 'xmark.circle', android: 'cancel' }} tint="danger" />
        <StatCard label={c.late} value={totals.late} icon={commonIcons.clock} tint="warning" />
        <StatCard label={c.excused} value={totals.excused} icon={commonIcons.info} tint="navy" />
      </View>

      <Chips
        options={[
          { id: 'daily', label: a.dailyRecord },
          { id: 'summary', label: a.monthlySummary },
        ]}
        selected={view}
        onSelect={(id) => setView(id as ViewMode)}
      />

      {view === 'daily' ? (
        <Card padded={false}>
          <View style={{ paddingHorizontal: 18, paddingTop: 16, paddingBottom: 8 }}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>{a.dailyAttendance}</Text>
          </View>
          {attendance.length === 0 ? (
            <View style={{ padding: 26, alignItems: 'center' }}>
              <Text style={{ color: colors.muted, fontSize: 13 }}>{a.noAttendanceRecords}</Text>
            </View>
          ) : (
            attendance.map((entry, index) => {
              const visual = statusVisual(entry.status);
              const tint =
                visual.tint === 'success'
                  ? { bg: colors.successSoft, fg: colors.success }
                  : visual.tint === 'danger'
                    ? { bg: colors.dangerSoft, fg: colors.danger }
                    : visual.tint === 'warning'
                      ? { bg: colors.warningSoft, fg: colors.warning }
                      : visual.tint === 'info'
                        ? { bg: colors.infoSoft, fg: colors.info }
                        : { bg: colors.surfaceAlt, fg: colors.muted };
              const remark = attendanceRemark(entry);
              return (
                <View
                  key={`${entry.attendance_id ?? index}-${entry.date ?? index}`}
                  style={[
                    styles.entryRow,
                    index === attendance.length - 1 && { borderBottomWidth: 0 },
                    { borderBottomColor: colors.border },
                  ]}>
                  <View style={[styles.statusIconWrap, { backgroundColor: tint.bg }]}>
                    <Icon {...visual.icon} size={17} color={tint.fg} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ color: colors.text, fontSize: 13.5, fontWeight: '700' }}>
                      {longDate(entry.date)}
                    </Text>
                    {remark ? (
                      <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>
                        <Text style={{ fontWeight: '600' }}>{a.remark}</Text> {remark}
                      </Text>
                    ) : null}
                  </View>
                  <StatusBadge value={entry.status} />
                </View>
              );
            })
          )}
        </Card>
      ) : (
        <View style={{ gap: 12 }}>
          {summary.length === 0 ? (
            <Card>
              <Text style={{ color: colors.muted, fontSize: 13, textAlign: 'center', paddingVertical: 18 }}>
                {a.noAttendanceSummary}
              </Text>
            </Card>
          ) : (
            summary.map((month) => {
              const percentage = Number(month.percentage) || 0;
              const tone = monthTone(percentage);
              return (
                <Card key={month.period ?? month.month}>
                  <View style={styles.monthHeader}>
                    <Text style={{ color: colors.text, fontSize: 15, fontWeight: '800' }}>
                      {month.month ?? '—'}
                    </Text>
                    <Badge tone={tone}>{percentage}{a.percentPresent}</Badge>
                  </View>
                  <ProgressBar value={percentage} color={monthColor(colors, percentage)} height={10} />
                  <View style={styles.monthStats}>
                    <View style={[styles.monthStat, { backgroundColor: colors.successSoft }]}>
                      <Text style={{ color: colors.success, fontSize: 11, fontWeight: '700' }}>{c.present}</Text>
                      <Text style={{ color: colors.success, fontSize: 18, fontWeight: '800', marginTop: 2 }}>
                        {month.present ?? 0}
                      </Text>
                    </View>
                    <View style={[styles.monthStat, { backgroundColor: colors.dangerSoft }]}>
                      <Text style={{ color: colors.danger, fontSize: 11, fontWeight: '700' }}>{c.absent}</Text>
                      <Text style={{ color: colors.danger, fontSize: 18, fontWeight: '800', marginTop: 2 }}>
                        {month.absent ?? 0}
                      </Text>
                    </View>
                    <View style={[styles.monthStat, { backgroundColor: colors.warningSoft }]}>
                      <Text style={{ color: colors.warning, fontSize: 11, fontWeight: '700' }}>{c.late}</Text>
                      <Text style={{ color: colors.warning, fontSize: 18, fontWeight: '800', marginTop: 2 }}>
                        {month.late ?? 0}
                      </Text>
                    </View>
                    <View style={[styles.monthStat, { backgroundColor: colors.infoSoft }]}>
                      <Text style={{ color: colors.info, fontSize: 11, fontWeight: '700' }}>{c.excused}</Text>
                      <Text style={{ color: colors.info, fontSize: 18, fontWeight: '800', marginTop: 2 }}>
                        {month.excused ?? 0}
                      </Text>
                    </View>
                  </View>
                </Card>
              );
            })
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 14,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.2,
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
  entryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  statusIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 12,
  },
  monthStats: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  monthStat: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
  },
});
