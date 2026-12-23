import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { v, validateForm } from '@/lib/validation';
import { API_BASE, teacherApi } from '@/lib/teacher-api';
import {
  Avatar,
  Badge,
  Card,
  EmptyState,
  Icon,
  SectionHeader,
  TText,
  TTextInput,
} from '@/components/student/ui';

import type { SectionProps } from '../context';
import { useStudentTheme } from '../ui';
import { commonIcons } from '../icons';
import { asArray, displayValue, formatDisplayDateTime, type Row } from '../shared';

type ContactFilter = 'ALL' | 'STUDENT' | 'PARENT';

function formatFileSize(bytes: number) {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function attachmentName(url: string) {
  try {
    return decodeURIComponent(url.split('/').pop()?.split('?')[0] || 'attachment');
  } catch {
    return url.split('/').pop() || 'attachment';
  }
}

function attachmentUrl(url: string) {
  return url.startsWith('http') ? url : `${API_BASE}${url}`;
}

function contactType(contact: Row, fallback?: string) {
  return String(contact.type || fallback || 'CONTACT').toUpperCase();
}

function matchesSearch(contact: Row, query: string) {
  const q = query.toLowerCase();
  if (!q) return true;
  return [
    contact.full_name,
    contact.student_number,
    contact.class_name,
    contact.guardian_of,
    contact.guardian_name,
    contact.email,
    contact.phone_number,
  ].some((value) => String(value ?? '').toLowerCase().includes(q));
}

export function MessagesSection({ ctx }: SectionProps) {
  const { colors } = useStudentTheme();
  const [contactFilter, setContactFilter] = useState<ContactFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [draft, setDraft] = useState('');
  const chatScrollRef = useRef<any>(null);

  const contacts = useMemo<Row[]>(() => {
    const contactData = (ctx.data?.contacts || {}) as Row;
    const studentsList = asArray<Row>(contactData.students).map((item) => ({
      ...item,
      type: contactType(item, 'STUDENT'),
    }));
    const parentsList = asArray<Row>(contactData.parents).map((item) => ({
      ...item,
      type: contactType(item, 'PARENT'),
    }));
    if (studentsList.length || parentsList.length) return [...studentsList, ...parentsList];
    // Fallback: ctx.contacts is the merged students + parents list.
    return ctx.contacts.map((item) => ({ ...item, type: contactType(item) }));
  }, [ctx.data, ctx.contacts]);

  const selectedContact = useMemo(
    () => contacts.find((contact) => Number(contact.user_id) === Number(ctx.selectedContactId)) || null,
    [contacts, ctx.selectedContactId],
  );

  const messages = useMemo(
    () =>
      asArray<Row>(ctx.records)
        .slice()
        .sort((a, b) => String(a.timestamp || '').localeCompare(String(b.timestamp || ''))),
    [ctx.records],
  );

  const filteredContacts = useMemo(
    () =>
      contacts.filter((contact) => {
        const type = contactType(contact);
        const matchesType = contactFilter === 'ALL' || type === contactFilter;
        return matchesType && matchesSearch(contact, searchQuery);
      }),
    [contacts, contactFilter, searchQuery],
  );

  const thread = useMemo(() => {
    if (!selectedContact) return [];
    const contactId = Number(selectedContact.user_id);
    return messages.filter(
      (message) =>
        Number(message.sender_id) === contactId || Number(message.receiver_id) === contactId,
    );
  }, [messages, selectedContact]);

  const unreadFor = (contact: Row) =>
    messages.filter(
      (message) => Number(message.sender_id) === Number(contact.user_id) && !message.is_read,
    ).length;

  // Scroll to the newest message when the thread or its length changes.
  useEffect(() => {
    if (!selectedContact) return;
    const timer = setTimeout(() => chatScrollRef.current?.scrollToEnd({ animated: false }), 80);
    return () => clearTimeout(timer);
  }, [selectedContact, messages.length]);

  // Mark unread incoming messages as read when a conversation is opened.
  useEffect(() => {
    if (!selectedContact || !ctx.token) return;
    const contactId = Number(selectedContact.user_id);
    const unread = messages.filter(
      (message) => Number(message.sender_id) === contactId && !message.is_read,
    );
    if (!unread.length) return;
    unread.forEach((message) => {
      void ctx
        .request(`/teacher/messages/${message.message_id}/read`, 'PUT')
        .then(() => {
          ctx.setRecords((current) =>
            current.map((item) =>
              Number(item.message_id) === Number(message.message_id) ? { ...item, is_read: true } : item,
            ),
          );
        })
        .catch(() => {
          // Ignore mark-read errors, mirroring the web behaviour.
        });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedContact, messages, ctx.token]);

  const openAttachment = (url: string) => {
    void Linking.openURL(attachmentUrl(url)).catch(() =>
      ctx.notify('Could not open attachment.', 'error'),
    );
  };

  const sendMessage = () => {
    if (!selectedContact) {
      ctx.notify('Please select a recipient from your contact list.', 'error');
      return;
    }
    const trimmed = draft.trim();
    if (!trimmed && !ctx.messageFile) {
      ctx.notify('Message body or attachment is required.', 'error');
      return;
    }
    const contentCheck = validateForm(
      { content: trimmed },
      { content: [v.maxLength(1000, 'Message')] },
    );
    if (!contentCheck.isValid) {
      ctx.notify(contentCheck.errors.content, 'error');
      return;
    }
    if (ctx.messageFile?.size && ctx.messageFile.size > 50 * 1024 * 1024) {
      ctx.notify('File size must be under 50MB', 'error');
      return;
    }
    void ctx.saveAction(async () => {
      let attachment: string | undefined;
      if (ctx.messageFile) {
        const body = new FormData();
        body.append('attachment', {
          uri: ctx.messageFile.uri,
          name: ctx.messageFile.name,
          type: ctx.messageFile.mimeType || 'application/octet-stream',
        } as never);
        const uploaded = await teacherApi<{ url: string }>('/teacher/messages/upload-attachment', ctx.token!, {
          method: 'POST',
          body,
        });
        attachment = uploaded.url;
      }
      await ctx.request('/teacher/messages', 'POST', {
        receiver_id: selectedContact.user_id,
        content: trimmed || ' ',
        attachment,
      });
      setDraft('');
      ctx.setMessageFile(null);
    }, 'Message sent.');
  };

  return (
    <View>
      <SectionHeader
        title="Teacher Communication"
        subtitle="Direct messaging with students and parents across your assigned classes"
      />

      {!selectedContact ? (
        <Card>
          <TTextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search student or parent..."
            placeholderTextColor={colors.faint}
            style={[styles.searchInput, { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text }]}
          />
          <View style={styles.filterRow}>
            {(['ALL', 'STUDENT', 'PARENT'] as const).map((tab) => {
              const selected = contactFilter === tab;
              return (
                <Pressable
                  key={tab}
                  onPress={() => setContactFilter(tab)}
                  style={[styles.filterChip, { borderColor: selected ? colors.primary : colors.border, backgroundColor: selected ? colors.primary : colors.surface }]}>
                  <TText style={{ color: selected ? colors.onPrimary : colors.muted, fontSize: 12, fontWeight: selected ? '700' : '600' }}>
                    {tab === 'ALL' ? 'All' : tab === 'STUDENT' ? 'Students' : 'Parents'}
                  </TText>
                </Pressable>
              );
            })}
          </View>

          {filteredContacts.length === 0 ? (
            <EmptyState
              icon={{ ios: 'person.2', android: 'groups' }}
              title="No contacts found"
              message="No contacts match your query."
            />
          ) : (
            filteredContacts.map((contact, index) => {
              const type = contactType(contact);
              const unread = unreadFor(contact);
              const selected = Number(contact.user_id) === Number(ctx.selectedContactId);
              return (
                <Pressable
                  key={`${type}-${contact.user_id}-${index}`}
                  onPress={() => ctx.setSelectedContactId(Number(contact.user_id))}>
                  <View
                    style={[
                      styles.contactRow,
                      {
                        borderTopColor: colors.border,
                        borderTopWidth: index === 0 ? 0 : StyleSheet.hairlineWidth,
                        backgroundColor: selected ? colors.primarySoft : 'transparent',
                      },
                    ]}>
                    <Avatar name={contact.full_name} size={44} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={styles.rowBetween}>
                        <TText numberOfLines={1} style={[styles.contactName, { color: colors.text }]}>
                          {displayValue(contact.full_name)}
                        </TText>
                        {unread > 0 ? (
                          <View style={[styles.unreadBadge, { backgroundColor: colors.primary }]}>
                            <TText style={styles.unreadBadgeText}>{unread > 99 ? '99+' : unread}</TText>
                          </View>
                        ) : null}
                      </View>
                      <View style={[styles.rowWrap, { marginTop: 4 }]}>
                        <Badge tone={type === 'STUDENT' ? 'info' : 'primary'}>{type}</Badge>
                        {contact.class_name ? (
                          <TText numberOfLines={1} style={[styles.contactMeta, { color: colors.muted }]}>
                            {displayValue(contact.class_name)}
                          </TText>
                        ) : null}
                        {contact.relationship ? (
                          <TText numberOfLines={1} style={[styles.contactMeta, { color: colors.muted }]}>
                            {displayValue(contact.relationship)}
                          </TText>
                        ) : null}
                      </View>
                      {type === 'PARENT' && contact.guardian_of ? (
                        <TText numberOfLines={1} style={[styles.contactMeta, { color: colors.success, marginTop: 3 }]}>
                          Guardian of: {displayValue(contact.guardian_of)}
                        </TText>
                      ) : null}
                      {type === 'STUDENT' && contact.guardian_name ? (
                        <TText numberOfLines={1} style={[styles.contactMeta, { color: colors.muted, marginTop: 3 }]}>
                          Guardian: {displayValue(contact.guardian_name)}
                        </TText>
                      ) : null}
                    </View>
                  </View>
                </Pressable>
              );
            })
          )}
        </Card>
      ) : (
        <Card padded={false}>
          <View style={[styles.chatHeader, { borderBottomColor: colors.border }]}>
            <Pressable onPress={() => ctx.setSelectedContactId(null)} hitSlop={8} style={styles.chatBack}>
              <Icon {...commonIcons.back} size={17} color={colors.primary} />
              <TText style={{ color: colors.primary, fontSize: 12.5, fontWeight: '700' }}>Contacts</TText>
            </Pressable>
            <Avatar name={selectedContact.full_name} size={38} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <TText numberOfLines={1} style={[styles.contactName, { color: colors.text }]}>
                {displayValue(selectedContact.full_name)}
              </TText>
              <TText numberOfLines={2} style={[styles.contactMeta, { color: colors.muted }]}>
                {contactType(selectedContact) === 'STUDENT'
                  ? `Student ID: ${displayValue(selectedContact.student_number)} · ${displayValue(selectedContact.class_name)}${selectedContact.guardian_name ? ` · Guardian: ${displayValue(selectedContact.guardian_name)}` : ''}`
                  : `Parent / Guardian of: ${displayValue(selectedContact.guardian_of || selectedContact.relationship || 'Guardian')}`}
              </TText>
            </View>
          </View>

          <ScrollView ref={chatScrollRef} style={styles.chatScroll} contentContainerStyle={styles.chatContent}>
            {thread.length === 0 ? (
              <EmptyState
                icon={{ ios: 'bubble.left', android: 'chat_bubble_outline' }}
                title="No message history"
                message={`No messages with ${displayValue(selectedContact.full_name)} yet. Type below to start the conversation.`}
              />
            ) : (
              thread.map((message) => {
                const mine = Number(message.sender_id) !== Number(selectedContact.user_id);
                const hasText = Boolean(message.content && message.content.trim() && message.content !== ' ');
                return (
                  <View key={message.message_id} style={[styles.bubbleWrap, mine && styles.bubbleWrapMine]}>
                    <View
                      style={[
                        styles.bubble,
                        mine
                          ? { backgroundColor: colors.primary, borderBottomRightRadius: 6 }
                          : { backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.border, borderBottomLeftRadius: 6 },
                      ]}>
                      {hasText ? (
                        <TText style={mine ? styles.bubbleTextMine : { color: colors.text, fontSize: 13.5, lineHeight: 20 }}>
                          {displayValue(message.content)}
                        </TText>
                      ) : null}
                      {message.attachment ? (
                        <Pressable onPress={() => openAttachment(String(message.attachment))} style={[styles.attachmentRow, { marginTop: hasText ? 6 : 0 }]}>
                          <Icon {...commonIcons.file} size={14} color={mine ? colors.onPrimary : colors.primary} />
                          <TText
                            numberOfLines={1}
                            style={[styles.attachmentText, { color: mine ? colors.onPrimary : colors.primary }]}>
                            {attachmentName(String(message.attachment))}
                          </TText>
                        </Pressable>
                      ) : null}
                      <TText style={[styles.bubbleTime, { color: mine ? 'rgba(255,255,255,0.75)' : colors.faint }]}>
                        {formatDisplayDateTime(message.timestamp)}
                        {mine ? (message.is_read ? '  ✓✓' : '  ✓') : ''}
                      </TText>
                    </View>
                  </View>
                );
              })
            )}
          </ScrollView>

          {ctx.messageFile ? (
            <View style={[styles.attachmentPreview, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
              <Icon {...commonIcons.attach} size={15} color={colors.muted} />
              <View style={{ flex: 1, minWidth: 0, marginLeft: 8 }}>
                <TText numberOfLines={1} style={{ color: colors.text, fontSize: 12.5, fontWeight: '700' }}>
                  {ctx.messageFile.name}
                </TText>
                <TText style={{ color: colors.faint, fontSize: 10.5 }}>{formatFileSize(ctx.messageFile.size || 0)}</TText>
              </View>
              <Pressable onPress={() => ctx.setMessageFile(null)} hitSlop={8}>
                <Icon {...commonIcons.close} size={15} color={colors.muted} />
              </Pressable>
            </View>
          ) : null}

          <View style={[styles.composer, { borderTopColor: colors.border }]}>
            <Pressable
              onPress={() => void ctx.selectDocument(true)}
              style={[styles.attachButton, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
              accessibilityLabel="Attach file">
              <Icon {...commonIcons.attach} size={17} color={colors.muted} />
            </Pressable>
            <TTextInput
              value={draft}
              onChangeText={setDraft}
              placeholder={`Write a message to ${displayValue(selectedContact.full_name)}...`}
              placeholderTextColor={colors.faint}
              multiline
              maxLength={1000}
              style={[styles.messageInput, { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text }]}
            />
            <Pressable
              accessibilityRole="button"
              disabled={ctx.saving || (!draft.trim() && !ctx.messageFile)}
              onPress={sendMessage}
              style={({ pressed }) => [
                styles.sendButton,
                { backgroundColor: colors.primary, opacity: ctx.saving || (!draft.trim() && !ctx.messageFile) ? 0.5 : pressed ? 0.85 : 1 },
              ]}>
              {ctx.saving ? (
                <ActivityIndicator size="small" color={colors.onPrimary} />
              ) : (
                <Icon {...commonIcons.send} size={16} color={colors.onPrimary} />
              )}
            </Pressable>
          </View>
          <TText style={[styles.charCount, { color: draft.length > 950 ? colors.danger : colors.faint }]}>
            {draft.length} / 1000 characters
          </TText>
        </Card>
      )}

      {!selectedContact && contacts.length === 0 && ctx.data ? (
        <EmptyState
          icon={{ ios: 'bubble.left.and.bubble.right', android: 'forum' }}
          title="No contacts"
          message="No students or parents are available for messaging yet."
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  searchInput: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    marginBottom: 10,
  },
  filterRow: { flexDirection: 'row', gap: 8, marginBottom: 4 },
  filterChip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 11,
    paddingVertical: 11,
    paddingHorizontal: 4,
  },
  contactName: { fontSize: 13.5, fontWeight: '700', flexShrink: 1 },
  contactMeta: { fontSize: 11, fontWeight: '500', flexShrink: 1 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  rowWrap: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  unreadBadge: {
    minWidth: 19,
    height: 19,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
  },
  unreadBadgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  chatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  chatBack: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  chatScroll: { maxHeight: 380 },
  chatContent: { padding: 14, gap: 10 },
  bubbleWrap: { alignItems: 'flex-start' },
  bubbleWrapMine: { alignItems: 'flex-end' },
  bubble: {
    maxWidth: '84%',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  bubbleTextMine: { color: '#FFFFFF', fontSize: 13.5, lineHeight: 20 },
  attachmentRow: { flexDirection: 'row', alignItems: 'center', gap: 5, maxWidth: 220 },
  attachmentText: { fontSize: 12, fontWeight: '700', flexShrink: 1 },
  bubbleTime: { fontSize: 9.5, marginTop: 4, alignSelf: 'flex-end' },
  attachmentPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 14,
    marginBottom: 8,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  attachButton: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  messageInput: {
    flex: 1,
    minHeight: 40,
    maxHeight: 110,
    borderRadius: 13,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13.5,
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  charCount: { fontSize: 10, textAlign: 'right', paddingHorizontal: 14, paddingBottom: 8 },
});
