import { Text, View } from 'react-native';

import type { SectionProps } from '@/features/teacher/context';
import { displayValue } from '@/features/teacher/shared';

import { teacherStyles as styles } from '../styles';
import { Empty, Panel } from '../ui';

export function ActivityLogSection({ ctx }: SectionProps) {
  return (
    <Panel>
      <Text style={styles.panelTitle}>Recent activity</Text>
      {ctx.records.length ? ctx.records.map((item, index) => (
        <View key={String(item.activity_id || item.log_id || index)} style={styles.listRow}>
          <View style={styles.activityDot} />
          <View style={styles.flex}>
            <Text style={styles.rowTitle}>{displayValue(item.action || item.activity || item.description)}</Text>
            <Text style={styles.muted}>{displayValue(item.created_at || item.timestamp)}</Text>
          </View>
        </View>
      )) : <Empty text="No activity has been recorded." />}
    </Panel>
  );
}
