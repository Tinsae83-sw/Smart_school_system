import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

import { useStudentTheme } from '@/components/student/theme';
import {
  Button,
  Card,
  Chips,
  EmptyState,
  Icon,
  ProgressBar,
  SectionHeader,
  StatCard,
  StatusBadge,
  TText,
} from '@/components/student/ui';

import type { SectionProps } from '../context';
import { commonIcons } from '../icons';
import { asArray, type Row } from '../shared';

type ViewMode = 'daily' | 'summary';

type AttendanceSession = {
  isOpen: boolean;
  isLocked: boolean;
  hasMarked: boolean;
  markedAt?: string | null;
  status?: string | null;
  class_name?: string;
  class_id?: number;
  today?: string;
};

function statusVisual(status: unknown) {
  const value = String(status ?? '').toUpperCase();
  if (value === 'PRESENT') return { letter: 'P', tint: 'success' as const };
  if (value === 'ABSENT') return { letter: 'A', tint: 'danger' as const };
  return { letter: 'L', tint: 'warning' as const };
}

export function AttendanceSection({ ctx }: SectionProps) {
  const { colors } = useStudentTheme();
  const attendance = asArray<Row>(ctx.records);
  const summary = asArray<Row>(ctx.data?.summary);
  const [viewMode, setViewMode] = useState<ViewMode>('daily');
  const [session, setSession] = useState<AttendanceSession | null>(null);
  const [marking, setMarking] = useState(false);
  const [sessionMessage, setSessionMessage] = useState('');
  const [sessionError, setSessionError] = useState('');

  const request = ctx.request;

  // The session endpoint is not part of the section loader, so fetch it here
  // and refetch whenever the attendance records reload.
  useEffect(() => {
    let active = true;
    request('/student/attendance/session', 'GET')
      .then((data) => {
        if (active) setSession((data as AttendanceSession) ?? null);
      })
      .catch(() => {
        if (active) setSession(null);
      });
    return () => {
      active = false;
    };
  }, [request, ctx.records]);

  const handleMarkAttendance = async () => {
    setMarking(true);
    setSessionMessage('');
    setSessionError('');
    try {
      const res = (await request('/student/attendance/mark', 'POST')) as Row;
      setSessionMessage(String(res?.message || 'Attendance marked successfully! Awaiting teacher approval.'));
      setSession((prev) =>
        prev
          ? { ...prev, hasMarked: true, status: 'PRESENT', markedAt: new Date().toISOString() }
          : prev,
      );
    } catch (e) {
      setSessionError(e instanceof Error ? e.message : 'Failed to mark attendance.');
    } finally {
      setMarking(false);
    }
  };

  // Monthly summary fallback computed locally when the API returns none.
  const localSummary = useMemo(() => {
    if (summary.length > 0) return summary;
    const map: Record<string, { present: number; absent: number; late: number; total: number }> = {};
    attendance.forEach((entry) => {
      const date = String(entry.date ?? '');
      const month = date.slice(0, 7);
      if (!month) return;
      if (!map[month]) map[month] = { present: 0, absent: 0, late: 0, total: 0 };
      map[month].total += 1;
      if (entry.status === 'PRESENT') map[month].present += 1;
      if (entry.status === 'ABSENT') map[month].absent += 1;
      if (entry.status === 'LATE') map[month].late += 1;
    });
    return Object.entries(map).map(([month, stats]) => ({
      month,
      ...stats,
      percentage: stats.total ? Math.round((stats.present / stats.total) * 100) : 0,
    }));
  }, [summary, attendance]);

  const totalPresent = attendance.filter((e) => e.status === 'PRESENT').length;
  const totalAbsent = attendance.filter((e) => e.status === 'ABSENT').length;
  const totalLate = attendance.filter((e) => e.status === 'LATE').length;
  const totalDays = attendance.length;
  const overallPercentage = totalDays ? Math.round((totalPresent / totalDays) * 100) : 0;

  return (
    <View>
      <SectionHeader
        title="Attendance"
        subtitle="Mark self-attendance when permitted by your teacher and review your attendance record."
      />

      {/* Live self-attendance session */}
      {session?.isOpen ? (
        <LinearGradient
          colors={['#10B981', '#0D9488']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.sessionCard}>
          <View style={styles.sessionRow}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={styles.liveBadge}>
                <View style={styles.liveDot} />
                <TText style={styles.liveBadgeText}>LIVE SELF-ATTENDANCE OPEN</TText>
              </View>
              <TText style={styles.sessionTitle}>
                {session.class_name ? `${session.class_name} Attendance` : "Today's Attendance"}
              </TText>
              <TText style={styles.sessionSubtitle}>
                Your teacher has permitted students to fill attendance for today.
              </TText>
            </View>
            <View>
              {session.hasMarked ? (
                <View style={styles.markedBox}>
                  <View style={styles.markedCheck}>
                    <TText style={{ color: '#059669', fontSize: 15, fontWeight: '800' }}>✓</TText>
                  </View>
                  <View>
                    <TText style={styles.markedTitle}>ATTENDANCE SUBMITTED</TText>
                    <TText style={styles.markedSubtitle}>Marked Present · Pending teacher approval & final save</TText>
                  </View>
                </View>
              ) : (
                <Button
                  label={marking ? 'Submitting...' : 'Mark Myself Present'}
                  icon={commonIcons.check}
                  loading={marking}
                  onPress={() => void handleMarkAttendance()}
                  style={{ backgroundColor: '#FFFFFF', borderColor: '#FFFFFF', minHeight: 46 }}
                  labelStyle={{ color: '#047857' }}
                />
              )}
            </View>
          </View>
          {sessionMessage ? (
            <View style={styles.sessionNote}>
              <TText style={{ color: '#ECFDF5', fontSize: 12, fontWeight: '600' }}>{sessionMessage}</TText>
            </View>
          ) : null}
          {sessionError ? (
            <View style={[styles.sessionNote, { backgroundColor: 'rgba(239,68,68,0.85)' }]}>
              <TText style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '600' }}>{sessionError}</TText>
            </View>
          ) : null}
        </LinearGradient>
      ) : null}

      {/* Locked notice */}
      {session?.isLocked ? (
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 }}>
          <View style={[styles.lockIconWrap, { backgroundColor: colors.surfaceAlt }]}>
            <Icon ios="lock.fill" android="lock" size={18} color={colors.muted} />
          </View>
          <TText style={{ color: colors.muted, fontSize: 12, flex: 1, lineHeight: 17 }}>
            Today’s attendance for your class has been finalized and saved by the teacher.
          </TText>
        </Card>
      ) : null}

      {/* Overall summary cards */}
      <View style={styles.statsGrid}>
        <StatCard label="Overall Rate" value={`${overallPercentage}%`} icon={commonIcons.percent} tint="primary" />
        <StatCard label="Present" value={totalPresent} icon={commonIcons.check} tint="success" />
        <StatCard label="Absent" value={totalAbsent} icon={{ ios: 'xmark.circle', android: 'cancel' }} tint="danger" />
        <StatCard label="Late" value={totalLate} icon={commonIcons.clock} tint="warning" />
      </View>

      <Chips
        options={[
          { id: 'daily', label: 'Daily Record' },
          { id: 'summary', label: 'Monthly Summary' },
        ]}
        selected={viewMode}
        onSelect={(id) => setViewMode(id as ViewMode)}
      />

      {viewMode === 'daily' ? (
        attendance.length > 0 ? (
          attendance.map((entry, index) => {
            const visual = statusVisual(entry.status);
            const tint =
              visual.tint === 'success'
                ? { bg: colors.successSoft, fg: colors.success }
                : visual.tint === 'danger'
                  ? { bg: colors.dangerSoft, fg: colors.danger }
                  : { bg: colors.warningSoft, fg: colors.warning };
            return (
              <Card key={`${entry.attendance_id ?? index}-${entry.date ?? index}`} style={{ marginBottom: 10 }}>
                <View style={styles.entryRow}>
                  <View style={[styles.statusBox, { backgroundColor: tint.bg }]}>
                    <TText style={{ color: tint.fg, fontSize: 13, fontWeight: '800' }}>{visual.letter}</TText>
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <TText style={{ color: colors.text, fontSize: 13.5, fontWeight: '700' }}>
                      {String(entry.date ?? '—')}
                    </TText>
                    <TText style={{ color: colors.muted, fontSize: 11.5, marginTop: 2 }}>Class {entry.class_id ?? '—'}</TText>
                  </View>
                  <StatusBadge value={entry.status} />
                </View>
                {entry.remark ? (
                  <TText style={{ color: colors.muted, fontSize: 12.5, marginTop: 10, paddingLeft: 52 }}>
                    <TText style={{ fontWeight: '700' }}>Remark:</TText> {String(entry.remark)}
                  </TText>
                ) : null}
              </Card>
            );
          })
        ) : (
          <Card>
            <EmptyState icon={commonIcons.calendar} title="No attendance records" message="No attendance records available." />
          </Card>
        )
      ) : localSummary.length > 0 ? (
        localSummary.map((month) => {
          const percentage = Number(month.percentage) || 0;
          return (
            <Card key={month.month} style={{ marginBottom: 10 }}>
              <View style={styles.monthHeader}>
                <TText style={{ color: colors.text, fontSize: 15, fontWeight: '800' }}>{month.month}</TText>
                <TText style={{ color: colors.text, fontSize: 17, fontWeight: '800' }}>{percentage}%</TText>
              </View>
              <ProgressBar value={Math.max(percentage, 5)} color={colors.success} height={10} />
              <View style={styles.monthStats}>
                <View style={[styles.monthStat, { backgroundColor: colors.successSoft }]}>
                  <TText style={{ color: colors.success, fontSize: 15, fontWeight: '800' }}>{month.present ?? 0}</TText>
                  <TText style={{ color: colors.success, fontSize: 10.5, fontWeight: '700', marginTop: 2 }}>Present</TText>
                </View>
                <View style={[styles.monthStat, { backgroundColor: colors.dangerSoft }]}>
                  <TText style={{ color: colors.danger, fontSize: 15, fontWeight: '800' }}>{month.absent ?? 0}</TText>
                  <TText style={{ color: colors.danger, fontSize: 10.5, fontWeight: '700', marginTop: 2 }}>Absent</TText>
                </View>
                <View style={[styles.monthStat, { backgroundColor: colors.warningSoft }]}>
                  <TText style={{ color: colors.warning, fontSize: 15, fontWeight: '800' }}>{month.late ?? 0}</TText>
                  <TText style={{ color: colors.warning, fontSize: 10.5, fontWeight: '700', marginTop: 2 }}>Late</TText>
                </View>
              </View>
            </Card>
          );
        })
      ) : (
        <Card>
          <EmptyState icon={commonIcons.calendar} title="No summary" message="No attendance summary available." />
        </Card>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 14 },
  sessionCard: { borderRadius: 20, padding: 20, marginBottom: 14 },
  sessionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap' },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginBottom: 8,
  },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#A7F3D0' },
  liveBadgeText: { color: '#FFFFFF', fontSize: 10.5, fontWeight: '800', letterSpacing: 0.6 },
  sessionTitle: { color: '#FFFFFF', fontSize: 18, fontWeight: '800' },
  sessionSubtitle: { color: '#D1FAE5', fontSize: 12.5, marginTop: 4 },
  markedBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  markedCheck: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  markedTitle: { color: '#D1FAE5', fontSize: 10, fontWeight: '800', letterSpacing: 0.8 },
  markedSubtitle: { color: '#FFFFFF', fontSize: 11, marginTop: 2 },
  sessionNote: {
    marginTop: 14,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.2)',
    padding: 12,
  },
  lockIconWrap: { width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  entryRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  statusBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  monthStats: { flexDirection: 'row', gap: 8, marginTop: 12 },
  monthStat: { flex: 1, borderRadius: 12, paddingVertical: 10, alignItems: 'center' },
});
