import { Pressable, Text, View } from 'react-native';

import type { SectionProps } from '@/features/teacher/context';
import { displayValue } from '@/features/teacher/shared';
import { teacherApi } from '@/lib/teacher-api';

import { teacherStyles as styles } from '../styles';
import { Empty, Field, Panel, PickerChips, PrimaryButton } from '../ui';

export function MessagesSection({ ctx }: SectionProps) {
  const selectedContact = ctx.contacts.find((contact) => contact.user_id === ctx.selectedContactId);
  const activeMessages = selectedContact
    ? ctx.records.filter(
        (message) =>
          message.sender_id === selectedContact.user_id ||
          message.receiver_id === selectedContact.user_id,
      )
    : ctx.records;

  return (
    <>
      <Panel>
        <Text style={styles.panelTitle}>Choose a contact</Text>
        {ctx.contacts.length ? (
          <PickerChips
            options={ctx.contacts.map((contact) => ({
              id: Number(contact.user_id),
              label: String(contact.full_name || contact.name || 'Contact'),
            }))}
            selected={ctx.selectedContactId || ''}
            onSelect={(id) => ctx.setSelectedContactId(Number(id))}
          />
        ) : <Empty text="No students or parents are available to message." />}
      </Panel>
      <Panel>
        <Text style={styles.panelTitle}>
          {selectedContact ? `Conversation with ${selectedContact.full_name || selectedContact.name}` : 'Messages'}
        </Text>
        {activeMessages.map((message, index) => (
          <View key={String(message.message_id || index)} style={styles.messageCard}>
            <Text style={styles.muted}>
              {displayValue(message.sender?.full_name || message.sender_name || 'Message')} · {message.timestamp ? new Date(message.timestamp).toLocaleString() : ''}
            </Text>
            <Text style={styles.bodyText}>{displayValue(message.content)}</Text>
            {message.attachment ? <Text style={styles.tealText}>Attachment: {displayValue(message.attachment)}</Text> : null}
            {selectedContact && !message.is_read && message.sender_id === selectedContact.user_id ? (
              <Pressable
                onPress={() =>
                  void ctx.saveAction(
                    () => ctx.request(`/teacher/messages/${message.message_id}/read`, 'PUT').then(() => undefined),
                    'Message marked as read.',
                  )
                }>
                <Text style={styles.tealText}>Mark as read</Text>
              </Pressable>
            ) : null}
          </View>
        ))}
        {selectedContact ? (
          <>
            <Field label="Message" value={ctx.form.message_content || ''} onChangeText={(value) => ctx.setField('message_content', value)} multiline />
            <Pressable onPress={() => void ctx.selectDocument(true)} style={styles.filePicker}>
              <Text style={styles.tealText}>{ctx.messageFile?.name || 'Attach a file (optional)'}</Text>
            </Pressable>
            <PrimaryButton
              label={ctx.saving ? 'Sending…' : 'Send message'}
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
            />
          </>
        ) : null}
      </Panel>
    </>
  );
}
