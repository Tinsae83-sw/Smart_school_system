import { useMemo, useState } from 'react';
import { Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button, Chips, EmptyState, Icon, SectionHeader } from '@/components/student/ui';
import type { IconName } from '@/components/student/ui';
import { API_BASE } from '@/lib/student-api';

import type { SectionProps } from '../context';
import { commonIcons } from '../icons';
import { useParentT } from '../i18n';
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
  const t = useParentT();
  const n = t.notifications;
  const [filter, setFilterState] = useState<'all' | 'unread'>(persistedNotificationFilter);
  const [selected, setSelected] = useState<Row | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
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

  const openDetail = (notification: Row) => {
    if (!notification.read && notification.id) {
      void markAsRead(Number(notification.id));
    }
    const directUrl = String(notification.linkUrl || notification.link_url || '').trim();
    if (directUrl.startsWith('/') && !directUrl.startsWith('//')) {
      openLink(directUrl);
      return;
    }

    setSelected(notification);
    setDetailLoading(true);
    const id = Number(notification.id);
    if (Number.isInteger(id) && id > 0) {
      void ctx
        .request(`/notifications/${id}`, 'GET')
        .then((detail) => {
          if (detail && typeof detail === 'object') {
            const detailRow = detail as Row;
            const resolvedUrl = String(detailRow.linkUrl || detailRow.link_url || '').trim();
            if (resolvedUrl.startsWith('/') && !resolvedUrl.startsWith('//')) {
              setSelected(null);
              openLink(resolvedUrl);
              return;
            }
            setSelected({ ...notification, ...detailRow });
          }
        })
        .catch(() => ctx.notify('This record is unavailable or you do not have permission to view it.', 'error'))
        .finally(() => setDetailLoading(false));
    } else {
      setDetailLoading(false);
    }
  };

  const openLink = (url: unknown) => {
    const href = String(url || '').trim();
    if (!href) return;
    const resolved = href.startsWith('http') ? href : `${API_BASE.replace(/\/api$/, '')}${href}`;
    void Linking.openURL(resolved).catch(() => undefined);
  };

  const markAsRead = (notificationId: number) => {
    void ctx.saveAction(async () => {
      await ctx.request('/parent/notifications/read', 'POST', { notificationId });
      ctx.setRecords((current) =>
        current.map((item) => (Number(item.id) === Number(notificationId) ? { ...item, read: true } : item)),
      );
    }, n.markedAsRead);
  };

  const markAllAsRead = () => {
    void ctx.saveAction(async () => {
      for (const notification of unreadNotifications) {
        await ctx.request('/parent/notifications/read', 'POST', { notificationId: notification.id });
      }
      ctx.setRecords((current) => current.map((item) => ({ ...item, read: true })));
    }, n.allMarkedAsRead);
  };

  return (
    <>
      <SectionHeader
        title={n.title}
        subtitle={n.unreadCount.replace('{count}', String(unreadNotifications.length))}
        right={
          unreadNotifications.length ? (
            <Button
              label={n.markAllRead}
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
          { id: 'all', label: n.all.replace('{count}', String(notifications.length)) },
          { id: 'unread', label: n.unread.replace('{count}', String(unreadNotifications.length)) },
        ]}
        selected={filter}
        onSelect={(id) => setFilter(id as 'all' | 'unread')}
      />

      {filteredNotifications.length === 0 ? (
        <ListCard>
          <EmptyState
            icon={commonIcons.bell}
            title={filter === 'unread' ? n.noUnread : n.noneYet}
            message={filter === 'unread' ? n.caughtUp : n.appearHere}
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
            <Pressable key={notification.id || String(notification.title)} onPress={() => openDetail(notification)}>
            <ListCard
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
                      {String(notification.title || t.common.notification)}
                    </Text>
                    {unread ? (
                      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary }} />
                    ) : null}
                  </View>
                  {notification.body ? (
                    <Text style={{ color: colors.muted, fontSize: 12.5, lineHeight: 18, marginTop: 4 }} numberOfLines={2}>
                      {String(notification.body)}
                    </Text>
                  ) : null}
                  <Text style={{ color: colors.faint, fontSize: 11, marginTop: 7 }}>
                    {formatDisplayDateTime(notification.created_at || notification.createdAt)}
                  </Text>
                  {unread ? (
                    <View style={{ alignItems: 'flex-end', marginTop: 10 }}>
                      <Button
                        label={n.markRead}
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
            </Pressable>
          );
        })
      )}

      <Modal visible={Boolean(selected)} transparent animationType="fade" onRequestClose={() => setSelected(null)}>
        <Pressable style={styles.backdrop} onPress={() => setSelected(null)}>
          <Pressable
            style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
            onPress={() => undefined}>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={[styles.typeBadge, { color: colors.primary, backgroundColor: colors.primarySoft }]}>
                {String(selected?.type || 'SYSTEM').toUpperCase()}
              </Text>
              <Text style={[styles.modalTitle, { color: colors.text }]}>
                {String(selected?.title || t.common.notification)}
              </Text>
              <Text style={[styles.modalDate, { color: colors.faint }]}>
                {formatDisplayDateTime(selected?.createdAt || selected?.created_at)}
              </Text>
              <View style={[styles.bodyBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                <Text style={[styles.modalBody, { color: colors.text }]}>
                  {detailLoading && !(selected?.body || selected?.content)
                    ? '...'
                    : String(selected?.body || selected?.content || '')}
                </Text>
              </View>
              <View style={styles.modalActions}>
                {selected?.linkUrl || selected?.link_url ? (
                  <Button
                    label="Open record"
                    onPress={() => {
                      const href = selected?.linkUrl || selected?.link_url;
                      setSelected(null);
                      openLink(href);
                    }}
                  />
                ) : null}
                <Button label="Close" variant="secondary" onPress={() => setSelected(null)} />
              </View>
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 18,
    maxHeight: '80%',
  },
  typeBadge: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    fontSize: 11,
    fontWeight: '700',
    overflow: 'hidden',
  },
  modalTitle: { fontSize: 18, fontWeight: '800', marginTop: 10 },
  modalDate: { fontSize: 12, marginTop: 4 },
  bodyBox: {
    marginTop: 14,
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
  },
  modalBody: { fontSize: 14, lineHeight: 21 },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 16,
    flexWrap: 'wrap',
  },
});
