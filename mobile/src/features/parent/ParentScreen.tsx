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
import {
  Avatar,
  Chips,
  Icon,
} from '@/components/student/ui';

import { childName } from './shared';
import { localizedNavigation, useParentT } from './i18n';
import { useLanguage } from '@/contexts/language';
import { useParentSection } from './useParentSection';
import { SectionBody } from './sections';
import { commonIcons, sectionIcons } from './icons';

// The web app redirects /parent/payments to the dashboard — mirror that here.
const sectionAliases: Record<string, string> = {
  payments: 'dashboard',
};

function NoticeBanner({ notice, onDismiss }: { notice: { text: string; tone: 'success' | 'error' | 'info' }; onDismiss: () => void }) {
  const { colors } = useStudentTheme();
  const t = useParentT();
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
      <Text style={{ flex: 1, color: colors.text, fontSize: 12.5, lineHeight: 18 }}>{notice.text}</Text>
      <Pressable onPress={onDismiss} hitSlop={8} accessibilityLabel={t.layout.dismissNotification}>
        <Icon {...commonIcons.close} size={15} color={colors.muted} />
      </Pressable>
    </View>
  );
}

function ParentScreen({ section: sectionProp, children }: { section?: string; children?: ReactNode }) {
  const { section: rawSection } = useLocalSearchParams<{ section: string }>();
  const requested = sectionProp || (Array.isArray(rawSection) ? rawSection[0] : rawSection || 'dashboard');
  const section = sectionAliases[requested] || requested;
  const ctx = useParentSection(section);
  const { colors, mode, toggleTheme } = useStudentTheme();
  const { language, toggleLanguage } = useLanguage();
  const t = useParentT();

  const parentName = ctx.profile?.full_name || ctx.profile?.name || t.common.parent;
  const parentRole = ctx.profile?.relationship || t.common.guardian;
  const unreadNotifications =
    section === 'notifications' || section === 'dashboard'
      ? ctx.records.filter((item) => !item.read && !item.is_read)
      : [];

  const childOptions = ctx.children.map((child) => ({
    id: child.student_id,
    label: `${childName(child)}${child.class_name ? ` · ${child.class_name}` : ''}`,
  }));

  const body: ReactNode = children ?? (
    ctx.loading ? (
      <View style={{ alignItems: 'center', paddingVertical: 60 }}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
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
          accessibilityLabel={t.layout.openMenu}
          onPress={() => ctx.setMenuOpen(true)}
          style={baseStyles.headerIconButton}>
          <Icon {...commonIcons.menu} size={19} color="#FFFFFF" />
        </Pressable>
        <View style={baseStyles.headerLogoWrap}>
          <Image source={require('../../../assets/images/school-logo.jpg')} contentFit="cover" style={baseStyles.headerLogo} />
        </View>
        <View style={baseStyles.headerTitle}>
          <Text numberOfLines={1} style={baseStyles.headerSchool}>
            {language === 'am' ? t.layout.schoolNameAm : t.layout.schoolName}
          </Text>
          <Text numberOfLines={1} style={baseStyles.headerSection}>{ctx.sectionInfo.title}</Text>
        </View>
        <Pressable
          onPress={() => ctx.navigate('notifications')}
          accessibilityRole="button"
          accessibilityLabel={t.layout.notifications}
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
          accessibilityLabel={language === 'en' ? 'Switch to Amharic' : 'Switch to English'}
          style={baseStyles.headerIconButton}>
          <Text style={baseStyles.headerLangText}>{language === 'en' ? 'EN' : 'አማ'}</Text>
        </Pressable>
        <Pressable
          onPress={toggleTheme}
          accessibilityRole="button"
          accessibilityLabel={mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          style={baseStyles.headerIconButton}>
          <Icon {...(mode === 'dark' ? commonIcons.sun : commonIcons.moon)} size={17} color="#D6DCE8" />
        </Pressable>
        <Pressable
          onPress={() => ctx.navigate('profile')}
          accessibilityRole="button"
          accessibilityLabel={t.layout.openProfile}
          style={baseStyles.headerAvatarButton}>
          <Avatar name={parentName} size={30} />
        </Pressable>
      </View>

      <ScrollView
        style={baseStyles.scroll}
        contentContainerStyle={baseStyles.content}
        refreshControl={
          <RefreshControl refreshing={ctx.refreshing} onRefresh={ctx.refresh} tintColor={colors.primary} colors={[colors.primary]} />
        }>
        {ctx.notice ? <NoticeBanner notice={ctx.notice} onDismiss={() => ctx.setNotice(null)} /> : null}

        {childOptions.length > 1 ? (
          <Chips
            options={childOptions}
            selected={ctx.selectedChildId ?? ''}
            onSelect={(id) => ctx.setSelectedChildId(Number(id))}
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
                <Text numberOfLines={1} style={baseStyles.drawerSchool}>
                  {language === 'am' ? t.layout.schoolNameAm : t.layout.schoolName}
                </Text>
                <Text numberOfLines={1} style={baseStyles.drawerRole}>{t.layout.parentPortal}</Text>
              </View>
              <Pressable onPress={() => ctx.setMenuOpen(false)} style={baseStyles.drawerClose} accessibilityLabel={t.layout.closeMenu}>
                <Icon {...commonIcons.close} size={17} color="#CFE3E4" />
              </Pressable>
            </View>

            {ctx.selectedChild ? (
              <View style={baseStyles.childCardWrap}>
                <View style={baseStyles.childCard}>
                  <Avatar name={childName(ctx.selectedChild)} size={36} />
                  <View style={baseStyles.flex}>
                    <Text numberOfLines={1} style={baseStyles.drawerUser}>{childName(ctx.selectedChild)}</Text>
                    <Text numberOfLines={1} style={baseStyles.childMeta}>
                      {[ctx.selectedChild.class_name, ctx.selectedChild.school_name].filter(Boolean).join(' · ') || t.common.student}
                    </Text>
                  </View>
                </View>
              </View>
            ) : null}

            <ScrollView style={baseStyles.drawerNav} showsVerticalScrollIndicator={false}>
              {localizedNavigation(t).map((item) => {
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
                    <Text style={[baseStyles.drawerItemText, active && baseStyles.drawerItemTextActive]}>{item.title}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <View style={baseStyles.drawerFooter}>
              <View style={baseStyles.drawerProfile}>
                <Avatar name={parentName} size={36} />
                <View style={baseStyles.flex}>
                  <Text numberOfLines={1} style={baseStyles.drawerUser}>{parentName}</Text>
                  <Text numberOfLines={1} style={baseStyles.drawerEmail}>{parentRole}</Text>
                </View>
                <Pressable
                  onPress={() => void ctx.signOutParent()}
                  style={baseStyles.drawerLogoutButton}
                  accessibilityRole="button"
                  accessibilityLabel={t.common.signOut}>
                  <Icon {...commonIcons.logout} size={18} color="#CFE3E4" />
                </Pressable>
              </View>
            </View>
          </SafeAreaView>
          <Pressable style={baseStyles.drawerBackdrop} onPress={() => ctx.setMenuOpen(false)} accessibilityLabel={t.layout.closeMenu} />
        </View>
      </Modal>
    </SafeAreaView>
  );
}

export default ParentScreen;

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
  headerLangText: { color: '#D6DCE8', fontSize: 11.5, fontWeight: '700' },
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
  childCardWrap: { paddingHorizontal: 14, paddingTop: 14, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.12)' },
  childCard: { flexDirection: 'row', alignItems: 'center', gap: 11, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.14)', padding: 11 },
  childMeta: { color: '#CFE3E4', fontSize: 11.5, marginTop: 1 },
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
