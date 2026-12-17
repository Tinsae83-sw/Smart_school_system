import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';

import { API_BASE } from '@/lib/student-api';
import { Avatar, Button, Card, Field, SectionHeader, TText } from '@/components/student/ui';
import { useStudentTheme } from '@/components/student/theme';

import type { SectionProps } from '../context';
import { commonIcons } from '../icons';
import { displayValue, type Row } from '../shared';

function resolvePictureUrl(url: string) {
  if (!url) return '';
  return url.startsWith('http') ? url : `${API_BASE}${url}`;
}

export function ProfileSection({ ctx }: SectionProps) {
  const { colors } = useStudentTheme();
  const profile = (ctx.data || ctx.profile || {}) as Row;

  const [pictureUrl, setPictureUrl] = useState<string | null>(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const formValue = (key: string) => ctx.form[key] || '';
  const effectivePictureUrl = pictureUrl ?? String(profile.profile_picture_url || '');

  const fullName = String(profile.full_name || profile.name || 'Student');
  const studentNumber = String(profile.student_number || '');
  const email = String(profile.email || '');
  const className = String(profile.class || profile.class_name || '');

  const saveProfile = () => {
    void ctx.saveAction(async () => {
      await ctx.request('/student/profile', 'PUT', {
        phone_number: formValue('profile_phone'),
      });
    }, 'Profile updated successfully!');
  };

  const savePicture = () => {
    void ctx.saveAction(async () => {
      await ctx.request('/student/profile/picture', 'PUT', {
        profile_picture_url: effectivePictureUrl,
      });
    }, 'Profile picture updated!');
  };

  const changePassword = () => {
    if (!currentPassword || !newPassword || !confirmPassword) {
      ctx.notify('All password fields are required.', 'error');
      return;
    }
    if (newPassword !== confirmPassword) {
      ctx.notify('New passwords do not match.', 'error');
      return;
    }
    if (newPassword.length < 6) {
      ctx.notify('Password must be at least 6 characters.', 'error');
      return;
    }
    void ctx.saveAction(async () => {
      await ctx.request('/student/change-password', 'POST', {
        currentPassword,
        newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    }, 'Password changed successfully!');
  };

  return (
    <View>
      <SectionHeader title="Profile" subtitle="Manage your profile details and password." />

      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 16 }}>
          {effectivePictureUrl ? (
            <Image
              source={{ uri: resolvePictureUrl(effectivePictureUrl) }}
              style={styles.avatarImage}
              contentFit="cover"
              transition={200}
            />
          ) : (
            <Avatar name={fullName} size={64} />
          )}
          <View style={{ flex: 1, minWidth: 0 }}>
            <TText numberOfLines={1} style={{ color: colors.text, fontSize: 16, fontWeight: '800' }}>
              {fullName}
            </TText>
            {studentNumber ? (
              <TText numberOfLines={1} style={{ color: colors.muted, fontSize: 12.5, marginTop: 2 }}>
                {studentNumber}
              </TText>
            ) : null}
            {className ? (
              <TText style={{ color: colors.primary, fontSize: 11, fontWeight: '700', marginTop: 3 }}>
                Class: {className}
              </TText>
            ) : null}
          </View>
        </View>

        <View style={{ marginBottom: 14 }}>
          <TText style={{ color: colors.text, fontSize: 12.5, fontWeight: '700', marginBottom: 7 }}>Student ID</TText>
          <View
            style={{
              borderRadius: 14,
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.surfaceAlt,
              paddingHorizontal: 14,
              paddingVertical: 13,
            }}>
            <TText style={{ color: colors.muted, fontSize: 14 }}>{displayValue(profile.student_id)}</TText>
          </View>
          <TText style={{ color: colors.faint, fontSize: 11, marginTop: 4 }}>Student ID cannot be changed.</TText>
        </View>

        <View style={{ marginBottom: 14 }}>
          <TText style={{ color: colors.text, fontSize: 12.5, fontWeight: '700', marginBottom: 7 }}>Full Name</TText>
          <View
            style={{
              borderRadius: 14,
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.surfaceAlt,
              paddingHorizontal: 14,
              paddingVertical: 13,
            }}>
            <TText style={{ color: colors.muted, fontSize: 14 }}>{fullName}</TText>
          </View>
          <TText style={{ color: colors.faint, fontSize: 11, marginTop: 4 }}>
            Full name cannot be changed from the student portal.
          </TText>
        </View>

        <View style={{ marginBottom: 14 }}>
          <TText style={{ color: colors.text, fontSize: 12.5, fontWeight: '700', marginBottom: 7 }}>Email</TText>
          <View
            style={{
              borderRadius: 14,
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.surfaceAlt,
              paddingHorizontal: 14,
              paddingVertical: 13,
            }}>
            <TText style={{ color: colors.muted, fontSize: 14 }}>{email || '—'}</TText>
          </View>
          <TText style={{ color: colors.faint, fontSize: 11, marginTop: 4 }}>Email cannot be changed.</TText>
        </View>

        <Field
          label="Phone"
          value={formValue('profile_phone')}
          onChangeText={(value) => ctx.setField('profile_phone', value)}
          keyboardType="phone-pad"
          placeholder="Phone number"
        />
        <Button label="Save changes" onPress={saveProfile} disabled={ctx.saving} loading={ctx.saving} />
      </Card>

      <SectionHeader title="Profile Picture" />
      <Card>
        <Field
          label="Image URL"
          value={effectivePictureUrl}
          onChangeText={(value) => setPictureUrl(value)}
          placeholder="https://example.com/photo.jpg"
        />
        {effectivePictureUrl ? (
          <View
            style={{
              borderRadius: 14,
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.surfaceAlt,
              padding: 14,
              alignItems: 'center',
              marginBottom: 14,
            }}>
            <Image
              source={{ uri: resolvePictureUrl(effectivePictureUrl) }}
              style={styles.previewImage}
              contentFit="cover"
              transition={200}
            />
          </View>
        ) : null}
        <Button
          label="Update picture"
          variant="secondary"
          onPress={savePicture}
          disabled={ctx.saving}
          loading={ctx.saving}
        />
      </Card>

      <SectionHeader title="Change Password" />
      <Card>
        <Field
          label="Current password"
          value={currentPassword}
          onChangeText={setCurrentPassword}
          secureTextEntry
          placeholder="Current password"
        />
        <Field
          label="New password"
          value={newPassword}
          onChangeText={setNewPassword}
          secureTextEntry
          placeholder="New password"
        />
        <Field
          label="Confirm new password"
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          secureTextEntry
          placeholder="Confirm new password"
        />
        <Button
          label="Change password"
          onPress={changePassword}
          disabled={ctx.saving || !currentPassword || !newPassword || !confirmPassword}
          loading={ctx.saving}
        />
      </Card>

      <View style={{ marginTop: 18, marginBottom: 6 }}>
        <Button
          label="Sign Out"
          variant="danger"
          icon={commonIcons.logout}
          onPress={() => void ctx.signOutStudent()}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  avatarImage: {
    width: 64,
    height: 64,
    borderRadius: 16,
    backgroundColor: 'rgba(0,0,0,0.05)',
  },
  previewImage: {
    width: 96,
    height: 96,
    borderRadius: 14,
    backgroundColor: 'rgba(0,0,0,0.05)',
  },
});
