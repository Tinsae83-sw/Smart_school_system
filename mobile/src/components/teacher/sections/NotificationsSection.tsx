import { Text, View } from 'react-native';

import type { SectionProps } from '@/features/teacher/context';
import { displayValue } from '@/features/teacher/shared';

import { teacherStyles as styles } from '../styles';
import { Empty, Panel, PrimaryButton } from '../ui';

export function NotificationsSection({ ctx }: SectionProps) {
  return (
    <Panel>
      <Text style={styles.panelTitle}>Recent notifications</Text>
      {ctx.records.some((item) => !item.is_read) ? (
        <PrimaryButton
          label="Mark all as read"
          secondary
          disabled={ctx.saving}
          onPress={() =>
            void ctx.saveAction(async () => {
              const unread = ctx.records.filter((item) => !item.is_read && item.notification_id);
              await Promise.all(
                unread.map((item) => ctx.request(`/teacher/notifications/${item.notification_id}/read`, 'PUT')),
              );
            }, 'All notifications marked as read.')
          }
        />
      ) : null}
      {ctx.records.length ? ctx.records.map((item) => (
        <View key={item.notification_id} style={styles.listCard}>
          <View style={styles.rowBetween}>
            <Text style={[styles.rowTitle, styles.flex]}>{displayValue(item.title || item.type || 'Notification')}</Text>
            {!item.is_read ? <Text style={styles.unreadDot}>NEW</Text> : null}
          </View>
          <Text style={styles.bodyText}>{displayValue(item.message || item.content)}</Text>
          <Text style={styles.muted}>{item.created_at ? new Date(item.created_at).toLocaleString() : ''}</Text>
          {!item.is_read ? (
            <PrimaryButton
              label="Mark as read"
              secondary
              onPress={() =>
                void ctx.saveAction(
                  () => ctx.request(`/teacher/notifications/${item.notification_id}/read`, 'PUT').then(() => undefined),
                  'Notification marked as read.',
                )
              }
            />
          ) : null}
        </View>
      )) : <Empty text="You are all caught up." />}
    </Panel>
  );
}
