import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';

import { Button, Chips, EmptyState, Icon, SectionHeader } from '@/components/student/ui';
import type { IconName } from '@/components/student/ui';

import type { SectionProps } from '../context';
import { commonIcons } from '../icons';
import { formatDisplayDateTime, type Row } from '../shared';
import { ListCard, useStudentTheme } from '../ui';

const notificationIcons: Record<string, IconName> = {
  ATTENDANCE: { ios: 'calendar', android: 'event_note' },
  GRADE: { ios: 'chart.bar', android: 'analytics' },
  ASSIGNMENT: { ios: 'checkmark.square', android: 'assignment_turned_in' },
  MESSAGE: { ios: 'message', android: 'chat' },
  PAYMENT: { ios: 'creditcard', android: 'payments' },
};

const notificationTints = {
  ATTENDANCE: 'danger',
  GRADE: 'success',
  ASSIGNMENT: 'info',
  MESSAGE: 'primary',
  PAYMENT: 'warning',
} as const;

// saveAction reloads ctx.records, which briefly swaps this section for the
// shared loading view. Persist the filter so "Unread" survives mark-as-read.
let persistedNotificationFilter: 'all' | 'unread' = 'all';

export function NotificationsSection({ ctx }: SectionProps) {
  const { colors } = useStudentTheme();
  const [filter, setFilterState] = useState<'all' | 'unread'>(persistedNotificationFilter);
  const setFilter = (value: 'all' | 'unread') => {
    persistedNotificationFilter = value;
    setFilterState(value);
  };
  const notifications = ctx.records as Row[];

  const unreadNotifications = useMemo(
    () => notifications.filter((notification) => !notification.read),
    [notifications],
  );
  const filteredNotifications = filter === 'unread' ? unreadNotifications : notifications;

  const markAsRead = (notificationId: number) => {
    void ctx.saveAction(async () => {
      await ctx.request('/parent/notifications/read', 'POST', { notificationId });
      ctx.setRecords((current) =>
        current.map((item) => (Number(item.id) === Number(notificationId) ? { ...item, read: true } : item)),
      );
    }, 'Notification marked as read.');
  };

  const markAllAsRead = () => {
    void ctx.saveAction(async () => {
      for (const notification of unreadNotifications) {
        await ctx.request('/parent/notifications/read', 'POST', { notificationId: notification.id });
      }
      ctx.setRecords((current) => current.map((item) => ({ ...item, read: true })));
    }, 'All notifications marked as read.');
  };

  return (
    <>
      <SectionHeader
        title="Notifications"
        subtitle={`${unreadNotifications.length} unread notification${unreadNotifications.length !== 1 ? 's' : ''}`}
        right={
          unreadNotifications.length ? (
            <Button
              label="Mark all as read"
              variant="secondary"
              disabled={ctx.saving}
              onPress={markAllAsRead}
              style={{ minHeight: 34, paddingHorizontal: 10 }}
              labelStyle={{ fontSize: 11.5 }}
            />
          ) : undefined
        }
      />
      <Chips
        options={[
          { id: 'all', label: `All (${notifications.length})` },
          { id: 'unread', label: `Unread (${unreadNotifications.length})` },
        ]}
        selected={filter}
        onSelect={(id) => setFilter(id as 'all' | 'unread')}
      />

      {filteredNotifications.length === 0 ? (
        <ListCard>
          <EmptyState
            icon={commonIcons.bell}
            title={filter === 'unread' ? 'No unread notifications' : 'No notifications yet'}
            message={filter === 'unread' ? 'You are all caught up.' : 'New notifications will appear here.'}
          />
        </ListCard>
      ) : (
        filteredNotifications.map((notification) => {
          const type = String(notification.type || '').toUpperCase();
          const unread = !notification.read;
          const tint = notificationTints[type as keyof typeof notificationTints] || 'neutral';
          const iconColors = {
            primary: { bg: colors.primarySoft, fg: colors.mode === 'dark' ? colors.primary : colors.primaryDeep },
            success: { bg: colors.successSoft, fg: colors.success },
            danger: { bg: colors.dangerSoft, fg: colors.danger },
            warning: { bg: colors.warningSoft, fg: colors.warning },
            info: { bg: colors.infoSoft, fg: colors.info },
            neutral: { bg: colors.surfaceAlt, fg: colors.muted },
          }[tint];
          return (
            <ListCard
              key={notification.id || String(notification.title)}
              style={unread ? { borderColor: colors.primaryBorder, backgroundColor: colors.primarySoft } : undefined}>
              <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
                <View
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 13,
                    backgroundColor: iconColors.bg,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <Icon {...(notificationIcons[type] || commonIcons.bell)} size={18} color={iconColors.fg} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                    <Text style={{ color: colors.text, fontSize: 14, fontWeight: '800', flexShrink: 1 }} numberOfLines={2}>
                      {String(notification.title || 'Notification')}
                    </Text>
                    {unread ? (
                      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary }} />
                    ) : null}
                  </View>
                  {notification.body ? (
                    <Text style={{ color: colors.muted, fontSize: 12.5, lineHeight: 18, marginTop: 4 }}>
                      {String(notification.body)}
                    </Text>
                  ) : null}
                  <Text style={{ color: colors.faint, fontSize: 11, marginTop: 7 }}>
                    {formatDisplayDateTime(notification.created_at)}
                  </Text>
                  {unread ? (
                    <View style={{ alignItems: 'flex-end', marginTop: 10 }}>
                      <Button
                        label="Mark read"
                        variant="secondary"
                        disabled={ctx.saving}
                        onPress={() => markAsRead(notification.id)}
                        style={{ minHeight: 32, paddingHorizontal: 12 }}
                        labelStyle={{ fontSize: 11.5 }}
                      />
                    </View>
                  ) : null}
                </View>
              </View>
            </ListCard>
          );
        })
      )}
    </>
  );
}
