import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import type { SectionProps } from '@/features/teacher/context';
import { displayValue } from '@/features/teacher/shared';
import { teacherApi } from '@/lib/teacher-api';

import { teacherStyles as styles } from '../styles';
import { Empty, Field, Panel, PickerChips, PrimaryButton } from '../ui';

const msg = StyleSheet.create({
  contactRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#F0F2F6' },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#E6F0F0', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#0F5257', fontWeight: '800', fontSize: 16 },
  chatScroll: { gap: 8, paddingVertical: 6 },
  bubbleWrap: { flexDirection: 'row' },
  bubbleWrapMine: { justifyContent: 'flex-end' },
  bubble: { maxWidth: '82%', borderRadius: 17, paddingHorizontal: 12, paddingVertical: 8 },
  bubbleMine: { backgroundColor: '#0F5257', borderBottomRightRadius: 6 },
  bubbleTheirs: { backgroundColor: '#F7F8FA', borderWidth: 1, borderColor: '#E3E7EE', borderBottomLeftRadius: 6 },
  bubbleText: { color: '#46536E', fontSize: 13.5, lineHeight: 20 },
  bubbleTextMine: { color: '#FFFFFF', fontSize: 13.5, lineHeight: 20 },
  bubbleMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 5, marginTop: 3 },
  bubbleTime: { fontSize: 10, fontWeight: '600' },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 9, marginTop: 12 },
  attachBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#E6F0F0', alignItems: 'center', justifyContent: 'center' },
  attachBtnText: { color: '#0F5257', fontSize: 15, fontWeight: '800' },
  input: { flex: 1, minHeight: 44, maxHeight: 110, borderRadius: 22, borderWidth: 1, borderColor: '#CDD4E0', backgroundColor: '#FFFFFF', paddingHorizontal: 15, paddingVertical: 10, color: '#16233E', fontSize: 14 },
  sendBtn: { width: 46, height: 46, borderRadius: 23, backgroundColor: '#0F5257', alignItems: 'center', justifyContent: 'center' },
  sendBtnText: { color: '#FFFFFF', fontSize: 18, fontWeight: '800' },
});

export function MessagesSection({ ctx }: SectionProps) {
  const selectedContact = ctx.contacts.find((contact) => contact.user_id === ctx.selectedContactId);
  const activeMessages = selectedContact
    ? ctx.records.filter(
        (message) =>
          message.sender_id === selectedContact.user_id ||
          message.receiver_id === selectedContact.user_id,
      )
    : ctx.records;
  const myId = ctx.profile?.user_id;

  return (
    <>
      <Panel>
        <Text style={styles.panelTitle}>Messages</Text>
        <Text style={styles.muted}>Teachers, parents and students</Text>
        {ctx.contacts.length ? (
          ctx.contacts.map((contact) => {
            const contactMessages = ctx.records.filter(
              (message) => message.sender_id === contact.user_id || message.receiver_id === contact.user_id,
            );
            const lastMessage = contactMessages[contactMessages.length - 1];
            const unread = contactMessages.filter((message) => message.sender_id === contact.user_id && !message.is_read).length;
            const contactName = String(contact.full_name || contact.name || 'Contact');
            const isMine = lastMessage ? Number(lastMessage.sender_id) !== Number(contact.user_id) : false;
            return (
              <Pressable key={contact.user_id} onPress={() => ctx.setSelectedContactId(Number(contact.user_id))}>
                <View style={[msg.contactRow, ctx.selectedContactId === contact.user_id && { backgroundColor: '#F2F7F7', borderRadius: 12, paddingHorizontal: 8 }]}>
                  <View style={msg.avatar}>
                    <Text style={msg.avatarText}>{contactName.charAt(0).toUpperCase()}</Text>
                  </View>
                  <View style={styles.flex}>
                    <View style={styles.rowBetween}>
                      <Text style={[styles.rowTitle, { flex: 1 }]} numberOfLines={1}>{contactName}</Text>
                      {unread > 0 ? (
                        <View style={{ backgroundColor: '#0F5257', borderRadius: 999, minWidth: 20, height: 20, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 }}>
                          <Text style={{ color: '#FFFFFF', fontSize: 10.5, fontWeight: '800' }}>{unread > 99 ? '99+' : unread}</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={styles.muted} numberOfLines={1}>
                      {isMine ? 'You: ' : ''}
                      {lastMessage?.attachment && !String(lastMessage.content || '').trim() ? 'Attachment' : displayValue(lastMessage?.content || (lastMessage ? 'Attachment' : 'No messages yet'))}
                    </Text>
                  </View>
                </View>
              </Pressable>
            );
          })
        ) : <Empty text="No students or parents are available to message." />}
      </Panel>
      {selectedContact ? (
        <Panel>
          <Text style={styles.panelTitle}>Conversation with {selectedContact.full_name || selectedContact.name}</Text>
          <View style={msg.chatScroll}>
            {activeMessages.map((message, index) => {
              const mine = myId != null ? Number(message.sender_id) === Number(myId) : false;
              const unreadIncoming = selectedContact && !message.is_read && message.sender_id === selectedContact.user_id;
              return (
                <View key={String(message.message_id || index)} style={[msg.bubbleWrap, mine && msg.bubbleWrapMine]}>
                  <View style={[msg.bubble, mine ? msg.bubbleMine : msg.bubbleTheirs]}>
                    {message.attachment ? (
                      <Text style={mine ? msg.bubbleTextMine : [styles.tealText, { fontSize: 12.5 }]}>Attachment: {displayValue(message.attachment)}</Text>
                    ) : null}
                    {message.content && message.content !== ' ' ? (
                      <Text style={mine ? msg.bubbleTextMine : msg.bubbleText}>{displayValue(message.content)}</Text>
                    ) : null}
                    <View style={msg.bubbleMeta}>
                      <Text style={[msg.bubbleTime, { color: mine ? 'rgba(255,255,255,0.75)' : '#9AA4B8' }]}>
                        {message.timestamp ? new Date(message.timestamp).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : ''}
                      </Text>
                      {mine ? <Text style={[msg.bubbleTime, { color: message.is_read ? '#9BE29B' : 'rgba(255,255,255,0.75)' }]}>{message.is_read ? '✓✓' : '✓'}</Text> : null}
                    </View>
                    {unreadIncoming ? (
                      <Pressable
                        onPress={() =>
                          void ctx.saveAction(
                            () => ctx.request(`/teacher/messages/${message.message_id}/read`, 'PUT').then(() => undefined),
                            'Message marked as read.',
                          )
                        }>
                        <Text style={[styles.tealText, { fontSize: 11, marginTop: 2 }]}>Mark as read</Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              );
            })}
            {!activeMessages.length ? <Empty text="No messages yet. Start the conversation." /> : null}
          </View>
          <View style={msg.composer}>
            <Pressable onPress={() => void ctx.selectDocument(true)} style={msg.attachBtn} accessibilityLabel="Attach file">
              <Text style={msg.attachBtnText}>📎</Text>
            </Pressable>
            <TextInput
              value={ctx.form.message_content || ''}
              onChangeText={(value) => ctx.setField('message_content', value)}
              placeholder="Type a message…"
              placeholderTextColor="#9AA4B8"
              multiline
              style={msg.input}
            />
            <Pressable
              accessibilityRole="button"
              disabled={ctx.saving || (!ctx.form.message_content?.trim() && !ctx.messageFile)}
              onPress={() =>
                void ctx.saveAction(async () => {
                  let attachment: string | undefined;
                  if (ctx.messageFile) {
                    const uploaded = await teacherApi<{ url: string }>(
                      '/teacher/messages/upload-attachment',
                      ctx.token!,
                      { method: 'POST', body: ctx.uploadAsset(ctx.messageFile, 'attachment') },
                    );
                    attachment = uploaded.url;
                  }
                  await ctx.request('/teacher/messages', 'POST', {
                    receiver_id: selectedContact.user_id,
                    content: ctx.form.message_content?.trim() || ' ',
                    attachment,
                  });
                  ctx.setForm((current) => ({ ...current, message_content: '' }));
                  ctx.setMessageFile(null);
                }, 'Message sent.')
              }
              style={[msg.sendBtn, (ctx.saving || (!ctx.form.message_content?.trim() && !ctx.messageFile)) && { opacity: 0.45 }]}>
              <Text style={msg.sendBtnText}>➤</Text>
            </Pressable>
          </View>
          {ctx.messageFile ? (
            <Text style={[styles.muted, { marginTop: 8 }]}>Attachment: {ctx.messageFile.name}</Text>
          ) : null}
        </Panel>
      ) : null}
    </>
  );
}
