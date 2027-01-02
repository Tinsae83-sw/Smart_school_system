import { useMemo, useState } from 'react';
import { Linking, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { API_BASE } from '@/lib/student-api';
import { Button, Chips, EmptyState, Icon, SectionHeader, TText } from '@/components/student/ui';
import { useStudentTheme } from '@/components/student/theme';

import type { SectionProps } from '../context';
import { commonIcons } from '../icons';
import { asArray, formatDisplayDateTime, type Row } from '../shared';
import { ListCard } from '@/features/teacher/ui';

const notificationTypes = [
  'ALL',
  'ASSIGNMENT',
  'GRADE',
  'ATTENDANCE',
  'MESSAGE',
  'SYSTEM',
  'EVALUATION',
] as const;

const typeLabels: Record<string, string> = {
  ASSIGNMENT: 'A',
  GRADE: 'G',
  ATTENDANCE: 'AT',
  MESSAGE: 'M',
  EVALUATION: 'E',
  SYSTEM: 'S',
};

const notificationTints = {
  ASSIGNMENT: 'warning',
  GRADE: 'success',
  ATTENDANCE: 'info',
  MESSAGE: 'primary',
  EVALUATION: 'warning',
  SYSTEM: 'neutral',
} as const;

// saveAction reloads ctx.records, which briefly swaps this section for the
// shared loading view. Persist the filter so it survives mark-as-read.
let persistedNotificationFilter: string = 'ALL';

export function NotificationsSection({ ctx }: SectionProps) {
  const { colors } = useStudentTheme();
  const [filter, setFilterState] = useState<string>(persistedNotificationFilter);
  const [selected, setSelected] = useState<Row | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const setFilter = (value: string) => {
    persistedNotificationFilter = value;
    setFilterState(value);
  };
  const notifications = asArray<Row>(ctx.records);

  const openDetail = (notification: Row) => {
    if (!notification.read && (notification.id || notification.notification_id)) {
      void markAsRead(notification.id || notification.notification_id);
    }
    const directUrl = String(notification.linkUrl || notification.link_url || '').trim();
    if (directUrl.startsWith('/') && !directUrl.startsWith('//')) {
      openEvaluation(directUrl);
      return;
    }

    setSelected(notification);
    setDetailLoading(true);
    const id = Number(notification.id || notification.notification_id);
    if (Number.isInteger(id) && id > 0) {
      void ctx
        .request(`/notifications/${id}`, 'GET')
        .then((detail) => {
          if (detail && typeof detail === 'object') {
            const detailRow = detail as Row;
            const resolvedUrl = String(detailRow.linkUrl || detailRow.link_url || '').trim();
            if (resolvedUrl.startsWith('/') && !resolvedUrl.startsWith('//')) {
              setSelected(null);
              openEvaluation(resolvedUrl);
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

  const unreadNotifications = useMemo(
    () => notifications.filter((notification) => !notification.read),
    [notifications],
  );
  const filteredNotifications = useMemo(
    () =>
      filter === 'ALL'
        ? notifications
        : notifications.filter((notification) => String(notification.type || '').toUpperCase() === filter),
    [notifications, filter],
  );

  const markAsRead = (notificationId: number | string) => {
    void ctx.saveAction(async () => {
      await ctx.request('/student/notifications/read', 'POST', { notificationId });
      ctx.setRecords((current) =>
        current.map((item) => (Number(item.id) === Number(notificationId) ? { ...item, read: true } : item)),
      );
    }, 'Notification marked as read.');
  };

  const markAllAsRead = () => {
    void ctx.saveAction(async () => {
      await ctx.request('/student/notifications/read', 'POST', { notificationId: 'all' });
      ctx.setRecords((current) => current.map((item) => ({ ...item, read: true })));
    }, 'All notifications marked as read.');
  };

  const openEvaluation = (url: unknown) => {
    const href = String(url || '');
    if (!href) return;
    void Linking.openURL(href.startsWith('http') ? href : `${API_BASE}${href}`).catch(() =>
      ctx.notify('Could not open the evaluation link.', 'error'),
    );
  };

  return (
    <View>
      <SectionHeader
        title="Notifications"
        subtitle="Stay on top of deadlines and announcements."
        right={
          unreadNotifications.length ? (
            <Button
              label={`Mark all read (${unreadNotifications.length})`}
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
        options={notificationTypes.map((type) => ({
          id: type,
          label: type === 'ALL' ? `All (${notifications.length})` : type,
        }))}
        selected={filter}
        onSelect={(id) => setFilter(String(id))}
      />

      {filteredNotifications.length === 0 ? (
        <ListCard>
          <EmptyState
            icon={commonIcons.bell}
            title="No notifications"
            message="No notifications match the selected filter."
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
              style={
                unread
                  ? { borderColor: colors.infoBorder, backgroundColor: colors.infoSoft }
                  : undefined
              }>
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
                  <TText style={{ color: iconColors.fg, fontSize: 11, fontWeight: '800' }}>
                    {typeLabels[type] || 'S'}
                  </TText>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                    <TText style={{ color: colors.text, fontSize: 14, fontWeight: '800', flexShrink: 1 }} numberOfLines={2}>
                      {String(notification.title || 'Notification')}
                    </TText>
                    {unread ? (
                      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary }} />
                    ) : null}
                  </View>
                  {notification.content || notification.body ? (
                    <TText style={{ color: colors.muted, fontSize: 12.5, lineHeight: 18, marginTop: 4 }}>
                      {String(notification.content || notification.body)}
                    </TText>
                  ) : null}
                  <TText style={{ color: colors.faint, fontSize: 11, marginTop: 7 }}>
                    {formatDisplayDateTime(notification.sent_at || notification.created_at)}
                  </TText>
                  {type === 'EVALUATION' && notification.metadata?.evaluation_url ? (
                    <Pressable
                      onPress={() => openEvaluation(notification.metadata.evaluation_url)}
                      style={({ pressed }) => [
                        styles.evalButton,
                        {
                          backgroundColor: colors.warning,
                          opacity: pressed ? 0.85 : 1,
                        },
                      ]}>
                      <Icon ios="arrow.up.right.square" android="open_in_new" size={14} color="#FFFFFF" />
                      <TText style={styles.evalButtonText}>Complete Evaluation</TText>
                    </Pressable>
                  ) : null}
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
                {String(selected?.title || 'Notification')}
              </TText>
              <TText style={[styles.modalDate, { color: colors.faint }]}>
                {formatDisplayDateTime(selected?.createdAt || selected?.sent_at || selected?.created_at)}
              </TText>
              <View style={[styles.bodyBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                <TText style={[styles.modalBody, { color: colors.text }]}>
                  {detailLoading && !(selected?.body || selected?.content)
                    ? 'Loading...'
                    : String(selected?.body || selected?.content || '')}
                </TText>
              </View>
              <View style={styles.modalActions}>
                {selected?.linkUrl || selected?.link_url || selected?.metadata?.evaluation_url ? (
                  <Button
                    label="Open record"
                    onPress={() => {
                      const href = selected?.linkUrl || selected?.link_url || selected?.metadata?.evaluation_url;
                      setSelected(null);
                      openEvaluation(href);
                    }}
                  />
                ) : null}
                <Button label="Close" variant="secondary" onPress={() => setSelected(null)} />
              </View>
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  evalButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
    marginTop: 10,
  },
  evalButtonText: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '800' },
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
