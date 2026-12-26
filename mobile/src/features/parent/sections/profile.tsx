import { useState, type Dispatch, type SetStateAction } from 'react';
import { Text, View } from 'react-native';

import { Avatar, Button, Card, EmptyState, Field, Icon, SectionHeader } from '@/components/student/ui';
import { v, validateForm, type ValidationRules } from '@/lib/validation';

import type { SectionProps } from '../context';
import { commonIcons } from '../icons';
import { useParentT } from '../i18n';
import { useMobileT } from '@/lib/use-mobile-translate';
import { childName, displayValue, type ParentChild } from '../shared';
import { ChoiceChip, ListCard, useStudentTheme } from '../ui';

const LANGUAGES = ['English', 'Amharic', 'Oromo', 'Tigrinya', 'Somali'];
const RELATIONSHIPS = ['Father', 'Mother', 'Guardian'];

export function ProfileSection({ ctx }: SectionProps) {
  const { colors } = useStudentTheme();
  const t = useParentT();
  const mt = useMobileT();
  const p = t.profile;
  const c = t.common;
  const profile = ctx.data || ctx.profile;
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [profileErrors, setProfileErrors] = useState<Record<string, string>>({});
  const [passwordErrors, setPasswordErrors] = useState<Record<string, string>>({});

  const formValue = (key: string) => ctx.form[key] || '';

  const clearError = (setter: Dispatch<SetStateAction<Record<string, string>>>, key: string) => {
    setter((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  const saveProfile = () => {
    const rules: ValidationRules = {
      name: [v.required('Full name'), v.name('Full name'), v.maxLength(120, 'Full name')],
      phone: [v.phone('Phone number')],
      address: [v.maxLength(300, 'Address')],
    };
    const { isValid, errors } = validateForm(
      {
        name: formValue('profile_name'),
        phone: formValue('profile_phone'),
        address: formValue('profile_address'),
      },
      rules
    );
    setProfileErrors(errors);
    if (!isValid) return;
    void ctx.saveAction(async () => {
      await ctx.request('/parent/profile', 'PUT', {
        preferred_language: formValue('profile_language') || 'English',
        relationship: formValue('profile_relationship') || 'Guardian',
        address: formValue('profile_address'),
      });
    }, p.profileUpdated);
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
      await ctx.request('/parent/change-password', 'POST', {
        currentPassword,
        newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordErrors({});
    }, p.passwordChanged);
  };

  const fullName = String(profile?.full_name || profile?.name || 'Parent');
  const email = String(profile?.email || '');
  const relationship = String(profile?.relationship || '');

  return (
    <View>
      <SectionHeader title={p.title} subtitle={p.subtitle} />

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

        <Text style={{ color: colors.muted, fontSize: 12.5, lineHeight: 18, marginBottom: 14 }}>
          {mt('Contact the system administrator to change this information.')}
        </Text>
        <Field
          label={p.fullName}
          value={formValue('profile_name')}
          onChangeText={(value) => {
            ctx.setField('profile_name', value);
            clearError(setProfileErrors, 'name');
          }}
          error={profileErrors.name}
          editable={false}
        />
        <Field
          label={p.phoneNumber}
          value={formValue('profile_phone')}
          onChangeText={(value) => {
            ctx.setField('profile_phone', value);
            clearError(setProfileErrors, 'phone');
          }}
          keyboardType="phone-pad"
          error={profileErrors.phone}
          editable={false}
        />
        <View style={{ marginBottom: 14 }}>
          <Text style={{ color: colors.text, fontSize: 12.5, fontWeight: '700', marginBottom: 7 }}>
            {p.preferredLanguage}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {LANGUAGES.map((language) => (
              <ChoiceChip
                key={language}
                label={p.languageNames[language as keyof typeof p.languageNames]}
                selected={formValue('profile_language') === language}
                onPress={() => ctx.setField('profile_language', language)}
              />
            ))}
          </View>
        </View>
        <View style={{ marginBottom: 14 }}>
          <Text style={{ color: colors.text, fontSize: 12.5, fontWeight: '700', marginBottom: 7 }}>
            {p.relationship}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {RELATIONSHIPS.map((item) => (
              <ChoiceChip
                key={item}
                label={p.relationshipNames[item as keyof typeof p.relationshipNames]}
                selected={formValue('profile_relationship') === item}
                onPress={() => ctx.setField('profile_relationship', item)}
              />
            ))}
          </View>
        </View>
        <Field
          label={p.address}
          value={formValue('profile_address')}
          onChangeText={(value) => {
            ctx.setField('profile_address', value);
            clearError(setProfileErrors, 'address');
          }}
          placeholder={p.addressPlaceholder}
          multiline
          error={profileErrors.address}
        />
        {email ? (
          <View style={{ marginBottom: 14 }}>
            <Text style={{ color: colors.text, fontSize: 12.5, fontWeight: '700', marginBottom: 7 }}>{p.email}</Text>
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
                {p.emailCannotChange}
              </Text>
            </View>
          </View>
        ) : null}
        <Button label={p.saveChanges} onPress={saveProfile} disabled={ctx.saving} loading={ctx.saving} />
      </Card>

      <SectionHeader title={p.lovedOnes} subtitle={p.lovedOnesSubtitle} />
      {ctx.children.length === 0 ? (
        <ListCard>
          <EmptyState
            icon={{ ios: 'person.2', android: 'family_restroom' }}
            title={p.noChildrenLinked}
            message={p.noChildrenLinkedMsg}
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
                    {displayValue(child.student_number || `${c.studentId}: ${child.student_id}`)}
                  </Text>
                  <Text numberOfLines={1} style={{ color: colors.primary, fontSize: 11.5, fontWeight: '700', marginTop: 2 }}>
                    {displayValue(child.class_name || c.classNotAssigned)}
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
                  <Text style={{ color: colors.success, fontSize: 11, fontWeight: '800' }}>{p.linked}</Text>
                </View>
              </View>
            </ListCard>
          );
        })
      )}

      <SectionHeader title={p.changePassword} />
      <Card>
        <Field
          label={p.currentPassword}
          value={currentPassword}
          onChangeText={(value) => {
            setCurrentPassword(value);
            clearError(setPasswordErrors, 'current');
          }}
          secureTextEntry
          error={passwordErrors.current}
        />
        <Field
          label={p.newPassword}
          value={newPassword}
          onChangeText={(value) => {
            setNewPassword(value);
            clearError(setPasswordErrors, 'next');
            clearError(setPasswordErrors, 'confirm');
          }}
          secureTextEntry
          error={passwordErrors.next}
        />
        <Field
          label={p.confirmNewPassword}
          value={confirmPassword}
          onChangeText={(value) => {
            setConfirmPassword(value);
            clearError(setPasswordErrors, 'confirm');
          }}
          secureTextEntry
          error={passwordErrors.confirm}
        />
        <Button label={p.updatePassword} variant="secondary" onPress={changePassword} disabled={ctx.saving || !currentPassword || !newPassword || !confirmPassword} loading={ctx.saving} />
      </Card>

      <View style={{ marginTop: 18, marginBottom: 6 }}>
        <Button
          label={c.signOut}
          variant="danger"
          icon={commonIcons.logout}
          onPress={() => void ctx.signOutParent()}
        />
      </View>
    </View>
  );
}
