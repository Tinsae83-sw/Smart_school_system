import { useMemo, useState } from 'react';
import { Linking, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Badge, Button, Chips, EmptyState, Icon, SectionHeader, TText } from '@/components/student/ui';
import type { IconName } from '@/components/student/ui';
import { API_BASE } from '@/lib/student-api';

import type { SectionProps } from '../context';
import { commonIcons } from '../icons';
import { formatDisplayDateTime, type Row } from '../shared';
import { ListCard, useStudentTheme } from '../ui';


const notificationIcons: Record<string, IconName> = {
  ASSIGNMENT: commonIcons.note,
  EXAM: commonIcons.file,
  ATTENDANCE: commonIcons.calendar,
  GRADE: commonIcons.chart,
  MESSAGE: commonIcons.send,
  SYSTEM: commonIcons.settings,
};

const notificationTints = {
  ASSIGNMENT: 'info',
  EXAM: 'danger',
  ATTENDANCE: 'success',
  GRADE: 'primary',
  MESSAGE: 'warning',
  SYSTEM: 'neutral',
} as const;

// saveAction reloads ctx.records, which briefly swaps this section for the
// shared loading view. Persist the filter so "Unread" survives mark-as-read.
let persistedNotificationFilter: 'all' | 'unread' = 'all';

export function NotificationsSection({ ctx }: SectionProps) {
  const { colors } = useStudentTheme();
  const [filter, setFilterState] = useState<'all' | 'unread'>(persistedNotificationFilter);
  const [selected, setSelected] = useState<Row | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const setFilter = (value: 'all' | 'unread') => {
    persistedNotificationFilter = value;
    setFilterState(value);
  };
  const notifications = ctx.records as Row[];

  const unreadNotifications = useMemo(
    () => notifications.filter((notification) => !notification.is_sent),
    [notifications],
  );
  const filteredNotifications = filter === 'unread' ? unreadNotifications : notifications;

  const openDetail = (notification: Row) => {
    if (!notification.is_sent && notification.notification_id) {
      void markAsRead(Number(notification.notification_id));
    }
    const directUrl = String(notification.linkUrl || notification.link_url || '').trim();
    if (directUrl.startsWith('/') && !directUrl.startsWith('//')) {
      openLink(directUrl);
      return;
    }

    setSelected(notification);
    setDetailLoading(true);
    const id = Number(notification.notification_id || notification.id);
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
      await ctx.request(`/teacher/notifications/${notificationId}/read`, 'PUT');
    }, 'Notification marked as read.');
  };

  const markAllAsRead = () => {
    void ctx.saveAction(async () => {
      await Promise.all(
        unreadNotifications.map((notification) =>
          ctx.request(`/teacher/notifications/${notification.notification_id}/read`, 'PUT'),
        ),
      );
    }, 'All notifications marked as read.');
  };

  return (
    <>
      <SectionHeader title="Notifications" subtitle="Assignment, exam, attendance, grade, message, and system notifications." />
      <Chips
        options={[
          { id: 'all', label: `All (${notifications.length})` },
          { id: 'unread', label: `Unread (${unreadNotifications.length})` },
        ]}
        selected={filter}
        onSelect={(id) => setFilter(id as 'all' | 'unread')}
      />

      {unreadNotifications.length ? (
        <View style={{ alignItems: 'flex-end', marginBottom: 10 }}>
          <Button
            label="Mark all as read"
            variant="secondary"
            disabled={ctx.saving}
            onPress={markAllAsRead}
            style={{ minHeight: 34, paddingHorizontal: 8 }}
            labelStyle={{ fontSize: 12 }}
          />
        </View>
      ) : null}

      {filteredNotifications.length === 0 ? (
        <ListCard>
          <EmptyState icon={commonIcons.bell} title="No notifications found" message="You are all caught up right now." />
        </ListCard>
      ) : (
        filteredNotifications.map((notification) => {
          const type = String(notification.type || '').toUpperCase();
          const unread = !notification.is_sent;
          const tint = notificationTints[type as keyof typeof notificationTints] || 'neutral';
          const iconColors = {
            primary: { bg: colors.primarySoft, fg: colors.mode === 'dark' ? colors.primary : colors.primaryDeep },
            success: { bg: colors.successSoft, fg: colors.success },
            danger: { bg: colors.dangerSoft, fg: colors.danger },
            warning: { bg: colors.warningSoft, fg: colors.warning },
            info: { bg: colors.infoSoft, fg: colors.info },
            neutral: { bg: colors.surfaceAlt, fg: colors.muted },
          }[tint];
          const content = String(notification.content || '');
          return (
            <Pressable key={notification.notification_id || notification.id || String(content)} onPress={() => openDetail(notification)}>
            <ListCard
              style={unread ? { borderColor: colors.primaryBorder, backgroundColor: colors.primarySoft } : undefined}>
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
                  <Icon {...(notificationIcons[type] || commonIcons.bell)} size={19} color={iconColors.fg} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                        <TText style={{ color: colors.text, fontSize: 14.5, fontWeight: '800', flexShrink: 1 }} numberOfLines={1}>
                          {content.split(':')[0] || 'Notification'}
                        </TText>
                        {unread ? <Badge tone="primary">Unread</Badge> : null}
                      </View>
                      <TText style={{ color: colors.muted, fontSize: 12.5, lineHeight: 18, marginTop: 4 }}>
                        {content || 'No content provided.'}
                      </TText>
                      <TText style={{ color: colors.faint, fontSize: 11, marginTop: 7 }}>
                        {formatDisplayDateTime(notification.sent_at || notification.created_at)}
                      </TText>
                    </View>
                  </View>
                  {unread ? (
                    <View style={{ alignItems: 'flex-end', marginTop: 10 }}>
                      <Button
                        label="Mark as read"
                        variant="secondary"
                        disabled={ctx.saving}
                        onPress={() => markAsRead(notification.notification_id)}
                        style={{ minHeight: 34, paddingHorizontal: 12 }}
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
              <TText style={[styles.typeBadge, { color: colors.primary, backgroundColor: colors.primarySoft }]}>
                {String(selected?.type || 'SYSTEM').toUpperCase()}
              </TText>
              <TText style={[styles.modalTitle, { color: colors.text }]}>
                {String(selected?.title || String(selected?.content || '').split(':')[0] || 'Notification')}
              </TText>
              <TText style={[styles.modalDate, { color: colors.faint }]}>
                {formatDisplayDateTime(selected?.createdAt || selected?.sent_at || selected?.created_at)}
              </TText>
              <View style={[styles.bodyBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                <TText style={[styles.modalBody, { color: colors.text }]}>
                  {detailLoading && !(selected?.body || selected?.content)
                    ? 'Loading...'
                    : String(selected?.body || selected?.content || 'No content provided.')}
                </TText>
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
