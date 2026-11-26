import * as DocumentPicker from 'expo-document-picker';
import { Pressable, Text, View } from 'react-native';

import type { SectionProps } from '@/features/teacher/context';
import { displayValue } from '@/features/teacher/shared';
import { teacherApi } from '@/lib/teacher-api';

import { teacherStyles as styles } from '../styles';
import { Field, Panel, PrimaryButton } from '../ui';

export function ProfileSection({ ctx }: SectionProps) {
  return (
    <>
      <Panel>
        <View style={styles.profileHero}>
          <View style={styles.profileAvatar}>
            <Text style={styles.profileAvatarText}>{String(ctx.profile?.full_name || 'T').charAt(0).toUpperCase()}</Text>
          </View>
          <Text style={styles.profileName}>{displayValue(ctx.profile?.full_name || 'Teacher')}</Text>
          <Text style={styles.muted}>{displayValue(ctx.profile?.department || 'Teacher')}</Text>
        </View>
        <Pressable
          onPress={async () => {
            try {
              const result = await DocumentPicker.getDocumentAsync({ type: 'image/*', copyToCacheDirectory: true });
              if (!result.canceled) ctx.setProfileImageAsset(result.assets[0]);
            } catch (error) {
              await ctx.handleError(error);
            }
          }}
          style={styles.filePicker}>
          <Text style={styles.tealText}>{ctx.profileImageAsset?.name || 'Choose a profile photo'}</Text>
        </Pressable>
        {ctx.profileImageAsset ? (
          <PrimaryButton
            label={ctx.saving ? 'Uploading…' : 'Upload profile photo'}
            secondary
            disabled={ctx.saving}
            onPress={() =>
              void ctx.saveAction(async () => {
                await teacherApi('/teacher/upload-profile-picture', ctx.token!, {
                  method: 'POST',
                  body: ctx.uploadAsset(ctx.profileImageAsset!, 'file'),
                });
                ctx.setProfileImageAsset(null);
              }, 'Profile photo updated.')
            }
          />
        ) : null}
        <Field label="Full name" value={ctx.form.profile_name || ''} onChangeText={(value) => ctx.setField('profile_name', value)} />
        <Field label="Email" value={ctx.form.profile_email || ''} onChangeText={(value) => ctx.setField('profile_email', value)} keyboardType="email-address" />
        <Field label="Phone number" value={ctx.form.profile_phone || ''} onChangeText={(value) => ctx.setField('profile_phone', value)} keyboardType="phone-pad" />
        <Field label="Qualification" value={ctx.form.profile_qualification || ''} onChangeText={(value) => ctx.setField('profile_qualification', value)} />
        <PrimaryButton
          label={ctx.saving ? 'Saving…' : 'Save profile'}
          disabled={ctx.saving}
          onPress={() =>
            void ctx.saveAction(async () => {
              await ctx.request('/teacher/profile', 'PUT', {
                full_name: ctx.form.profile_name,
                email: ctx.form.profile_email,
                phone_number: ctx.form.profile_phone,
                qualification: ctx.form.profile_qualification,
              });
            }, 'Profile updated.')
          }
        />
      </Panel>
      <Panel>
        <Text style={styles.panelTitle}>Change password</Text>
        <Field label="Current password" value={ctx.form.password_current || ''} onChangeText={(value) => ctx.setField('password_current', value)} secureTextEntry />
        <Field label="New password" value={ctx.form.password_new || ''} onChangeText={(value) => ctx.setField('password_new', value)} secureTextEntry />
        <Field label="Confirm new password" value={ctx.form.password_confirm || ''} onChangeText={(value) => ctx.setField('password_confirm', value)} secureTextEntry />
        <PrimaryButton
          label={ctx.saving ? 'Updating…' : 'Change password'}
          disabled={ctx.saving}
          secondary
          onPress={() =>
            void ctx.saveAction(async () => {
              if (!ctx.form.password_current || (ctx.form.password_new || '').length < 6) {
                throw new Error('Enter your current password and a new password of at least 6 characters.');
              }
              if (ctx.form.password_new !== ctx.form.password_confirm) throw new Error('New passwords do not match.');
              await ctx.request('/teacher/change-password', 'POST', {
                current_password: ctx.form.password_current,
                new_password: ctx.form.password_new,
              });
              ctx.setForm((current) => ({ ...current, password_current: '', password_new: '', password_confirm: '' }));
            }, 'Password updated.')
          }
        />
      </Panel>
    </>
  );
}
