import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  useColorScheme,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTeacherSection } from '@/features/teacher/useTeacherSection';
import { navigation } from '@/features/teacher/shared';

import { teacherStyles as styles } from './styles';
import { TeacherSectionContent } from './TeacherSectionContent';

export function TeacherSectionScreen({ section }: { section: string }) {
  const ctx = useTeacherSection(section);
  const isDark = useColorScheme() === 'dark';
  const drawerColors = isDark
    ? {
        background: '#1E293B',
        border: '#334155',
        title: '#F1F5F9',
        text: '#CBD5E1',
        muted: '#94A3B8',
        activeBackground: '#134E4A',
        activeText: '#5EEAD4',
        avatarBackground: '#134E4A',
        buttonBackground: '#334155',
      }
    : {
        background: '#FFFFFF',
        border: '#E2E8F0',
        title: '#0F172A',
        text: '#475569',
        muted: '#64748B',
        activeBackground: '#F0FDFA',
        activeText: '#0F766E',
        avatarBackground: '#CCFBF1',
        buttonBackground: '#F1F5F9',
      };

  if (ctx.authLoading || ctx.loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.loading}>
          <ActivityIndicator size="large" color="#0F5257" />
          <Text style={styles.muted}>Loading teacher portal…</Text>
        </View>
      </SafeAreaView>
    );
  }
  if (!ctx.token) return null;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open teacher menu"
          onPress={() => ctx.setMenuOpen(true)}
          style={styles.menuButton}>
          <Text style={styles.menuIcon}>☰</Text>
        </Pressable>
        <Image source={require('../../../assets/images/school-logo.jpg')} contentFit="cover" style={styles.headerLogo} />
        <View style={styles.headerTitle}>
          <Text numberOfLines={1} style={styles.headerSchool}>Yekatit 25/67</Text>
          <Text numberOfLines={1} style={styles.headerSection}>{ctx.sectionInfo.title}</Text>
        </View>
        <Pressable onPress={ctx.refresh} accessibilityRole="button" accessibilityLabel="Refresh screen" style={styles.refreshButton}>
          <Text style={styles.refreshIcon}>↻</Text>
        </Pressable>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={ctx.refreshing} onRefresh={ctx.refresh} tintColor="#0F5257" />}>
        <View style={styles.pageHeading}>
          <Text style={styles.pageTitle}>{ctx.sectionInfo.title}</Text>
          <Text style={styles.pageDate}>{new Date().toLocaleDateString()}</Text>
        </View>
        {ctx.notice ? (
          <View style={[styles.notice, ctx.notice.tone === 'error' ? styles.noticeError : ctx.notice.tone === 'success' ? styles.noticeSuccess : styles.noticeInfo]}>
            <Text style={styles.noticeText}>{ctx.notice.text}</Text>
            <Pressable onPress={() => ctx.setNotice(null)}><Text style={styles.noticeClose}>×</Text></Pressable>
          </View>
        ) : null}
        <TeacherSectionContent ctx={ctx} />
      </ScrollView>

      <Modal visible={ctx.menuOpen} transparent animationType="fade" onRequestClose={() => ctx.setMenuOpen(false)}>
        <View style={styles.drawerOverlay}>
          <Pressable style={styles.drawerBackdrop} onPress={() => ctx.setMenuOpen(false)} accessibilityLabel="Close menu" />
          <SafeAreaView
            edges={['top', 'bottom']}
            style={[
              styles.drawer,
              { backgroundColor: drawerColors.background, borderRightColor: drawerColors.border },
            ]}>
            <View style={[styles.drawerBrand, { borderBottomColor: drawerColors.border }]}>
              <Image source={require('../../../assets/images/school-logo.jpg')} contentFit="cover" style={styles.drawerLogo} />
              <View style={styles.flex}>
                <Text style={[styles.drawerSchool, { color: drawerColors.title }]}>Yekatit 25/67</Text>
                <Text style={[styles.drawerRole, { color: drawerColors.activeText }]}>Teacher Panel</Text>
              </View>
              <Pressable onPress={() => ctx.setMenuOpen(false)} style={styles.drawerClose} accessibilityLabel="Close menu">
                <Text style={[styles.drawerCloseText, { color: drawerColors.muted }]}>×</Text>
              </Pressable>
            </View>
            <ScrollView style={styles.drawerNav} showsVerticalScrollIndicator={false}>
              {navigation.map((item) => (
                <Pressable
                  key={item.id}
                  onPress={() => ctx.navigate(item.id)}
                  style={[
                    styles.drawerItem,
                    ctx.section === item.id && { backgroundColor: drawerColors.activeBackground },
                  ]}>
                  <Text
                    style={[
                      styles.drawerItemIcon,
                      { color: ctx.section === item.id ? drawerColors.activeText : drawerColors.muted },
                    ]}>
                    {item.icon}
                  </Text>
                  <Text
                    style={[
                      styles.drawerItemText,
                      { color: ctx.section === item.id ? drawerColors.activeText : drawerColors.text },
                      ctx.section === item.id && styles.drawerItemTextActive,
                    ]}>
                    {item.title}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
            <View style={[styles.drawerFooter, { borderTopColor: drawerColors.border }]}>
              <View style={styles.drawerProfile}>
                <View style={[styles.drawerAvatar, { backgroundColor: drawerColors.avatarBackground }]}>
                  <Text style={[styles.drawerAvatarText, { color: drawerColors.activeText }]}>
                    {String(ctx.profile?.full_name || 'T').charAt(0).toUpperCase()}
                  </Text>
                </View>
                <View style={styles.flex}>
                  <Text numberOfLines={1} style={[styles.drawerUser, { color: drawerColors.title }]}>{ctx.profile?.full_name || 'Teacher'}</Text>
                  <Text numberOfLines={1} style={[styles.drawerEmail, { color: drawerColors.muted }]}>{ctx.profile?.department || ctx.profile?.email || 'TEACHER'}</Text>
                </View>
                <Pressable
                  onPress={() => void ctx.signOutTeacher()}
                  style={[styles.drawerLogoutButton, { backgroundColor: drawerColors.buttonBackground }]}
                  accessibilityRole="button"
                  accessibilityLabel="Sign out">
                  <Text style={styles.drawerLogoutIcon}>↪</Text>
                </Pressable>
              </View>
            </View>
          </SafeAreaView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
