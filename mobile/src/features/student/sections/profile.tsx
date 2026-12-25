import { useState, type Dispatch, type SetStateAction } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';

import { resolveFileUrl } from '@/lib/file-url';
import { API_BASE } from '@/lib/student-api';
import { v, validateForm, type ValidationRules } from '@/lib/validation';
import { Avatar, Button, Card, Field, SectionHeader, TText } from '@/components/student/ui';
import { useStudentTheme } from '@/components/student/theme';

import type { SectionProps } from '../context';
import { commonIcons } from '../icons';
import { displayValue, type Row } from '../shared';

export function ProfileSection({ ctx }: SectionProps) {
  const { colors } = useStudentTheme();
  const profile = (ctx.data || ctx.profile || {}) as Row;

  const [pictureUrl, setPictureUrl] = useState<string | null>(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [profileErrors, setProfileErrors] = useState<Record<string, string>>({});
  const [pictureError, setPictureError] = useState('');
  const [passwordErrors, setPasswordErrors] = useState<Record<string, string>>({});

  const formValue = (key: string) => ctx.form[key] || '';
  const effectivePictureUrl = pictureUrl ?? String(profile.profile_picture_url || '');
  // The form also accepts an image written into the address itself ("data:image/...").
  const pictureSource = /^data:/i.test(effectivePictureUrl)
    ? effectivePictureUrl
    : resolveFileUrl(effectivePictureUrl, API_BASE, ctx.token);

  const clearError = (setter: Dispatch<SetStateAction<Record<string, string>>>, key: string) => {
    setter((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  const fullName = String(profile.full_name || profile.name || 'Student');
  const studentNumber = String(profile.student_number || '');
  const email = String(profile.email || '');
  const className = String(profile.class || profile.class_name || '');

  const saveProfile = () => {
    const rules: ValidationRules = {
      phone: [v.phone('Phone number')],
    };
    const { isValid, errors } = validateForm({ phone: formValue('profile_phone') }, rules);
    setProfileErrors(errors);
    if (!isValid) return;
    void ctx.saveAction(async () => {
      await ctx.request('/student/profile', 'PUT', {
        phone_number: formValue('profile_phone'),
      });
    }, 'Profile updated successfully!');
  };

  const savePicture = () => {
    const rules: ValidationRules = {
      url: [v.pattern(/^(https?:\/\/|data:image\/)/i, 'Enter a valid image URL (https://... or data:image/...).')],
    };
    const { isValid, errors } = validateForm({ url: effectivePictureUrl }, rules);
    setPictureError(errors.url ?? '');
    if (!isValid) return;
    void ctx.saveAction(async () => {
      await ctx.request('/student/profile/picture', 'PUT', {
        profile_picture_url: effectivePictureUrl,
      });
    }, 'Profile picture updated!');
  };

  const changePassword = () => {
    const rules: ValidationRules = {
      current: [v.currentPassword('Current password')],
      next: [v.required('New password'), v.minLength(6, 'New password'), v.maxLength(100, 'New password')],
      confirm: [v.required('Confirm new password'), v.matches('next', 'New passwords do not match.')],
    };
    const { isValid, errors } = validateForm(
      { current: currentPassword, next: newPassword, confirm: confirmPassword },
      rules
    );
    setPasswordErrors(errors);
    if (!isValid) return;
    void ctx.saveAction(async () => {
      await ctx.request('/student/change-password', 'POST', {
        currentPassword,
        newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordErrors({});
    }, 'Password changed successfully!');
  };

  return (
    <View>
      <SectionHeader title="Profile" subtitle="Manage your profile details and password." />

      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 16 }}>
          {pictureSource ? (
            <Image
              source={{ uri: pictureSource }}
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
          onChangeText={(value) => {
            ctx.setField('profile_phone', value);
            clearError(setProfileErrors, 'phone');
          }}
          keyboardType="phone-pad"
          placeholder="Phone number"
          error={profileErrors.phone}
        />
        <Button label="Save changes" onPress={saveProfile} disabled={ctx.saving} loading={ctx.saving} />
      </Card>

      <SectionHeader title="Profile Picture" />
      <Card>
        <Field
          label="Image URL"
          value={effectivePictureUrl}
          onChangeText={(value) => {
            setPictureUrl(value);
            if (pictureError) setPictureError('');
          }}
          placeholder="https://example.com/photo.jpg"
          error={pictureError}
        />
        {pictureSource ? (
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
              source={{ uri: pictureSource }}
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
          onChangeText={(value) => {
            setCurrentPassword(value);
            clearError(setPasswordErrors, 'current');
          }}
          secureTextEntry
          placeholder="Current password"
          error={passwordErrors.current}
        />
        <Field
          label="New password"
          value={newPassword}
          onChangeText={(value) => {
            setNewPassword(value);
            clearError(setPasswordErrors, 'next');
            clearError(setPasswordErrors, 'confirm');
          }}
          secureTextEntry
          placeholder="New password"
          error={passwordErrors.next}
        />
        <Field
          label="Confirm new password"
          value={confirmPassword}
          onChangeText={(value) => {
            setConfirmPassword(value);
            clearError(setPasswordErrors, 'confirm');
          }}
          secureTextEntry
          placeholder="Confirm new password"
          error={passwordErrors.confirm}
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
