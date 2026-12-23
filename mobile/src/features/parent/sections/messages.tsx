import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { v, validateForm } from '@/lib/validation';
import { API_BASE, parentApi } from '@/lib/parent-api';
import { Avatar, Button, Card, EmptyState, Icon, SectionHeader } from '@/components/student/ui';

import type { SectionProps } from '../context';
import { useParentT } from '../i18n';
import { useStudentTheme } from '../ui';
import { commonIcons } from '../icons';
import { asArray, displayValue, type Row } from '../shared';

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

function contactInfo(contact: Row, m: ReturnType<typeof useParentT>['messages']) {
  const type = contactType(contact);
  const cls = displayValue(contact.class_name);
  if (type === 'TEACHER') return `${m.teacherPrefix} ${cls}`;
  if (type === 'STUDENT') return `${m.studentPrefix} ${cls}`;
  return `${type === 'CONTACT' ? m.contactFallback : type} - ${cls}`;
}

function matchesSearch(contact: Row, query: string) {
  const q = query.toLowerCase();
  if (!q) return true;
  return [contact.full_name, contact.class_name, contact.student_number, contact.email].some((value) =>
    String(value ?? '')
      .toLowerCase()
      .includes(q),
  );
}

export function MessagesSection({ ctx }: SectionProps) {
  const { colors } = useStudentTheme();
  const t = useParentT();
  const m = t.messages;
  const [searchQuery, setSearchQuery] = useState('');
  const [showCompose, setShowCompose] = useState(false);
  const [composeReceiver, setComposeReceiver] = useState<number | null>(null);
  const [composeContent, setComposeContent] = useState('');
  const [selectedContactId, setSelectedContactId] = useState<number | null>(null);
  const [draft, setDraft] = useState('');
  const chatScrollRef = useRef<any>(null);

  const contacts = useMemo<Row[]>(() => {
    const contactData = (ctx.data?.contacts || {}) as Row;
    const teachers = asArray<Row>(contactData.teachers).map((item) => ({
      ...item,
      type: contactType(item, 'TEACHER'),
    }));
    const students = asArray<Row>(contactData.students).map((item) => ({
      ...item,
      type: contactType(item, 'STUDENT'),
    }));
    return [...teachers, ...students];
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

  const contactMessages = (contact: Row) => {
    const contactId = Number(contact.user_id);
    return messages.filter(
      (message) => Number(message.sender_id) === contactId || Number(message.receiver_id) === contactId,
    );
  };

  const lastMessagePreview = (contact: Row) => {
    const list = contactMessages(contact);
    if (!list.length) return m.noMessagesYet;
    const lastMsg = list[list.length - 1];
    if (lastMsg.attachment && !String(lastMsg.content || '').trim()) return m.attachment;
    const content = String(lastMsg.content || '');
    return content.length > 30 ? `${content.substring(0, 30)}...` : content || m.noMessagesYet;
  };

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
        .request(`/parent/messages/${message.message_id}/read`, 'PUT')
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
      ctx.notify(m.couldNotOpenAttachment, 'error'),
    );
  };

  const sendMessage = () => {
    if (!selectedContact) {
      ctx.notify(m.selectRecipientError, 'error');
      return;
    }
    const trimmed = draft.trim();
    if (!trimmed && !ctx.messageFile) {
      ctx.notify(m.bodyOrAttachmentRequired, 'error');
      return;
    }
    if (ctx.messageFile?.size && ctx.messageFile.size > 50 * 1024 * 1024) {
      ctx.notify(m.fileTooLarge, 'error');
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
        const uploaded = await parentApi<{ url: string }>('/parent/messages/upload-attachment', ctx.token!, {
          method: 'POST',
          body,
        });
        attachment = uploaded.url;
      }
      await ctx.request('/parent/messages', 'POST', {
        receiver_id: selectedContact.user_id,
        content: trimmed || ' ',
        attachment,
      });
      setDraft('');
      ctx.setMessageFile(null);
    }, m.messageSent);
  };

  const sendCompose = () => {
    if (!composeReceiver) {
      ctx.notify(m.selectRecipient, 'error');
      return;
    }
    const trimmedCompose = composeContent.trim();
    if (!trimmedCompose) {
      ctx.notify(m.bodyRequired, 'error');
      return;
    }
    const contentCheck = validateForm(
      { content: trimmedCompose },
      { content: [v.maxLength(1000, 'Message')] },
    );
    if (!contentCheck.isValid) {
      ctx.notify(contentCheck.errors.content, 'error');
      return;
    }
    void ctx.saveAction(async () => {
      await ctx.request('/parent/messages', 'POST', {
        receiver_id: composeReceiver,
        content: trimmedCompose,
        attachment: '',
      });
      setComposeContent('');
      setComposeReceiver(null);
      setShowCompose(false);
    }, m.messageSent);
  };

  const composeRecipient = contacts.find((contact) => Number(contact.user_id) === Number(composeReceiver));

  return (
    <View>
      <SectionHeader
        title={m.title}
        subtitle={m.subtitle}
        right={
          <Pressable
            onPress={() => setShowCompose((value) => !value)}
            hitSlop={8}
            accessibilityLabel={m.newMessage}
            style={[styles.composeToggle, { backgroundColor: colors.primarySoft }]}>
            <Icon {...commonIcons.plus} size={16} color={colors.primary} />
          </Pressable>
        }
      />

      {!selectedContact ? (
        showCompose ? (
          <Card>
            <Text style={[styles.composeTitle, { color: colors.text }]}>{m.newMessage}</Text>
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder={m.searchContacts}
              placeholderTextColor={colors.faint}
              style={[styles.searchInput, { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text }]}
            />
            {filteredContacts.length === 0 ? (
              <EmptyState icon={{ ios: 'person.2', android: 'groups' }} title={m.noContactsFound} message={m.noContactsMatch} />
            ) : (
              filteredContacts.map((contact, index) => {
                const selected = Number(contact.user_id) === Number(composeReceiver);
                return (
                  <Pressable
                    key={`compose-${contact.user_id}-${index}`}
                    onPress={() => setComposeReceiver(Number(contact.user_id))}>
                    <View
                      style={[
                        styles.contactRow,
                        {
                          borderTopColor: colors.border,
                          borderTopWidth: index === 0 ? 0 : StyleSheet.hairlineWidth,
                          backgroundColor: selected ? colors.primarySoft : 'transparent',
                        },
                      ]}>
                      <Avatar name={contact.full_name} size={40} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text numberOfLines={1} style={[styles.contactName, { color: colors.text }]}>
                          {displayValue(contact.full_name)}
                        </Text>
                        <Text numberOfLines={1} style={[styles.contactMeta, { color: colors.muted }]}>
                          {contactInfo(contact, m)}
                        </Text>
                      </View>
                      {selected ? <Icon {...commonIcons.check} size={16} color={colors.primary} /> : null}
                    </View>
                  </Pressable>
                );
              })
            )}
            <TextInput
              value={composeContent}
              onChangeText={setComposeContent}
              placeholder={composeRecipient ? m.messageTo.replace('{name}', displayValue(composeRecipient.full_name)) : m.selectRecipientFirst}
              placeholderTextColor={colors.faint}
              multiline
              style={[styles.composeInput, { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text }]}
            />
            <Button
              label={m.sendMessage}
              onPress={sendCompose}
              disabled={ctx.saving || !composeReceiver || !composeContent.trim()}
              loading={ctx.saving}
            />
          </Card>
        ) : (
          <Card>
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder={m.searchContacts}
              placeholderTextColor={colors.faint}
              style={[styles.searchInput, { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text }]}
            />
            {filteredContacts.length === 0 ? (
              <EmptyState
                icon={{ ios: 'person.2', android: 'groups' }}
                title={m.noContactsAvailable}
                message={m.noContactsAvailableMsg}
              />
            ) : (
              filteredContacts.map((contact, index) => {
                const unread = hasUnread(contact);
                const selected = Number(contact.user_id) === Number(selectedContactId);
                return (
                  <Pressable
                    key={`contact-${contact.user_id}-${index}`}
                    onPress={() => {
                      setSelectedContactId(Number(contact.user_id));
                      setShowCompose(false);
                    }}>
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
                          <Text numberOfLines={1} style={[styles.contactName, { color: colors.text }]}>
                            {displayValue(contact.full_name)}
                          </Text>
                          {unread ? (
                            <View style={[styles.unreadDot, { backgroundColor: colors.primary }]} />
                          ) : null}
                        </View>
                        <Text numberOfLines={1} style={[styles.contactMeta, { color: colors.muted }]}>
                          {contactInfo(contact, m)}
                        </Text>
                        <Text numberOfLines={1} style={[styles.lastMessage, { color: colors.faint }]}>
                          {lastMessagePreview(contact)}
                        </Text>
                      </View>
                    </View>
                  </Pressable>
                );
              })
            )}
          </Card>
        )
      ) : (
        <Card padded={false}>
          <View style={[styles.chatHeader, { borderBottomColor: colors.border }]}>
            <Pressable onPress={() => setSelectedContactId(null)} hitSlop={8} style={styles.chatBack}>
              <Icon {...commonIcons.back} size={17} color={colors.primary} />
              <Text style={{ color: colors.primary, fontSize: 12.5, fontWeight: '700' }}>{m.contacts}</Text>
            </Pressable>
            <Avatar name={selectedContact.full_name} size={38} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={[styles.contactName, { color: colors.text }]}>
                {displayValue(selectedContact.full_name)}
              </Text>
              <Text numberOfLines={2} style={[styles.contactMeta, { color: colors.muted }]}>
                {contactInfo(selectedContact, m)}
              </Text>
            </View>
          </View>

          <ScrollView ref={chatScrollRef} style={styles.chatScroll} contentContainerStyle={styles.chatContent}>
            {thread.length === 0 ? (
              <EmptyState
                icon={{ ios: 'bubble.left', android: 'chat_bubble_outline' }}
                title={m.noMessagesYet}
                message={m.startConversation}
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
                        <Text style={mine ? styles.bubbleTextMine : { color: colors.text, fontSize: 13.5, lineHeight: 20 }}>
                          {displayValue(message.content)}
                        </Text>
                      ) : null}
                      {message.attachment ? (
                        <Pressable onPress={() => openAttachment(String(message.attachment))} style={[styles.attachmentRow, { marginTop: hasText ? 6 : 0 }]}>
                          <Icon {...commonIcons.file} size={14} color={mine ? colors.onPrimary : colors.primary} />
                          <Text
                            numberOfLines={1}
                            style={[styles.attachmentText, { color: mine ? colors.onPrimary : colors.primary }]}>
                            {attachmentName(String(message.attachment))}
                          </Text>
                        </Pressable>
                      ) : null}
                      <Text style={[styles.bubbleTime, { color: mine ? 'rgba(255,255,255,0.75)' : colors.faint }]}>
                        {new Date(message.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        {mine ? (message.is_read ? '  ✓✓' : '  ✓') : ''}
                      </Text>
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
                <Text numberOfLines={1} style={{ color: colors.text, fontSize: 12.5, fontWeight: '700' }}>
                  {ctx.messageFile.name}
                </Text>
                <Text style={{ color: colors.faint, fontSize: 10.5 }}>{formatFileSize(ctx.messageFile.size || 0)}</Text>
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
              accessibilityLabel={m.attachFile}>
              <Icon {...commonIcons.attach} size={17} color={colors.muted} />
            </Pressable>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder={m.typeMessageTo.replace('{name}', displayValue(selectedContact.full_name))}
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
    marginBottom: 6,
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 11,
    paddingVertical: 11,
    paddingHorizontal: 4,
  },
  contactName: { fontSize: 13.5, fontWeight: '700', flexShrink: 1 },
  contactMeta: { fontSize: 11, fontWeight: '500', flexShrink: 1, marginTop: 2 },
  lastMessage: { fontSize: 11, fontWeight: '500', flexShrink: 1, marginTop: 3 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  unreadDot: { width: 8, height: 8, borderRadius: 4 },
  composeTitle: { fontSize: 15, fontWeight: '800', marginBottom: 8 },
  composeInput: {
    minHeight: 90,
    borderRadius: 13,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    marginTop: 10,
    marginBottom: 12,
    textAlignVertical: 'top',
  },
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
});
