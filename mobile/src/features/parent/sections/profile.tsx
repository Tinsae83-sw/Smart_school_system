import { useState } from 'react';
import { Text, View } from 'react-native';

import { Avatar, Button, Card, EmptyState, Field, Icon, SectionHeader } from '@/components/student/ui';

import type { SectionProps } from '../context';
import { commonIcons } from '../icons';
import { useParentT } from '../i18n';
import { childName, displayValue, type ParentChild } from '../shared';
import { ChoiceChip, ListCard, useStudentTheme } from '../ui';

const LANGUAGES = ['English', 'Amharic', 'Oromo', 'Tigrinya', 'Somali'];
const RELATIONSHIPS = ['Father', 'Mother', 'Guardian'];

export function ProfileSection({ ctx }: SectionProps) {
  const { colors } = useStudentTheme();
  const t = useParentT();
  const p = t.profile;
  const c = t.common;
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
    }, p.profileUpdated);
  };

  const changePassword = () => {
    if (newPassword !== confirmPassword) {
      ctx.notify(p.passwordsDontMatch, 'error');
      return;
    }
    if (newPassword.length < 6) {
      ctx.notify(p.passwordTooShort, 'error');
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

        <Field
          label={p.fullName}
          value={formValue('profile_name')}
          onChangeText={(value) => ctx.setField('profile_name', value)}
        />
        <Field
          label={p.phoneNumber}
          value={formValue('profile_phone')}
          onChangeText={(value) => ctx.setField('profile_phone', value)}
          keyboardType="phone-pad"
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
          onChangeText={(value) => ctx.setField('profile_address', value)}
          placeholder={p.addressPlaceholder}
          multiline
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
          onChangeText={setCurrentPassword}
          secureTextEntry
        />
        <Field label={p.newPassword} value={newPassword} onChangeText={setNewPassword} secureTextEntry />
        <Field
          label={p.confirmNewPassword}
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          secureTextEntry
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
