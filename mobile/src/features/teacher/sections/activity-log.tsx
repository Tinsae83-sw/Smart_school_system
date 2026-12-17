import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { Chips, EmptyState, Icon, SectionHeader, TText } from '@/components/student/ui';
import type { IconName } from '@/components/student/ui';

import type { SectionProps } from '../context';
import { commonIcons } from '../icons';
import { formatDisplayDateTime, type Row } from '../shared';
import { ListCard, useStudentTheme } from '../ui';

const filters = [
  { id: 'all', label: 'All' },
  { id: 'attendance', label: 'Attendance' },
  { id: 'assignment', label: 'Assignments' },
  { id: 'grade', label: 'Grades' },
  { id: 'exam', label: 'Exams' },
];

const activityIcons: Record<string, IconName> = {
  attendance: commonIcons.calendar,
  assignment: commonIcons.note,
  grade: commonIcons.chart,
  exam: commonIcons.file,
  login: commonIcons.lock,
  logout: commonIcons.logout,
};

const activityTints = {
  attendance: 'info',
  assignment: 'primary',
  grade: 'success',
  exam: 'danger',
  login: 'neutral',
  logout: 'neutral',
} as const;

// Pull-to-refresh remounts this section while ctx reloads; keep the filter.
let persistedActivityFilter = 'all';

export function ActivityLogSection({ ctx }: SectionProps) {
  const { colors } = useStudentTheme();
  const [filter, setFilterState] = useState(persistedActivityFilter);
  const setFilter = (value: string) => {
    persistedActivityFilter = value;
    setFilterState(value);
  };
  const activities = ctx.records as Row[];

  const filteredActivities = useMemo(
    () => (filter === 'all' ? activities : activities.filter((activity) => activity.type === filter)),
    [activities, filter],
  );

  return (
    <>
      <SectionHeader title="Activity Log" subtitle="Recent attendance, assignment, grade, and exam activity from your teacher account." />
      <Chips options={filters} selected={filter} onSelect={(id) => setFilter(String(id))} />

      {filteredActivities.length === 0 ? (
        <ListCard>
          <EmptyState icon={commonIcons.clock} title="No activities found" message="There is no activity for the selected filter yet." />
        </ListCard>
      ) : (
        filteredActivities.map((activity, index) => {
          const type = String(activity.type || 'activity').toLowerCase();
          const tint = activityTints[type as keyof typeof activityTints] || 'warning';
          const iconColors = {
            primary: { bg: colors.primarySoft, fg: colors.primaryDeep },
            success: { bg: colors.successSoft, fg: colors.success },
            danger: { bg: colors.dangerSoft, fg: colors.danger },
            warning: { bg: colors.warningSoft, fg: colors.warning },
            info: { bg: colors.infoSoft, fg: colors.info },
            neutral: { bg: colors.surfaceAlt, fg: colors.muted },
          }[tint];
          return (
            <ListCard key={String(activity.id || activity.activity_id || index)}>
              <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
                <View
                  style={{
                    width: 42,
                    height: 42,
                    borderRadius: 14,
                    backgroundColor: iconColors.bg,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <Icon {...(activityIcons[type] || { ios: 'pin', android: 'push_pin' })} size={19} color={iconColors.fg} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <TText style={{ color: colors.text, fontSize: 14.5, fontWeight: '800', textTransform: 'capitalize' }}>
                    {activity.type ? String(activity.type) : 'Activity'}
                  </TText>
                  <TText style={{ color: colors.muted, fontSize: 12.5, lineHeight: 18, marginTop: 4 }}>
                    {typeof activity.description === 'string' && activity.description
                      ? activity.description
                      : 'No description provided.'}
                  </TText>
                  <TText style={{ color: colors.faint, fontSize: 11, marginTop: 7 }}>
                    {formatDisplayDateTime(activity.timestamp || activity.created_at)}
                  </TText>
                </View>
              </View>
            </ListCard>
          );
        })
      )}
    </>
  );
}
