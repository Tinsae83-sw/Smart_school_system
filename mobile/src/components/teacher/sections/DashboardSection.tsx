import { Pressable, Text, View } from 'react-native';

import type { SectionProps } from '@/features/teacher/context';
import { asArray, displayValue, formatDateTime, type Row } from '@/features/teacher/shared';

import { teacherStyles as styles } from '../styles';
import { Empty, Panel } from '../ui';

export function DashboardSection({ ctx }: SectionProps) {
  const stats = ctx.data?.stats || {};
  const recentActivity = asArray<Row>(ctx.data?.recentActivity);
  const statItems = [
    {
      label: 'Total Classes',
      value: stats.totalClasses ?? 0,
      icon: '▦',
      backgroundColor: '#E8ECF5',
      color: '#1B2A4A',
    },
    {
      label: 'Total Students',
      value: stats.totalStudents ?? 0,
      icon: '♙',
      backgroundColor: '#E7F6EF',
      color: '#047857',
    },
    {
      label: 'Pending Submissions',
      value: stats.pendingTasks?.ungradedSubmissions ?? 0,
      icon: '▧',
      backgroundColor: '#FEF3C7',
      color: '#B45309',
    },
    {
      label: "Today's Attendance",
      value: `${stats.attendanceRate ?? 0}%`,
      icon: '✓',
      backgroundColor: '#DBEAFE',
      color: '#1D4ED8',
    },
  ];
  const quickActions = [
    {
      id: 'attendance',
      title: 'Take Attendance',
      subtitle: 'Mark student attendance',
      icon: '✓',
      backgroundColor: '#E7F6EF',
      color: '#047857',
    },
    {
      id: 'assignments',
      title: 'Manage Assignments',
      subtitle: 'Create and grade assignments',
      icon: '▧',
      backgroundColor: '#E8ECF5',
      color: '#1B2A4A',
    },
    {
      id: 'grades',
      title: 'Enter Grades',
      subtitle: 'Grade student work',
      icon: '▥',
      backgroundColor: '#FEF3C7',
      color: '#B45309',
    },
  ];

  return (
    <>
      <View style={styles.statsGrid}>
        {statItems.map((item) => (
          <View key={item.label} style={styles.statCard}>
            <View style={styles.statCardTop}>
              <View style={styles.flex}>
                <Text style={styles.statLabel}>{item.label}</Text>
                <Text style={styles.statValue}>{item.value}</Text>
              </View>
              <View style={[styles.statIconWrap, { backgroundColor: item.backgroundColor }]}>
                <Text style={[styles.statIcon, { color: item.color }]}>{item.icon}</Text>
              </View>
            </View>
          </View>
        ))}
      </View>

      <Panel>
        <Text style={styles.panelTitle}>Today&apos;s Schedule</Text>
        {asArray<Row>(ctx.data?.todaySchedule).length ? (
          asArray<Row>(ctx.data?.todaySchedule).map((item, index) => (
            <View key={`${item.schedule_id || item.period || index}`} style={styles.listRow}>
              <View style={styles.flex}>
                <Text style={styles.rowTitle}>{displayValue(item.subject)}</Text>
                <Text style={styles.muted}>Class {displayValue(item.class)} · {displayValue(item.room)}</Text>
              </View>
              <View style={styles.scheduleTime}>
                <Text style={styles.tealText}>{displayValue(item.time)}</Text>
                <Text style={styles.schedulePeriod}>P{displayValue(item.period)}</Text>
              </View>
            </View>
          ))
        ) : (
          <Empty text="No classes scheduled for today." />
        )}
      </Panel>

      <Panel>
        <Text style={styles.panelTitle}>Quick actions</Text>
        <View style={styles.quickList}>
          {quickActions.map((item) => (
            <Pressable key={item.id} onPress={() => ctx.navigate(item.id)} style={styles.quickAction}>
              <View style={[styles.quickIconWrap, { backgroundColor: item.backgroundColor }]}>
                <Text style={[styles.quickIcon, { color: item.color }]}>{item.icon}</Text>
              </View>
              <View style={styles.flex}>
                <Text style={styles.quickLabel}>{item.title}</Text>
                <Text style={styles.quickSubtitle}>{item.subtitle}</Text>
              </View>
              <Text style={styles.quickChevron}>›</Text>
            </Pressable>
          ))}
        </View>
      </Panel>

      <Panel>
        <Text style={styles.panelTitle}>Recent Activity</Text>
        {recentActivity.length ? (
          recentActivity.map((activity, index) => {
            const student =
              activity.student?.user?.full_name ||
              activity.student?.full_name ||
              activity.student_name ||
              'Student';
            const assignment = activity.assignment?.title || activity.assignment_title || 'Assignment';
            const submittedAt = activity.submitted_at || activity.created_at || activity.timestamp;
            const description =
              typeof activity.description === 'string' && activity.description.trim()
                ? activity.description
                : `${student} submitted ${assignment}`;
            return (
              <View key={String(activity.submission_id || activity.activity_id || index)} style={styles.listRow}>
                <View style={styles.activityAvatar}>
                  <Text style={styles.activityAvatarText}>
                    {activity.type === 'attendance' ? '✓' : '✎'}
                  </Text>
                </View>
                <View style={styles.flex}>
                  <Text style={styles.rowTitle}>{description}</Text>
                  {activity.content ? (
                    <Text numberOfLines={2} style={styles.muted}>{displayValue(activity.content)}</Text>
                  ) : null}
                  <Text style={styles.muted}>{formatDateTime(submittedAt)}</Text>
                </View>
              </View>
            );
          })
        ) : (
          <Empty text="No recent activity" />
        )}
      </Panel>
    </>
  );
}
