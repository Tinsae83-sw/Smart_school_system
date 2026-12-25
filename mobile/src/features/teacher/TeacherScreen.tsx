import { type ReactNode } from 'react';
import { useLocalSearchParams } from 'expo-router';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useStudentTheme } from '@/components/student/theme';
import { Avatar, Chips, Icon } from '@/components/student/ui';
import { useLanguage } from '@/contexts/language';
import { useMobileT } from '@/lib/use-mobile-translate';

import { classTitle, navigation } from './shared';
import { useTeacherSection } from './useTeacherSection';
import { SectionBody } from './sections';
import { commonIcons, sectionIcons } from './icons';

/** Sections that operate on a selected class-subject. */
const classPickerSections = new Set([
  'classes',
  'attendance',
  'assignments',
  'grades',
  'performance',
  'conduct',
  'reports',
  'lesson-plans',
  'materials',
  'online-classes',
]);

function NoticeBanner({ notice, onDismiss }: { notice: { text: string; tone: 'success' | 'error' | 'info' }; onDismiss: () => void }) {
  const { colors } = useStudentTheme();
  const t = useMobileT();
  const palette =
    notice.tone === 'error'
      ? { bg: colors.dangerSoft, border: colors.dangerBorder, fg: colors.danger }
      : notice.tone === 'success'
        ? { bg: colors.successSoft, border: colors.successBorder, fg: colors.success }
        : { bg: colors.infoSoft, border: colors.infoBorder, fg: colors.info };
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: palette.border,
        backgroundColor: palette.bg,
        padding: 13,
        marginBottom: 14,
      }}>
      <Icon
        ios={notice.tone === 'error' ? 'exclamationmark.circle' : notice.tone === 'success' ? 'checkmark.circle' : 'info.circle'}
        android={notice.tone === 'error' ? 'error' : notice.tone === 'success' ? 'check_circle' : 'info'}
        size={18}
        color={palette.fg}
      />
      <Text style={{ flex: 1, color: colors.text, fontSize: 12.5, lineHeight: 18 }}>{t(notice.text)}</Text>
      <Pressable onPress={onDismiss} hitSlop={8} accessibilityLabel={t('Dismiss notification')}>
        <Icon {...commonIcons.close} size={15} color={colors.muted} />
      </Pressable>
    </View>
  );
}

function LoadingView() {
  const { colors } = useStudentTheme();
  return (
    <View style={{ alignItems: 'center', paddingVertical: 60 }}>
      <ActivityIndicator size="large" color={colors.primary} />
    </View>
  );
}

function TeacherScreen({ section: sectionProp, children }: { section?: string; children?: ReactNode }) {
  const { section: rawSection } = useLocalSearchParams<{ section: string }>();
  // The web app redirects /teacher/profile to /teacher/setting and keeps
  // singular/plural alias routes — mirror that here.
  const sectionAliases: Record<string, string> = {
    profile: 'settings',
    assignment: 'assignments',
    class: 'classes',
    grade: 'grades',
    material: 'materials',
    message: 'messages',
    'online-class': 'online-classes',
    report: 'reports',
    setting: 'settings',
    notification: 'notifications',
  };
  const requested = sectionProp || (Array.isArray(rawSection) ? rawSection[0] : rawSection || 'dashboard');
  const section = sectionAliases[requested] || requested;
  const ctx = useTeacherSection(section);
  const { colors, mode, toggleTheme } = useStudentTheme();
  const t = useMobileT();
  const { language, toggleLanguage } = useLanguage();

  const teacherName =
    ctx.profile?.full_name || ctx.profile?.user?.full_name || 'Teacher';
  const teacherRole = ctx.profile?.department || ctx.profile?.role || 'TEACHER';
  const unreadNotifications = (ctx.records.length && section === 'notifications'
    ? ctx.records.filter((item) => !item.read && !item.is_read)
    : []);

  const classOptions = ctx.classes.map((item) => ({
    id: item.class_subject_id,
    label: classTitle(item),
  }));

  const body: ReactNode = children ?? (
    ctx.loading ? (
      <LoadingView />
    ) : (
      <SectionBody ctx={ctx} />
    )
  );

  return (
    <SafeAreaView style={[baseStyles.safeArea, { backgroundColor: colors.background }]} edges={['top']}>
      {/* Website-matched solid Navy header (#1B2A4A) */}
      <View style={[baseStyles.header, { backgroundColor: mode === 'dark' ? '#142036' : '#1B2A4A' }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('Open teacher menu')}
          onPress={() => ctx.setMenuOpen(true)}
          style={baseStyles.headerIconButton}>
          <Icon {...commonIcons.menu} size={19} color="#FFFFFF" />
        </Pressable>
        <View style={baseStyles.headerLogoWrap}>
          <Image source={require('../../../assets/images/school-logo.jpg')} contentFit="cover" style={baseStyles.headerLogo} />
        </View>
        <View style={baseStyles.headerTitle}>
          <Text numberOfLines={1} style={baseStyles.headerSchool}>Yekatit 25/67</Text>
          <Text numberOfLines={1} style={baseStyles.headerSection}>{t(ctx.sectionInfo.title)}</Text>
        </View>
        <Pressable
          onPress={() => ctx.navigate('notifications')}
          accessibilityRole="button"
          accessibilityLabel={t('Notifications')}
          style={baseStyles.headerIconButton}>
          <Icon {...commonIcons.bell} size={18} color="#D6DCE8" />
          {unreadNotifications.length ? (
            <View style={baseStyles.headerBadge}>
              <Text style={baseStyles.headerBadgeText}>{unreadNotifications.length > 9 ? '9+' : unreadNotifications.length}</Text>
            </View>
          ) : null}
        </Pressable>
        <Pressable
          onPress={toggleLanguage}
          accessibilityRole="button"
          accessibilityLabel={t('Language')}
          style={baseStyles.headerIconButton}>
          <Text style={baseStyles.headerLangText}>{language === 'am' ? 'EN' : 'አማ'}</Text>
        </Pressable>
        <Pressable
          onPress={toggleTheme}
          accessibilityRole="button"
          accessibilityLabel={t(mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode')}
          style={baseStyles.headerIconButton}>
          <Icon {...(mode === 'dark' ? commonIcons.sun : commonIcons.moon)} size={17} color="#D6DCE8" />
        </Pressable>
        <Pressable
          onPress={() => ctx.navigate('profile')}
          accessibilityRole="button"
          accessibilityLabel={t('Open profile')}
          style={baseStyles.headerAvatarButton}>
          <Avatar name={teacherName} size={30} />
        </Pressable>
      </View>

      <ScrollView
        style={baseStyles.scroll}
        contentContainerStyle={baseStyles.content}
        refreshControl={
          <RefreshControl refreshing={ctx.refreshing} onRefresh={ctx.refresh} tintColor={colors.primary} colors={[colors.primary]} />
        }>
        {ctx.notice ? <NoticeBanner notice={ctx.notice} onDismiss={() => ctx.setNotice(null)} /> : null}

        {classPickerSections.has(section) && classOptions.length > 1 ? (
          <Chips
            options={classOptions}
            selected={ctx.selectedClassSubjectId ?? ''}
            onSelect={(id) => ctx.setSelectedClassSubjectId(Number(id))}
          />
        ) : null}

        {body}
      </ScrollView>

      {/* Website-matched solid Teal sidebar (#0F5257) with gold active bar (#F4B942) */}
      <Modal visible={ctx.menuOpen} transparent animationType="fade" onRequestClose={() => ctx.setMenuOpen(false)}>
        <View style={baseStyles.drawerOverlay}>
          <SafeAreaView edges={['top', 'bottom']} style={baseStyles.drawer}>
            <View style={baseStyles.drawerHeader}>
              <View style={baseStyles.drawerLogoWrap}>
                <Image source={require('../../../assets/images/school-logo.jpg')} contentFit="cover" style={baseStyles.drawerLogo} />
              </View>
              <View style={baseStyles.flex}>
                <Text numberOfLines={1} style={baseStyles.drawerSchool}>Yekatit 25/67</Text>
                <Text numberOfLines={1} style={baseStyles.drawerRole}>{t('Teacher Panel')}</Text>
              </View>
              <Pressable onPress={() => ctx.setMenuOpen(false)} style={baseStyles.drawerClose} accessibilityLabel={t('Close menu')}>
                <Icon {...commonIcons.close} size={17} color="#CFE3E4" />
              </Pressable>
            </View>

            <ScrollView style={baseStyles.drawerNav} showsVerticalScrollIndicator={false}>
              {navigation.map((item) => {
                const active = section === item.id;
                const icon = sectionIcons[item.id] || commonIcons.book;
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => ctx.navigate(item.id)}
                    style={({ pressed }) => [
                      baseStyles.drawerItem,
                      active && baseStyles.drawerItemActive,
                      pressed && !active && { backgroundColor: 'rgba(255,255,255,0.08)' },
                    ]}>
                    <Icon {...icon} size={18} color={active ? '#FFFFFF' : '#CFE3E4'} />
                    <Text style={[baseStyles.drawerItemText, active && baseStyles.drawerItemTextActive]}>{t(item.title)}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <View style={baseStyles.drawerFooter}>
              <View style={baseStyles.drawerProfile}>
                <Avatar name={teacherName} size={36} />
                <View style={baseStyles.flex}>
                  <Text numberOfLines={1} style={baseStyles.drawerUser}>{teacherName}</Text>
                  <Text numberOfLines={1} style={baseStyles.drawerEmail}>{t(teacherRole)}</Text>
                </View>
                <Pressable
                  onPress={() => void ctx.signOutTeacher()}
                  style={baseStyles.drawerLogoutButton}
                  accessibilityRole="button"
                  accessibilityLabel={t('Sign out')}>
                  <Icon {...commonIcons.logout} size={18} color="#CFE3E4" />
                </Pressable>
              </View>
            </View>
          </SafeAreaView>
          <Pressable style={baseStyles.drawerBackdrop} onPress={() => ctx.setMenuOpen(false)} accessibilityLabel={t('Close menu')} />
        </View>
      </Modal>
    </SafeAreaView>
  );
}

export default TeacherScreen;

const baseStyles = StyleSheet.create({
  safeArea: { flex: 1 },
  flex: { flex: 1 },
  header: {
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.10)',
  },
  headerIconButton: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.10)',
  },
  headerAvatarButton: { borderRadius: 16, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.28)' },
  headerBadge: {
    position: 'absolute',
    top: 3,
    right: 3,
    minWidth: 15,
    height: 15,
    borderRadius: 8,
    backgroundColor: '#F4B942',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  headerBadgeText: { color: '#0D1628', fontSize: 9, fontWeight: '800' },
  headerLangText: { color: '#D6DCE8', fontSize: 11, fontWeight: '700', letterSpacing: 0.4 },
  headerLogoWrap: { width: 36, height: 36, borderRadius: 10, overflow: 'hidden', backgroundColor: '#142036' },
  headerLogo: { width: '100%', height: '100%' },
  headerTitle: { flex: 1, minWidth: 0, marginLeft: 2 },
  headerSchool: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '700' },
  headerSection: { color: '#F4B942', fontSize: 11, fontWeight: '600', marginTop: 1 },
  scroll: { flex: 1 },
  content: { width: '100%', maxWidth: 1024, alignSelf: 'center', padding: 16, paddingBottom: 44, gap: 14 },

  drawerOverlay: { flex: 1, flexDirection: 'row' },
  drawerBackdrop: { flex: 1, backgroundColor: 'rgba(7, 12, 22, 0.45)' },
  drawer: {
    width: '80%',
    maxWidth: 300,
    backgroundColor: '#0F5257',
    borderRightWidth: 1,
    borderRightColor: 'rgba(255,255,255,0.12)',
  },
  drawerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 18,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.12)',
  },
  drawerLogoWrap: { width: 40, height: 40, borderRadius: 12, overflow: 'hidden', backgroundColor: '#142036' },
  drawerLogo: { width: '100%', height: '100%' },
  drawerSchool: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  drawerRole: { color: '#CFE3E4', fontSize: 12, fontWeight: '500', marginTop: 1 },
  drawerClose: { width: 32, height: 32, borderRadius: 9, backgroundColor: 'rgba(255,255,255,0.10)', alignItems: 'center', justifyContent: 'center' },
  drawerNav: { flex: 1, paddingHorizontal: 12, paddingTop: 12, paddingBottom: 8 },
  drawerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 10,
    borderLeftWidth: 3,
    borderLeftColor: 'transparent',
    paddingHorizontal: 12,
    paddingVertical: 11,
    marginBottom: 3,
  },
  drawerItemActive: {
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderLeftColor: '#F4B942',
  },
  drawerItemText: { flex: 1, color: '#CFE3E4', fontSize: 14, fontWeight: '500' },
  drawerItemTextActive: { color: '#FFFFFF', fontWeight: '600' },
  drawerFooter: { borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.12)', paddingHorizontal: 14, paddingVertical: 14 },
  drawerProfile: { flexDirection: 'row', alignItems: 'center', gap: 11, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.14)', paddingHorizontal: 12, paddingVertical: 11 },
  drawerUser: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '600' },
  drawerEmail: { color: '#CFE3E4', fontSize: 11.5, marginTop: 1 },
  drawerLogoutButton: { width: 34, height: 34, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.08)' },
});
