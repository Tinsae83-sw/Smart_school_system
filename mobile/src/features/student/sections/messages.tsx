import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { v, validateForm } from '@/lib/validation';
import { API_BASE, studentApi } from '@/lib/student-api';
import { Avatar, Card, EmptyState, Icon, SectionHeader, TText, TTextInput } from '@/components/student/ui';
import { useStudentTheme } from '@/components/student/theme';

import type { SectionProps } from '../context';
import { commonIcons } from '../icons';
import { asArray, displayValue, formatDisplayDateTime, type Row } from '../shared';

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

function contactInfo(contact: Row) {
  const type = contactType(contact);
  if (type === 'TEACHER') {
    const subject = contact.subject_name ? `${contact.subject_name} • ` : '';
    return `${subject}${contact.class_name || 'Teacher'}`;
  }
  return `${type} - ${displayValue(contact.relationship || contact.class_name)}`;
}

function matchesSearch(contact: Row, query: string) {
  const q = query.toLowerCase();
  if (!q) return true;
  return [
    contact.full_name,
    contact.class_name,
    contact.subject_name,
    contact.student_number,
    contact.relationship,
    contact.email,
  ].some((value) => String(value ?? '').toLowerCase().includes(q));
}

function lastMessagePreview(contact: Row, messages: Row[]) {
  const contactId = Number(contact.user_id);
  const list = messages.filter(
    (message) => Number(message.sender_id) === contactId || Number(message.receiver_id) === contactId,
  );
  if (!list.length) return 'No messages yet';
  const lastMsg = list[list.length - 1];
  if (lastMsg.attachment && !String(lastMsg.content || '').trim()) return '📎 Attachment';
  const content = String(lastMsg.content || '');
  return content.length > 30 ? `${content.substring(0, 30)}...` : content || 'No messages yet';
}

export function MessagesSection({ ctx }: SectionProps) {
  const { colors } = useStudentTheme();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedContactId, setSelectedContactId] = useState<number | null>(null);
  const [draft, setDraft] = useState('');
  const chatScrollRef = useRef<any>(null);

  const contacts = useMemo<Row[]>(() => {
    const contactData = (ctx.data?.contacts || {}) as Row;
    const teachers = asArray<Row>(contactData.teachers).map((item) => ({
      ...item,
      type: contactType(item, 'TEACHER'),
    }));
    const parents = asArray<Row>(contactData.parents).map((item) => ({
      ...item,
      type: contactType(item, 'PARENT'),
    }));
    return [...teachers, ...parents];
  }, [ctx.data]);

  const selectedContact = useMemo(
    () => contacts.find((contact) => Number(contact.user_id) === Number(selectedContactId)) || null,
    [contacts, selectedContactId],
  );

  const messages = useMemo(
    () =>
      asArray<Row>(ctx.records)
        .slice()
        .sort((a, b) => String(a.timestamp || '').localeCompare(String(b.timestamp || ''))),
    [ctx.records],
  );

  const filteredContacts = useMemo(
    () => contacts.filter((contact) => matchesSearch(contact, searchQuery)),
    [contacts, searchQuery],
  );

  const thread = useMemo(() => {
    if (!selectedContact) return [];
    const contactId = Number(selectedContact.user_id);
    return messages.filter(
      (message) =>
        Number(message.sender_id) === contactId || Number(message.receiver_id) === contactId,
    );
  }, [messages, selectedContact]);

  const hasUnread = (contact: Row) =>
    messages.some(
      (message) => Number(message.sender_id) === Number(contact.user_id) && !message.is_read,
    );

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
        .request(`/student/messages/${message.message_id}/read`, 'PUT')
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
    if (ctx.messageFile?.size && ctx.messageFile.size > 50 * 1024 * 1024) {
      ctx.notify('File size must be under 50MB', 'error');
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
    void ctx.saveAction(async () => {
      let attachment: string | undefined;
      if (ctx.messageFile) {
        const body = new FormData();
        body.append('attachment', {
          uri: ctx.messageFile.uri,
          name: ctx.messageFile.name,
          type: ctx.messageFile.mimeType || 'application/octet-stream',
        } as never);
        const uploaded = await studentApi<{ url: string }>('/student/messages/upload-attachment', ctx.token!, {
          method: 'POST',
          body,
        });
        attachment = uploaded.url;
      }
      await ctx.request('/student/messages', 'POST', {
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
        title="Messages"
        subtitle="Chat with your teachers and contacts"
        right={
          <Pressable
            onPress={() => setSelectedContactId(null)}
            hitSlop={8}
            accessibilityLabel="Contact list"
            style={[styles.composeToggle, { backgroundColor: colors.primarySoft, opacity: selectedContact ? 1 : 0.4 }]}>
            <Icon {...commonIcons.users} size={16} color={colors.primary} />
          </Pressable>
        }
      />

      {!selectedContact ? (
        <Card>
          <TTextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search contacts..."
            placeholderTextColor={colors.faint}
            style={[styles.searchInput, { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text }]}
          />
          {filteredContacts.length === 0 ? (
            <EmptyState
              icon={{ ios: 'person.2', android: 'groups' }}
              title="No contacts available"
              message={contacts.length === 0 ? 'No teachers or parents found. Try refreshing the page.' : 'No contacts match your search.'}
            />
          ) : (
            filteredContacts.map((contact, index) => {
              const unread = hasUnread(contact);
              const selected = Number(contact.user_id) === Number(selectedContactId);
              return (
                <Pressable
                  key={`contact-${contact.user_id}-${index}`}
                  onPress={() => setSelectedContactId(Number(contact.user_id))}>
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
                        {unread ? (
                          <View style={[styles.unreadDot, { backgroundColor: colors.primary }]} />
                        ) : null}
                      </View>
                      <TText numberOfLines={1} style={[styles.contactMeta, { color: colors.muted }]}>
                        {contactInfo(contact)}
                      </TText>
                      <TText numberOfLines={1} style={[styles.lastMessage, { color: colors.faint }]}>
                        {lastMessagePreview(contact, messages)}
                      </TText>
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
            <Pressable onPress={() => setSelectedContactId(null)} hitSlop={8} style={styles.chatBack}>
              <Icon {...commonIcons.back} size={17} color={colors.primary} />
              <TText style={{ color: colors.primary, fontSize: 12.5, fontWeight: '700' }}>Contacts</TText>
            </Pressable>
            <Avatar name={selectedContact.full_name} size={38} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <TText numberOfLines={1} style={[styles.contactName, { color: colors.text }]}>
                {displayValue(selectedContact.full_name)}
              </TText>
              <TText numberOfLines={2} style={[styles.contactMeta, { color: colors.muted }]}>
                {contactInfo(selectedContact)}
              </TText>
            </View>
          </View>

          <ScrollView ref={chatScrollRef} style={styles.chatScroll} contentContainerStyle={styles.chatContent}>
            {thread.length === 0 ? (
              <EmptyState
                icon={{ ios: 'bubble.left', android: 'chat_bubble_outline' }}
                title="No messages yet"
                message="Start the conversation!"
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
              onPress={() => void ctx.selectDocument()}
              style={[styles.attachButton, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
              accessibilityLabel="Attach file">
              <Icon {...commonIcons.attach} size={17} color={colors.muted} />
            </Pressable>
            <TTextInput
              value={draft}
              onChangeText={setDraft}
              placeholder={`Type a message to ${displayValue(selectedContact.full_name)}...`}
              placeholderTextColor={colors.faint}
              multiline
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
        </Card>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  composeToggle: {
    width: 34,
    height: 34,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchInput: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    marginBottom: 10,
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 11,
    paddingVertical: 11,
    paddingHorizontal: 4,
    borderRadius: 12,
  },
  contactName: { fontSize: 13.5, fontWeight: '700', flexShrink: 1 },
  contactMeta: { fontSize: 11, fontWeight: '500', flexShrink: 1, marginTop: 2 },
  lastMessage: { fontSize: 11, fontWeight: '500', flexShrink: 1, marginTop: 3 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  unreadDot: { width: 9, height: 9, borderRadius: 5, flexShrink: 0 },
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
  bubbleTime: { fontSize: 9.5, fontWeight: '600', marginTop: 4, alignSelf: 'flex-end' },
  attachmentPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 14,
    marginBottom: 8,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  attachButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  messageInput: {
    flex: 1,
    minHeight: 40,
    maxHeight: 110,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13.5,
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
