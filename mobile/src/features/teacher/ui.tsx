import { type PropsWithChildren, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { useStudentTheme } from '@/components/student/theme';
import { Icon, type IconName } from '@/components/student/ui';
import { useMobileT } from '@/lib/use-mobile-translate';

export { useStudentTheme };

export function ListCard({
  children,
  style,
  padded = true,
}: PropsWithChildren<{ style?: StyleProp<ViewStyle>; padded?: boolean }>) {
  const { colors } = useStudentTheme();
  return (
    <View
      style={[
        {
          backgroundColor: colors.surfaceAlt,
          borderRadius: 16,
          borderWidth: 1,
          borderColor: colors.border,
          padding: padded ? 14 : 0,
          marginBottom: 10,
          overflow: 'hidden',
        },
        style,
      ]}>
      {children}
    </View>
  );
}

export function InfoRow({ label, value }: { label: string; value: ReactNode }) {
  const { colors } = useStudentTheme();
  const t = useMobileT();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 5 }}>
      <Text style={{ color: colors.muted, fontSize: 12.5, fontWeight: '600', flexShrink: 0 }}>{t(label)}</Text>
      <Text style={{ color: colors.text, fontSize: 12.5, fontWeight: '600', flex: 1, textAlign: 'right' }} numberOfLines={3}>
        {value ?? '—'}
      </Text>
    </View>
  );
}

export function ChoiceChip({
  label,
  selected,
  onPress,
  icon,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  icon?: IconName;
}) {
  const { colors } = useStudentTheme();
  const t = useMobileT();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 13,
        paddingVertical: 8,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: selected ? colors.primary : colors.border,
        backgroundColor: selected ? colors.primary : colors.surface,
        opacity: pressed ? 0.8 : 1,
      })}>
      {icon ? <Icon {...icon} size={13} color={selected ? colors.onPrimary : colors.muted} /> : null}
      <Text style={{ color: selected ? colors.onPrimary : colors.muted, fontSize: 12, fontWeight: selected ? '700' : '600' }}>
        {t(label)}
      </Text>
    </Pressable>
  );
}

export function ToggleRow({
  label,
  description,
  value,
  onValueChange,
}: {
  label: string;
  description?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
}) {
  const { colors } = useStudentTheme();
  const t = useMobileT();
  return (
    <Pressable
      onPress={() => onValueChange(!value)}
      style={({ pressed }) => [
        styles.toggleRow,
        { borderTopColor: colors.border, opacity: pressed ? 0.8 : 1 },
      ]}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.text, fontSize: 13.5, fontWeight: '700' }}>{t(label)}</Text>
        {description ? <Text style={{ color: colors.muted, fontSize: 11.5, marginTop: 2, lineHeight: 16 }}>{t(description)}</Text> : null}
      </View>
      <View
        style={[
          styles.switchTrack,
          { backgroundColor: value ? colors.primary : colors.borderStrong },
        ]}>
        <View style={[styles.switchThumb, { left: value ? 18 : 3 }]} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  switchTrack: {
    width: 40,
    height: 22,
    borderRadius: 11,
    justifyContent: 'center',
  },
  switchThumb: {
    position: 'absolute',
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    top: 3,
  },
});
