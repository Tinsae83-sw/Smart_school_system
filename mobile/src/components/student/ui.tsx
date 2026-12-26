import { SymbolView, type AndroidSymbol, type SFSymbol } from 'expo-symbols';
import { LinearGradient } from 'expo-linear-gradient';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { Children, useEffect, useState, type PropsWithChildren, type ReactNode } from 'react';

import { useMobileT } from '@/lib/use-mobile-translate';
import { useStudentTheme, type StudentPalette } from './theme';

function translateChildren(children: ReactNode, t: (value: string) => string): ReactNode {
  return Children.map(children, (child) => (typeof child === 'string' ? t(child) : child));
}

export type IconName = { ios: string; android: string };

export function Icon({
  ios,
  android,
  size = 20,
  color,
  fallback,
  style,
}: IconName & {
  size?: number;
  color?: string;
  fallback?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const resolved = useStudentTheme().colors;
  const tint = color ?? resolved.text;
  return (
    <SymbolView
      name={{
        ios: ios as SFSymbol,
        android: android as AndroidSymbol,
        web: android as AndroidSymbol,
      }}
      size={size}
      tintColor={tint}
      fallback={
        fallback ? (
          <Text style={{ color: tint, fontSize: size * 0.9, lineHeight: size * 1.15 }}>{fallback}</Text>
        ) : undefined
      }
      style={style}
    />
  );
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

export function Avatar({
  name,
  size = 40,
  style,
}: {
  name?: string | null;
  size?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useStudentTheme();
  return (
    <LinearGradient
      colors={[colors.primary, colors.navy]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          alignItems: 'center',
          justifyContent: 'center',
          borderWidth: 1.5,
          borderColor: 'rgba(255,255,255,0.35)',
        },
        style,
      ]}>
      <Text style={{ color: '#FFFFFF', fontSize: size * 0.38, fontWeight: '800' }}>
        {initials(name || 'Student')}
      </Text>
    </LinearGradient>
  );
}

export function Card({
  children,
  style,
  padded = true,
}: PropsWithChildren<{ style?: StyleProp<ViewStyle>; padded?: boolean }>) {
  const { colors } = useStudentTheme();
  return (
    <View
      style={[
        {
          backgroundColor: colors.surface,
          borderRadius: 16,
          borderWidth: 1,
          borderColor: colors.border,
          padding: padded ? 18 : 0,
          ...(colors.mode === 'dark'
            ? {}
            : {
                shadowColor: colors.shadow,
                shadowOpacity: 0.06,
                shadowRadius: 16,
                shadowOffset: { width: 0, height: 6 },
                elevation: 2,
              }),
        },
        style,
      ]}>
      {children}
    </View>
  );
}

export function SectionHeader({
  title,
  subtitle,
  right,
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
}) {
  const { colors } = useStudentTheme();
  const t = useMobileT();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 14 }}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.text, fontSize: 17, fontWeight: '800', letterSpacing: -0.2 }}>{t(title)}</Text>
        {subtitle ? <Text style={{ color: colors.muted, fontSize: 12.5, marginTop: 3, lineHeight: 17 }}>{t(subtitle)}</Text> : null}
      </View>
      {right}
    </View>
  );
}

type Tone = 'primary' | 'success' | 'danger' | 'warning' | 'info' | 'neutral' | 'gold';

function toneColors(colors: StudentPalette, tone: Tone) {
  switch (tone) {
    case 'primary': return { bg: colors.primarySoft, fg: colors.mode === 'dark' ? colors.primary : colors.primaryDeep, border: colors.primaryBorder };
    case 'success': return { bg: colors.successSoft, fg: colors.success, border: colors.successBorder };
    case 'danger': return { bg: colors.dangerSoft, fg: colors.danger, border: colors.dangerBorder };
    case 'warning': return { bg: colors.warningSoft, fg: colors.warning, border: colors.warningBorder };
    case 'info': return { bg: colors.infoSoft, fg: colors.info, border: colors.infoBorder };
    case 'gold': return { bg: colors.goldSoft, fg: colors.mode === 'dark' ? colors.gold : '#8a5b00', border: 'rgba(244,185,66,0.4)' };
    default: return { bg: colors.surfaceAlt, fg: colors.muted, border: colors.border };
  }
}

export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  const { colors } = useStudentTheme();
  const t = useMobileT();
  const palette = toneColors(colors, tone);
  return (
    <View
      style={{
        borderRadius: 999,
        borderWidth: 1,
        borderColor: palette.border,
        backgroundColor: palette.bg,
        paddingHorizontal: 10,
        paddingVertical: 4,
        alignSelf: 'flex-start',
      }}>
      <Text style={{ color: palette.fg, fontSize: 10.5, fontWeight: '800', letterSpacing: 0.2 }}>{translateChildren(children, t)}</Text>
    </View>
  );
}

const SUCCESS_STATUSES = ['PRESENT', 'GRADED', 'COMPLETED', 'SUBMITTED', 'A', 'A+', 'A-', 'B+', 'B', 'B-', 'OPEN', 'PUBLISHED'];
const DANGER_STATUSES = ['ABSENT', 'CLOSED', 'FAILED', 'F', 'C-', 'C', 'OVERDUE'];
const WARNING_STATUSES = ['LATE', 'PENDING', 'DRAFT', 'SCHEDULED', 'MEDIUM', 'HIGH'];

export function StatusBadge({ value }: { value: unknown }) {
  const t = useMobileT();
  const text = String(value ?? '—').toUpperCase();
  const tone: Tone = SUCCESS_STATUSES.includes(text)
    ? 'success'
    : DANGER_STATUSES.includes(text)
      ? 'danger'
      : WARNING_STATUSES.includes(text)
        ? 'warning'
        : 'neutral';
  return <Badge tone={tone}>{t(String(value ?? '—'))}</Badge>;
}

export function Button({
  label,
  onPress,
  disabled = false,
  variant = 'primary',
  icon,
  loading = false,
  style,
  labelStyle,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  icon?: IconName;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  labelStyle?: StyleProp<TextStyle>;
}) {
  const { colors } = useStudentTheme();
  const t = useMobileT();
  const palette = {
    primary: { bg: colors.primary, fg: colors.onPrimary, border: colors.primary },
    secondary: { bg: colors.primarySoft, fg: colors.mode === 'dark' ? colors.primary : colors.primaryDeep, border: colors.primaryBorder },
    ghost: { bg: 'transparent', fg: colors.muted, border: colors.border },
    danger: { bg: colors.dangerSoft, fg: colors.danger, border: colors.dangerBorder },
  }[variant];
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        {
          minHeight: 46,
          borderRadius: 14,
          borderWidth: 1,
          borderColor: palette.border,
          backgroundColor: palette.bg,
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'row',
          gap: 8,
          paddingHorizontal: 16,
          opacity: inactive ? 0.5 : pressed ? 0.85 : 1,
        },
        style,
      ]}>
      {loading ? <ActivityIndicator size="small" color={palette.fg} /> : null}
      {!loading && icon ? <Icon {...icon} size={16} color={palette.fg} /> : null}
      <Text style={{ color: palette.fg, fontSize: 13.5, fontWeight: '700', ...(labelStyle as object) }}>{t(label)}</Text>
    </Pressable>
  );
}

export function Chips({
  options,
  selected,
  onSelect,
}: {
  options: { id: string | number; label: string; icon?: IconName }[];
  selected: string | number;
  onSelect: (id: string | number) => void;
}) {
  const { colors } = useStudentTheme();
  const t = useMobileT();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 8, paddingVertical: 2, paddingRight: 8 }}
      style={{ marginBottom: 14, marginHorizontal: -4 }}>
      {options.map((option) => {
        const active = String(selected) === String(option.id);
        return (
          <Pressable
            key={String(option.id)}
            onPress={() => onSelect(option.id)}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              paddingHorizontal: 14,
              paddingVertical: 9,
              borderRadius: 999,
              borderWidth: 1,
              borderColor: active ? colors.primary : colors.border,
              backgroundColor: active ? colors.primary : colors.surface,
              opacity: pressed ? 0.8 : 1,
            })}>
            {option.icon ? (
              <Icon {...option.icon} size={14} color={active ? colors.onPrimary : colors.muted} />
            ) : null}
            <Text style={{ color: active ? colors.onPrimary : colors.muted, fontSize: 12.5, fontWeight: active ? '700' : '600' }}>
              {t(option.label)}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function EmptyState({
  icon = { ios: 'tray', android: 'inbox' },
  title = 'Nothing here yet',
  message,
}: {
  icon?: IconName;
  title?: string;
  message: string;
}) {
  const { colors } = useStudentTheme();
  const t = useMobileT();
  return (
    <View style={{ alignItems: 'center', paddingVertical: 34, paddingHorizontal: 20 }}>
      <View
        style={{
          width: 64,
          height: 64,
          borderRadius: 22,
          backgroundColor: colors.primarySoft,
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: 14,
        }}>
        <Icon {...icon} size={28} color={colors.primary} />
      </View>
      <Text style={{ color: colors.text, fontSize: 15, fontWeight: '700', marginBottom: 4 }}>{t(title)}</Text>
      <Text style={{ color: colors.muted, fontSize: 13, textAlign: 'center', lineHeight: 19 }}>{t(message)}</Text>
    </View>
  );
}

export function StatCard({
  label,
  value,
  icon,
  tint = 'primary',
}: {
  label: string;
  value: ReactNode;
  icon: IconName;
  tint?: 'primary' | 'gold' | 'navy' | 'danger' | 'success' | 'warning';
}) {
  const { colors } = useStudentTheme();
  const t = useMobileT();
  const tints = {
    primary: { bg: colors.primarySoft, fg: colors.mode === 'dark' ? colors.primary : colors.primary },
    gold: { bg: colors.goldSoft, fg: colors.mode === 'dark' ? colors.gold : '#926F28' },
    navy: { bg: colors.mode === 'dark' ? 'rgba(83,113,179,0.22)' : '#E8ECF5', fg: colors.mode === 'dark' ? '#A8B6D8' : '#1B2A4A' },
    danger: { bg: colors.dangerSoft, fg: colors.danger },
    success: { bg: colors.primarySoft, fg: colors.mode === 'dark' ? colors.primary : colors.primary },
    warning: { bg: colors.goldSoft, fg: colors.mode === 'dark' ? colors.gold : '#926F28' },
  }[tint];
  return (
    <View
      style={{
        flex: 1,
        minWidth: '45%',
        backgroundColor: colors.surface,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: colors.border,
        padding: 15,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        ...(colors.mode === 'dark'
          ? {}
          : {
              shadowColor: colors.shadow,
              shadowOpacity: 0.05,
              shadowRadius: 10,
              shadowOffset: { width: 0, height: 3 },
              elevation: 1,
            }),
      }}>
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 12,
          backgroundColor: tints.bg,
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        <Icon {...icon} size={19} color={tints.fg} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text
          style={{
            color: colors.muted,
            fontSize: 10.5,
            fontWeight: '700',
            textTransform: 'uppercase',
            letterSpacing: 0.4,
          }}
          numberOfLines={1}>
          {t(label)}
        </Text>
        <Text
          style={{ color: colors.text, fontSize: 22, fontWeight: '800', letterSpacing: -0.4, marginTop: 2 }}
          numberOfLines={1}>
          {value ?? '—'}
        </Text>
      </View>
    </View>
  );
}

/** Pure React Native vertical bar chart card matching the website's PortalBarChart. */
export function BarChartCard({
  title,
  subtitle,
  data,
  emptyMessage = 'No data yet',
  barColor,
}: {
  title: string;
  subtitle?: string;
  data: { label: string; value: number }[];
  emptyMessage?: string;
  barColor?: string;
}) {
  const { colors } = useStudentTheme();
  const t = useMobileT();
  const fill = barColor ?? '#0F5257';
  const maxVal = Math.max(1, ...data.map((d) => d.value));

  return (
    <Card style={{ marginBottom: 14 }}>
      <Text style={{ color: colors.text, fontSize: 15.5, fontWeight: '800', letterSpacing: -0.2 }}>
        {t(title)}
      </Text>
      {subtitle ? (
        <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2, marginBottom: 14 }}>{t(subtitle)}</Text>
      ) : (
        <View style={{ height: 12 }} />
      )}
      {data.length === 0 ? (
        <Text style={{ color: colors.muted, fontSize: 12.5, paddingVertical: 14 }}>{t(emptyMessage)}</Text>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10, height: 132, paddingTop: 18 }}>
          {data.map((item, idx) => {
            const pct = Math.max(6, Math.round((Math.max(0, item.value) / maxVal) * 100));
            return (
              <View key={`${item.label}-${idx}`} style={{ flex: 1, alignItems: 'center', height: '100%', justifyContent: 'flex-end' }}>
                <Text style={{ color: colors.text, fontSize: 10.5, fontWeight: '700', marginBottom: 4 }}>
                  {item.value}
                </Text>
                <View
                  style={{
                    width: '72%',
                    maxWidth: 38,
                    height: `${Math.round(pct * 0.72)}%`,
                    borderTopLeftRadius: 6,
                    borderTopRightRadius: 6,
                    backgroundColor: colors.mode === 'dark' && fill === '#0F5257' ? colors.primary : fill,
                  }}
                />
                <Text
                  numberOfLines={1}
                  style={{ color: colors.muted, fontSize: 10, fontWeight: '600', marginTop: 6, textAlign: 'center' }}>
                  {t(item.label)}
                </Text>
              </View>
            );
          })}
        </View>
      )}
    </Card>
  );
}

/** Pure React Native segmented ratio card matching the website's PortalDonutChart (teal + gold). */
export function RatioChartCard({
  title,
  subtitle,
  segments,
  emptyMessage = 'No data yet',
}: {
  title: string;
  subtitle?: string;
  segments: { label: string; value: number; color?: string }[];
  emptyMessage?: string;
}) {
  const { colors } = useStudentTheme();
  const t = useMobileT();
  const total = segments.reduce((sum, s) => sum + Math.max(0, s.value), 0);
  const palette = [colors.mode === 'dark' ? colors.primary : '#0F5257', '#F4B942', '#1B2A4A', '#9FC4C6'];

  return (
    <Card style={{ marginBottom: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.text, fontSize: 15.5, fontWeight: '800', letterSpacing: -0.2 }}>
            {t(title)}
          </Text>
          {subtitle ? (
            <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>{t(subtitle)}</Text>
          ) : null}
        </View>
      </View>

      {total <= 0 ? (
        <Text style={{ color: colors.muted, fontSize: 12.5, paddingVertical: 14 }}>{t(emptyMessage)}</Text>
      ) : (
        <View style={{ marginTop: 14 }}>
          <View
            style={{
              flexDirection: 'row',
              height: 16,
              borderRadius: 999,
              overflow: 'hidden',
              backgroundColor: colors.surfaceAlt,
              gap: 2,
            }}>
            {segments.map((seg, idx) => {
              const val = Math.max(0, seg.value);
              if (val <= 0) return null;
              return (
                <View
                  key={`${seg.label}-${idx}`}
                  style={{
                    flex: val,
                    height: '100%',
                    backgroundColor: seg.color ?? palette[idx % palette.length],
                  }}
                />
              );
            })}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 12 }}>
            {segments.map((seg, idx) => {
              const swatch = seg.color ?? palette[idx % palette.length];
              const pct = total > 0 ? Math.round((Math.max(0, seg.value) / total) * 100) : 0;
              return (
                <View key={`${seg.label}-${idx}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: swatch }} />
                  <Text style={{ color: colors.muted, fontSize: 12, fontWeight: '600' }}>
                    {t(seg.label)}:
                  </Text>
                  <Text style={{ color: colors.text, fontSize: 12, fontWeight: '800' }}>
                    {seg.value} ({pct}%)
                  </Text>
                </View>
              );
            })}
          </View>
        </View>
      )}
    </Card>
  );
}

export function ProgressBar({
  value,
  color,
  height = 8,
}: {
  value: number;
  color?: string;
  height?: number;
}) {
  const { colors } = useStudentTheme();
  const pct = Math.max(0, Math.min(100, value));
  return (
    <View style={{ height, borderRadius: height / 2, backgroundColor: colors.surfaceAlt, overflow: 'hidden' }}>
      <View
        style={{
          width: `${pct}%`,
          height: '100%',
          borderRadius: height / 2,
          backgroundColor: color ?? colors.primary,
        }}
      />
    </View>
  );
}

export function Skeleton({
  width = '100%',
  height = 14,
  radius = 8,
  style,
}: {
  width?: number | `${number}%` | 'auto';
  height?: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useStudentTheme();
  const opacity = useState(() => new Animated.Value(0.45))[0];
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 800, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.45, duration: 800, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);
  return (
    <Animated.View
      style={[
        { width: width as ViewStyle['width'], height, borderRadius: radius, backgroundColor: colors.surfaceAlt },
        { opacity },
        style,
      ]}
    />
  );
}

export function SkeletonCard() {
  return (
    <View style={{ gap: 10, paddingVertical: 8 }}>
      <Skeleton width="55%" height={16} />
      <Skeleton width="85%" height={12} />
      <Skeleton width="40%" height={12} />
    </View>
  );
}

export function Field({
  label,
  value,
  onChangeText,
  placeholder,
  multiline = false,
  keyboardType = 'default',
  secureTextEntry = false,
  error,
  maxLength,
  editable = true,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  multiline?: boolean;
  keyboardType?: 'default' | 'numeric' | 'decimal-pad' | 'email-address' | 'phone-pad';
  secureTextEntry?: boolean;
  error?: string;
  maxLength?: number;
  editable?: boolean;
}) {
  const { colors } = useStudentTheme();
  const t = useMobileT();
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={{ color: colors.text, fontSize: 12.5, fontWeight: '700', marginBottom: 7 }}>{t(label)}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={t(placeholder || label)}
        placeholderTextColor={colors.faint}
        multiline={multiline}
        keyboardType={keyboardType}
        secureTextEntry={secureTextEntry}
        editable={editable}
        maxLength={maxLength}
        textAlignVertical={multiline ? 'top' : 'center'}
        style={{
          minHeight: multiline ? 96 : 48,
          borderRadius: 14,
          borderWidth: 1,
          borderColor: error ? colors.dangerBorder : colors.border,
          backgroundColor: colors.surfaceAlt,
          paddingHorizontal: 14,
          paddingVertical: multiline ? 12 : 0,
          color: colors.text,
          fontSize: 14,
        }}
      />
      {error ? (
        <Text style={{ color: colors.danger, fontSize: 11.5, lineHeight: 16, marginTop: 5 }}>{error}</Text>
      ) : null}
    </View>
  );
}

export function Divider() {
  const { colors } = useStudentTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: 4 }} />;
}

export function ListRow({
  title,
  subtitle,
  right,
  onPress,
  icon,
  iconTint = 'primary',
  showChevron = true,
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
  onPress?: () => void;
  icon?: IconName;
  iconTint?: 'primary' | 'gold' | 'danger' | 'success' | 'warning' | 'info';
  showChevron?: boolean;
}) {
  const { colors } = useStudentTheme();
  const t = useMobileT();
  const tintMap = {
    primary: { bg: colors.primarySoft, fg: colors.mode === 'dark' ? colors.primary : colors.primaryDeep },
    gold: { bg: colors.goldSoft, fg: colors.mode === 'dark' ? colors.gold : '#B07E10' },
    danger: { bg: colors.dangerSoft, fg: colors.danger },
    success: { bg: colors.successSoft, fg: colors.success },
    warning: { bg: colors.warningSoft, fg: colors.warning },
    info: { bg: colors.infoSoft, fg: colors.info },
  }[iconTint];
  const content = (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 12,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: colors.border,
      }}>
      {icon ? (
        <View
          style={{
            width: 38,
            height: 38,
            borderRadius: 12,
            backgroundColor: tintMap.bg,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <Icon {...icon} size={17} color={tintMap.fg} />
        </View>
      ) : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ color: colors.text, fontSize: 14, fontWeight: '700' }}>{t(title)}</Text>
        {subtitle ? (
          <Text numberOfLines={2} style={{ color: colors.muted, fontSize: 12, marginTop: 2, lineHeight: 16 }}>{t(subtitle)}</Text>
        ) : null}
      </View>
      {right}
      {onPress && showChevron ? <Icon ios="chevron.right" android="chevron_right" size={16} color={colors.faint} /> : null}
    </View>
  );
  if (onPress) {
    return (
      <Pressable onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
        {content}
      </Pressable>
    );
  }
  return content;
}

export function TText({ children, ...props }: TextProps) {
  const t = useMobileT();
  return <Text {...props}>{translateChildren(children, t)}</Text>;
}

export function TTextInput({ placeholder, accessibilityLabel, ...props }: TextInputProps) {
  const t = useMobileT();
  return (
    <TextInput
      {...props}
      placeholder={typeof placeholder === 'string' ? t(placeholder) : placeholder}
      accessibilityLabel={typeof accessibilityLabel === 'string' ? t(accessibilityLabel) : accessibilityLabel}
    />
  );
}
