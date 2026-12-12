import { useState } from 'react';
import { Text, View } from 'react-native';

import { Avatar, Button, Card, EmptyState, Field, Icon, SectionHeader } from '@/components/student/ui';

import type { SectionProps } from '../context';
import { commonIcons } from '../icons';
import { childName, displayValue, type ParentChild } from '../shared';
import { ChoiceChip, ListCard, useStudentTheme } from '../ui';

const LANGUAGES = ['English', 'Amharic', 'Oromo', 'Tigrinya', 'Somali'];
const RELATIONSHIPS = ['Father', 'Mother', 'Guardian'];

export function ProfileSection({ ctx }: SectionProps) {
  const { colors } = useStudentTheme();
  const profile = ctx.data || ctx.profile;
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const formValue = (key: string) => ctx.form[key] || '';

  const saveProfile = () => {
    void ctx.saveAction(async () => {
      await ctx.request('/parent/profile', 'PUT', {
        full_name: formValue('profile_name'),
        phone_number: formValue('profile_phone'),
        preferred_language: formValue('profile_language') || 'English',
        relationship: formValue('profile_relationship') || 'Guardian',
        address: formValue('profile_address'),
      });
    }, 'Profile updated successfully.');
  };

  const changePassword = () => {
    if (newPassword !== confirmPassword) {
      ctx.notify('New passwords do not match.', 'error');
      return;
    }
    if (newPassword.length < 6) {
      ctx.notify('Password must be at least 6 characters.', 'error');
      return;
    }
    void ctx.saveAction(async () => {
      await ctx.request('/parent/change-password', 'POST', {
        currentPassword,
        newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    }, 'Password changed successfully.');
  };

  const fullName = String(profile?.full_name || profile?.name || 'Parent');
  const email = String(profile?.email || '');
  const relationship = String(profile?.relationship || '');

  return (
    <View>
      <SectionHeader title="Profile Settings" subtitle="Manage your personal information and password." />

      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 16 }}>
          <Avatar name={fullName} size={56} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={{ color: colors.text, fontSize: 17, fontWeight: '800' }}>
              {fullName}
            </Text>
            {email ? (
              <Text numberOfLines={1} style={{ color: colors.muted, fontSize: 12.5, marginTop: 2 }}>
                {email}
              </Text>
            ) : null}
            {relationship ? (
              <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '700', marginTop: 4, textTransform: 'uppercase' }}>
                {relationship}
              </Text>
            ) : null}
          </View>
        </View>

        <Field
          label="Full Name"
          value={formValue('profile_name')}
          onChangeText={(value) => ctx.setField('profile_name', value)}
        />
        <Field
          label="Phone Number"
          value={formValue('profile_phone')}
          onChangeText={(value) => ctx.setField('profile_phone', value)}
          keyboardType="phone-pad"
        />
        <View style={{ marginBottom: 14 }}>
          <Text style={{ color: colors.text, fontSize: 12.5, fontWeight: '700', marginBottom: 7 }}>
            Preferred Language
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {LANGUAGES.map((language) => (
              <ChoiceChip
                key={language}
                label={language}
                selected={formValue('profile_language') === language}
                onPress={() => ctx.setField('profile_language', language)}
              />
            ))}
          </View>
        </View>
        <View style={{ marginBottom: 14 }}>
          <Text style={{ color: colors.text, fontSize: 12.5, fontWeight: '700', marginBottom: 7 }}>
            Relationship
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {RELATIONSHIPS.map((item) => (
              <ChoiceChip
                key={item}
                label={item}
                selected={formValue('profile_relationship') === item}
                onPress={() => ctx.setField('profile_relationship', item)}
              />
            ))}
          </View>
        </View>
        <Field
          label="Address"
          value={formValue('profile_address')}
          onChangeText={(value) => ctx.setField('profile_address', value)}
          placeholder="Enter your address"
          multiline
        />
        {email ? (
          <View style={{ marginBottom: 14 }}>
            <Text style={{ color: colors.text, fontSize: 12.5, fontWeight: '700', marginBottom: 7 }}>Email</Text>
            <View
              style={{
                borderRadius: 14,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.surfaceAlt,
                paddingHorizontal: 14,
                paddingVertical: 14,
              }}>
              <Text style={{ color: colors.muted, fontSize: 14 }}>{email}</Text>
              <Text style={{ color: colors.faint, fontSize: 11, marginTop: 4 }}>
                Email cannot be changed here.
              </Text>
            </View>
          </View>
        ) : null}
        <Button label="Save Changes" onPress={saveProfile} disabled={ctx.saving} loading={ctx.saving} />
      </Card>

      <SectionHeader title="Loved Ones" subtitle="Children linked to your account." />
      {ctx.children.length === 0 ? (
        <ListCard>
          <EmptyState
            icon={{ ios: 'person.2', android: 'family_restroom' }}
            title="No children linked"
            message="No children are linked to your account yet."
          />
        </ListCard>
      ) : (
        ctx.children.map((child: ParentChild) => {
          const name = childName(child);
          return (
            <ListCard key={child.student_id}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Avatar name={name} size={44} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text numberOfLines={1} style={{ color: colors.text, fontSize: 14.5, fontWeight: '800' }}>
                    {name}
                  </Text>
                  <Text numberOfLines={1} style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>
                    {displayValue(child.student_number || `Student ID: ${child.student_id}`)}
                  </Text>
                  <Text numberOfLines={1} style={{ color: colors.primary, fontSize: 11.5, fontWeight: '700', marginTop: 2 }}>
                    {displayValue(child.class_name || 'Class not assigned')}
                  </Text>
                </View>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 5,
                    borderRadius: 999,
                    borderWidth: 1,
                    borderColor: colors.successBorder,
                    backgroundColor: colors.successSoft,
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                  }}>
                  <Icon {...commonIcons.check} size={12} color={colors.success} />
                  <Text style={{ color: colors.success, fontSize: 11, fontWeight: '800' }}>Linked</Text>
                </View>
              </View>
            </ListCard>
          );
        })
      )}

      <SectionHeader title="Change Password" />
      <Card>
        <Field
          label="Current Password"
          value={currentPassword}
          onChangeText={setCurrentPassword}
          secureTextEntry
        />
        <Field label="New Password" value={newPassword} onChangeText={setNewPassword} secureTextEntry />
        <Field
          label="Confirm New Password"
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          secureTextEntry
        />
        <Button label="Update Password" variant="secondary" onPress={changePassword} disabled={ctx.saving || !currentPassword || !newPassword || !confirmPassword} loading={ctx.saving} />
      </Card>

      <View style={{ marginTop: 18, marginBottom: 6 }}>
        <Button
          label="Sign Out"
          variant="danger"
          icon={commonIcons.logout}
          onPress={() => void ctx.signOutParent()}
        />
      </View>
    </View>
  );
}
