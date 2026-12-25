import { useEffect, useState, type PropsWithChildren } from 'react';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import {
  Animated,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useParentAuth } from '@/contexts/parent-auth';
import { useStudentAuth } from '@/contexts/student-auth';
import { useTeacherAuth } from '@/contexts/teacher-auth';
import { API_BASE } from '@/lib/teacher-api';

const schoolImages = [
  require('../../assets/images/school-group-1.png'),
  require('../../assets/images/school-group-2.png'),
  require('../../assets/images/school-group-3.png'),
];

type Statistics = {
  total_students?: number;
  total_teachers?: number;
  total_classes?: number;
  total_departments?: number;
};

type SchoolInfo = {
  school_name?: string;
  school_name_amharic?: string;
  tagline?: string;
  mission?: string;
  vision?: string;
  established_date?: string;
  principal_name?: string;
  school_type?: string;
  grades_offered?: string[] | string;
  statistics?: Statistics;
};

type Program = {
  grade: string;
  description: string;
};

type ContactInfo = {
  school_name?: string;
  tagline?: string;
  address?: string;
  phone?: string;
  email?: string;
};

type ApiResponse<T> = { data?: T };

type ViewId = 'home' | 'about' | 'academics' | 'campus' | 'contact';

const defaultPrograms: Program[] = [
  {
    grade: 'Grade 9',
    description:
      'Strong foundation for secondary education, with emphasis on core academic subjects and study skills.',
  },
  {
    grade: 'Grade 10',
    description:
      'Development of deeper subject knowledge, critical thinking, and preparation for national academic requirements.',
  },
  {
    grade: 'Grade 11',
    description:
      'Advanced academic preparation and development of skills required for higher education and future careers.',
  },
  {
    grade: 'Grade 12',
    description:
      'Focused preparation for higher education, examinations, and transition into university or professional pathways.',
  },
];

const features: { icon: string; title: string; body: string }[] = [
  {
    icon: '✦',
    title: 'Expert Educators',
    body: 'Experienced, dedicated teachers who mentor every student toward their full potential.',
  },
  {
    icon: '✚',
    title: 'Modern Laboratories',
    body: 'Fully equipped science and computer labs for hands-on, practical learning.',
  },
  {
    icon: '◆',
    title: 'Rich Library',
    body: 'A growing collection of books, digital resources, and quiet study spaces.',
  },
  {
    icon: '✓',
    title: 'Safe Campus',
    body: 'A secure, disciplined environment where students learn and grow with confidence.',
  },
  {
    icon: '♥',
    title: 'Parent Partnership',
    body: 'Close collaboration between school and families for every child\u2019s success.',
  },
  {
    icon: '★',
    title: 'Holistic Development',
    body: 'Sports, arts, clubs, and values education alongside academic excellence.',
  },
];

const navLinks: { id: Exclude<ViewId, 'home'>; label: string }[] = [
  { id: 'about', label: 'About' },
  { id: 'academics', label: 'Academics' },
  { id: 'campus', label: 'Campus' },
  { id: 'contact', label: 'Contact' },
];

const drawerItems: { id: ViewId; label: string }[] = [
  { id: 'home', label: 'Home' },
  ...navLinks,
];

async function fetchPublic<T>(endpoint: string): Promise<T | null> {
  const response = await fetch(`${API_BASE}${endpoint}`);
  if (!response.ok) {
    throw new Error(`Request failed (${response.status}): ${endpoint}`);
  }
  const result = (await response.json()) as ApiResponse<T>;
  return result.data ?? null;
}

function FadeIn({
  children,
  delay = 0,
  style,
}: PropsWithChildren<{ delay?: number; style?: StyleProp<ViewStyle> }>) {
  const [opacity] = useState(() => new Animated.Value(0));
  const [translateY] = useState(() => new Animated.Value(18));

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 650,
        delay,
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 650,
        delay,
        useNativeDriver: true,
      }),
    ]).start();
  }, [delay, opacity, translateY]);

  return (
    <Animated.View
      style={[style, { opacity, transform: [{ translateY }] }]}>
      {children}
    </Animated.View>
  );
}

function FloatOrb({
  size,
  color,
  delay = 0,
  duration = 4600,
  style,
}: {
  size: number;
  color: string;
  delay?: number;
  duration?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const [y] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(y, { toValue: -16, duration: duration / 2, useNativeDriver: true }),
        Animated.timing(y, { toValue: 0, duration: duration / 2, useNativeDriver: true }),
      ]),
    );
    const timer = setTimeout(() => anim.start(), delay);
    return () => {
      clearTimeout(timer);
      anim.stop();
    };
  }, [delay, duration, y]);

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
        },
        { transform: [{ translateY: y }] },
        style,
      ]}
    />
  );
}

function SectionTitle({
  title,
  subtitle,
  colors,
}: {
  title: string;
  subtitle?: string;
  colors: Palette;
}) {
  return (
    <View style={styles.sectionTitle}>
      <View style={[styles.sectionPill, { backgroundColor: colors.teal, borderColor: colors.border }]}>
        <Text style={[styles.sectionPillText, { color: colors.teal }]}>
          {title.split(' ').pop()}
        </Text>
      </View>
      <Text style={[styles.sectionHeading, { color: colors.text }]}>{title}</Text>
      {subtitle ? (
        <Text style={[styles.sectionSubtitle, { color: colors.muted }]}>{subtitle}</Text>
      ) : null}
      <View style={[styles.sectionAccent, { backgroundColor: colors.gold }]} />
    </View>
  );
}

function Section({
  id,
  colors,
  alt = false,
  children,
}: PropsWithChildren<{
  id: string;
  colors: Palette;
  alt?: boolean;
}>) {
  return (
    <View
      style={[
        styles.section,
        {
          backgroundColor: alt ? colors.surface : colors.background,
          borderTopWidth: alt ? StyleSheet.hairlineWidth : 0,
          borderTopColor: colors.border,
        },
      ]}>
      <View style={styles.sectionInner}>{children}</View>
    </View>
  );
}

type Palette = {
  background: string;
  surface: string;
  text: string;
  muted: string;
  border: string;
  teal: string;
  navy: string;
  gold: string;
  footer: string;
};

export default function LandingPage() {
  const router = useRouter();
  const { token: teacherToken } = useTeacherAuth();
  const { token: parentToken } = useParentAuth();
  const { token: studentToken } = useStudentAuth();
  const [darkMode, setDarkMode] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeView, setActiveView] = useState<ViewId>('home');
  const [schoolInfo, setSchoolInfo] = useState<SchoolInfo | null>(null);
  const [academicPrograms, setAcademicPrograms] = useState<Program[]>([]);
  const [contactInfo, setContactInfo] = useState<ContactInfo | null>(null);
  const colors: Palette = darkMode
    ? {
        background: '#16100B',
        surface: '#2A2018',
        text: '#F5EEE2',
        muted: '#C4B49B',
        border: '#4A3B2A',
        teal: '#F08A3C',
        navy: '#241A10',
        gold: '#F2B234',
        footer: '#100B07',
      }
    : {
        background: '#FAF6EF',
        surface: '#FFFFFF',
        text: '#231A10',
        muted: '#6E5F4C',
        border: '#EAE1D3',
        teal: '#D96A22',
        navy: '#2A1D12',
        gold: '#F0B429',
        footer: '#1C130C',
      };

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchPublic<SchoolInfo>('/public/school-info').catch((error: unknown) => {
        console.error('Unable to load public school information:', error);
        return null;
      }),
      fetchPublic<Program[]>('/public/academic-programs').catch((error: unknown) => {
        console.error('Unable to load public academic programs:', error);
        return null;
      }),
      fetchPublic<ContactInfo>('/public/contact-info').catch((error: unknown) => {
        console.error('Unable to load public contact information:', error);
        return null;
      }),
    ]).then(([school, programs, contact]) => {
      if (!active) return;
      setSchoolInfo(school);
      setAcademicPrograms(programs ?? []);
      setContactInfo(contact);
    });

    return () => {
      active = false;
    };
  }, []);

  const schoolName = schoolInfo?.school_name || 'Yekatit 25/67 Secondary School';
  const schoolNameAmharic = schoolInfo?.school_name_amharic || 'የካቲት 25/67 ትምህርት ቤት';
  const tagline =
    schoolInfo?.tagline || 'Building Knowledge. Inspiring Character. Shaping the Future.';
  const mission =
    schoolInfo?.mission ||
    'To provide quality education through effective teaching, modern learning approaches, strong ethical values, and meaningful collaboration between students, teachers, parents, and the wider community.';
  const programs = academicPrograms.length > 0 ? academicPrograms : defaultPrograms;
  const contactDetails = [
    {
      label: contactInfo?.school_name || schoolName,
      value:
        contactInfo?.tagline ||
        'Building Knowledge. Inspiring Character. Shaping the Future.',
    },
    { label: 'Address', value: contactInfo?.address || '[Official School Address]' },
    { label: 'Phone', value: contactInfo?.phone || '[Official Phone Number]' },
    ...(contactInfo?.email ? [{ label: 'Email', value: contactInfo.email }] : []),
  ];

  const stats = schoolInfo?.statistics
    ? [
        ['Students', schoolInfo.statistics.total_students],
        ['Teachers', schoolInfo.statistics.total_teachers],
        ['Classes', schoolInfo.statistics.total_classes],
        ['Departments', schoolInfo.statistics.total_departments],
      ]
    : null;

  const openLogin = () => {
    if (teacherToken) {
      router.push({ pathname: '/teacher/[section]', params: { section: 'dashboard' } });
    } else if (parentToken) {
      router.push({ pathname: '/parent/[section]', params: { section: 'dashboard' } });
    } else if (studentToken) {
      router.push({ pathname: '/student/[section]', params: { section: 'dashboard' } });
    } else {
      router.push('/login');
    }
  };

  const selectView = (view: ViewId) => {
    setActiveView(view);
    setMenuOpen(false);
  };

  return (
    <SafeAreaView
      edges={['top', 'bottom']}
      style={[styles.safeArea, { backgroundColor: colors.surface }]}>
      <View
        style={[
          styles.header,
          { backgroundColor: colors.surface, borderBottomColor: colors.border },
        ]}>
        <View style={styles.brand}>
          <Image
            source={require('../../assets/images/school-logo.jpg')}
            contentFit="cover"
            style={styles.logo}
            accessibilityLabel="Yekatit 25/67 School logo"
          />
          <View style={styles.brandCopy}>
            <Text numberOfLines={1} style={[styles.brandAmharic, { color: colors.navy }]}>
              የካቲት 25/67
            </Text>
            <Text numberOfLines={1} style={[styles.brandEnglish, { color: colors.muted }]}>
              Smart School Connect
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={openLogin}
            style={[styles.loginButton, { backgroundColor: colors.gold }]}>
            <Text style={[styles.loginButtonText, { color: colors.navy }]}>
              {teacherToken || parentToken || studentToken ? 'Dashboard' : 'Login'}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open navigation menu"
            accessibilityState={{ expanded: menuOpen }}
            onPress={() => setMenuOpen(true)}
            style={[styles.menuButton, { backgroundColor: colors.background }]}>
            <View style={[styles.menuLine, { backgroundColor: colors.text }]} />
            <View style={[styles.menuLine, { backgroundColor: colors.text }]} />
            <View style={[styles.menuLine, { backgroundColor: colors.text }]} />
          </Pressable>
        </View>
      </View>

      <Modal
        visible={menuOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuOpen(false)}>
        <View style={styles.drawerOverlay}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close navigation menu"
            onPress={() => setMenuOpen(false)}
            style={styles.drawerBackdrop}
          />
          <SafeAreaView
            edges={['top', 'bottom']}
            accessibilityViewIsModal
            style={[styles.drawerPanel, { borderRightColor: '#150C05' }]}>
            <LinearGradient
              colors={['#3A2412', '#1E1208']}
              start={{ x: 0, y: 0 }}
              end={{ x: 0, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
            <View style={styles.drawerHeader}>
              <Image
                source={require('../../assets/images/school-logo.jpg')}
                contentFit="cover"
                style={styles.drawerLogo}
                accessibilityLabel="Yekatit 25/67 School logo"
              />
              <View style={styles.drawerBrandCopy}>
                <Text style={[styles.brandAmharic, { color: '#FFFFFF' }]}>የካቲት 25/67</Text>
                <Text style={[styles.brandEnglish, { color: '#EFDDBE' }]}>
                  Smart School Connect
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close navigation menu"
                onPress={() => setMenuOpen(false)}
                style={styles.closeButton}>
                <Text style={[styles.closeButtonText, { color: '#FFFFFF' }]}>×</Text>
              </Pressable>
            </View>
            <View style={[styles.drawerDivider, { backgroundColor: 'rgba(255,255,255,0.16)' }]} />
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setMenuOpen(false);
                openLogin();
              }}
              style={[styles.drawerLoginButton, { backgroundColor: '#F0B429' }]}>
              <Text style={[styles.drawerLoginText, { color: '#2A1D12' }]}>
                {teacherToken || parentToken || studentToken ? 'Open your dashboard' : 'Login to your account'}
              </Text>
              <Text style={[styles.drawerLoginArrow, { color: '#2A1D12' }]}>›</Text>
            </Pressable>
            {drawerItems.map((item) => (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                accessibilityState={{ selected: activeView === item.id }}
                onPress={() => selectView(item.id)}
                style={({ pressed }) => [
                  styles.drawerLink,
                  activeView === item.id && styles.drawerLinkActive,
                  { backgroundColor: pressed ? 'rgba(255,255,255,0.12)' : undefined },
                ]}>
                <Text
                  style={[
                    styles.drawerLinkText,
                    { color: activeView === item.id ? '#F0B429' : '#EFDDBE' },
                  ]}>
                  {item.label}
                </Text>
                <Text style={[styles.drawerLinkArrow, { color: '#F0B429' }]}>›</Text>
              </Pressable>
            ))}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={darkMode ? 'Turn light mode on' : 'Turn dark mode on'}
              onPress={() => setDarkMode((value) => !value)}
              style={[styles.themeButton, { borderColor: 'rgba(255,255,255,0.16)' }]}>
              <Text style={[styles.themeButtonText, { color: '#EFDDBE' }]}>
                {darkMode ? '☼  Light appearance' : '☾  Dark appearance'}
              </Text>
            </Pressable>
          </SafeAreaView>
        </View>
      </Modal>

      {/* Main screen: hero only on home, selected section otherwise */}
      <View style={[styles.mainArea, { backgroundColor: colors.background }]}>
        {activeView === 'home' ? (
          <LinearGradient
            colors={['#1F130B', '#3A1D0D', '#7A3A10']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.heroScreen}>
            <FloatOrb size={190} color="rgba(190, 80, 25, 0.6)" style={{ top: -70, right: -60 }} />
            <FloatOrb
              size={150}
              color="rgba(240, 180, 60, 0.16)"
              delay={500}
              duration={5400}
              style={{ bottom: 140, left: -70 }}
            />
            <FloatOrb
              size={90}
              color="rgba(255, 255, 255, 0.08)"
              delay={900}
              duration={3800}
              style={{ top: '38%', right: 24 }}
            />
            <View style={styles.heroCircleTop} />
            <View style={styles.heroCircleBottom} />
            <View style={styles.heroRing} />
            <View style={styles.heroGoldBar} />

            <FadeIn delay={0}>
              <View style={styles.heroEyebrow}>
                <View style={styles.heroEyebrowDot} />
                <Text style={styles.heroEyebrowText}>
                  {schoolInfo?.established_date
                    ? `EST. ${new Date(schoolInfo.established_date).getFullYear()} · `
                    : ''}
                  ADMISSIONS OPEN
                </Text>
              </View>
            </FadeIn>

            <FadeIn delay={120}>
              <Text style={styles.heroAmharic}>{schoolNameAmharic}</Text>
              <Text style={styles.heroTitle}>{schoolName}</Text>
            </FadeIn>

            <FadeIn delay={220}>
              <View style={styles.heroGlass}>
                <Text style={styles.heroWelcome}>Welcome to Smart School Connect</Text>
                <Text style={styles.heroDesc} numberOfLines={3}>
                  {tagline}
                </Text>
              </View>
            </FadeIn>

            <FadeIn delay={300}>
              <Image
                source={require('../../assets/images/school-building.png')}
                contentFit="cover"
                style={styles.heroImage}
                accessibilityLabel="Yekatit 25/67 Secondary School building"
              />
            </FadeIn>

            <FadeIn delay={380}>
              <View style={styles.heroActions}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => selectView('contact')}
                  style={[styles.primaryButton, { backgroundColor: colors.gold }]}>
                  <Text style={[styles.primaryButtonText, { color: colors.navy }]}>
                    Apply Now  ›
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => selectView('about')}
                  style={[styles.secondaryButton, { borderColor: 'rgba(255,255,255,0.4)' }]}>
                  <Text style={[styles.secondaryButtonText, { color: '#FFFFFF' }]}>
                    Learn More
                  </Text>
                </Pressable>
              </View>
            </FadeIn>

            {stats ? (
              <FadeIn delay={460}>
                <View style={styles.heroStats}>
                  {stats.map(([label, value]) => (
                    <View key={String(label)} style={styles.heroStat}>
                      <Text style={styles.heroStatValue}>{value ?? '—'}</Text>
                      <Text style={styles.heroStatLabel}>{label}</Text>
                    </View>
                  ))}
                </View>
              </FadeIn>
            ) : null}
          </LinearGradient>
        ) : (
          <ScrollView
            style={styles.scrollView}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}>
            <View style={styles.content}>
              {activeView === 'about' && (
                <>
                  <Section id="features" colors={colors}>
                    <SectionTitle
                      title="Why Choose Us"
                      subtitle="Everything your child needs to thrive — under one roof."
                      colors={colors}
                    />
                    <View style={styles.featureGrid}>
                      {features.map((feature, index) => (
                        <FadeIn key={feature.title} delay={index * 70} style={styles.featureCell}>
                          <View
                            style={[
                              styles.featureCard,
                              { backgroundColor: colors.surface, borderColor: colors.border },
                            ]}>
                            <View style={[styles.featureIcon, { backgroundColor: colors.teal }]}>
                              <Text style={styles.featureIconText}>{feature.icon}</Text>
                            </View>
                            <Text style={[styles.featureTitle, { color: colors.text }]}>
                              {feature.title}
                            </Text>
                            <Text style={[styles.featureBody, { color: colors.muted }]}>
                              {feature.body}
                            </Text>
                          </View>
                        </FadeIn>
                      ))}
                    </View>
                  </Section>

                  {stats ? (
                    <View style={[styles.statsBand, { backgroundColor: colors.navy }]}>
                      {stats.map(([label, value]) => (
                        <View key={String(label)} style={styles.statsBandItem}>
                          <Text style={[styles.statsBandValue, { color: colors.gold }]}>
                            {value ?? '—'}
                          </Text>
                          <Text style={styles.statsBandLabel}>{label}</Text>
                        </View>
                      ))}
                    </View>
                  ) : null}

                  <Section id="about" colors={colors} alt>
                    <SectionTitle
                      title={`About ${schoolName}`}
                      subtitle="Providing quality education in a safe, inclusive, and student-centered environment."
                      colors={colors}
                    />
                    <FadeIn>
                      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                        <View style={[styles.cardIcon, { backgroundColor: colors.teal }]}>
                          <Text style={styles.cardIconText}>★</Text>
                        </View>
                        <Text style={[styles.cardTitle, { color: colors.text }]}>Our Mission</Text>
                        <Text style={[styles.bodyText, { color: colors.muted }]}>{mission}</Text>
                      </View>
                    </FadeIn>
                    <Image
                      source={schoolImages[1]}
                      contentFit="cover"
                      style={styles.featureImage}
                      accessibilityLabel="Yekatit 25/67 School students"
                    />
                    {schoolInfo?.vision ? (
                      <FadeIn delay={100}>
                        <View
                          style={[
                            styles.card,
                            { backgroundColor: colors.teal, borderColor: 'transparent' },
                          ]}>
                          <View style={[styles.cardIcon, { backgroundColor: colors.gold }]}>
                            <Text style={[styles.cardIconText, { color: colors.navy }]}>✦</Text>
                          </View>
                          <Text style={[styles.cardTitle, { color: '#FFFFFF' }]}>Our Vision</Text>
                          <Text style={[styles.bodyText, { color: 'rgba(255,255,255,0.85)' }]}>
                            {schoolInfo.vision}
                          </Text>
                        </View>
                      </FadeIn>
                    ) : null}
                    <View style={styles.detailsGrid}>
                      {schoolInfo?.established_date ? (
                        <DetailCard
                          label="Established"
                          value={new Date(schoolInfo.established_date).getFullYear().toString()}
                          colors={colors}
                        />
                      ) : null}
                      {schoolInfo?.school_type ? (
                        <DetailCard label="School Type" value={schoolInfo.school_type} colors={colors} />
                      ) : null}
                      {schoolInfo?.grades_offered ? (
                        <DetailCard
                          label="Grades Offered"
                          value={
                            Array.isArray(schoolInfo.grades_offered)
                              ? schoolInfo.grades_offered.map((grade) => `Grade ${grade}`).join(', ')
                              : `Grade ${schoolInfo.grades_offered}`
                          }
                          colors={colors}
                        />
                      ) : null}
                      {schoolInfo?.principal_name ? (
                        <DetailCard label="Principal" value={schoolInfo.principal_name} colors={colors} />
                      ) : null}
                    </View>
                  </Section>
                </>
              )}

              {activeView === 'academics' && (
                <Section id="academics" colors={colors}>
                  <SectionTitle
                    title="Academic Programs"
                    subtitle="Comprehensive education from Grade 9 through Grade 12."
                    colors={colors}
                  />
                  {programs.map((program, index) => (
                    <FadeIn key={`${program.grade}-${index}`} delay={index * 80}>
                      <View
                        style={[
                          styles.programCard,
                          { backgroundColor: colors.surface, borderColor: colors.border },
                        ]}>
                        <View>
                          <Image
                            source={schoolImages[index % schoolImages.length]}
                            contentFit="cover"
                            style={styles.programImage}
                            accessibilityLabel={`${program.grade} students`}
                          />
                          <View style={[styles.programBadge, { backgroundColor: colors.gold }]}>
                            <Text style={[styles.programBadgeText, { color: colors.navy }]}>
                              {program.grade.replace('Grade ', 'G')}
                            </Text>
                          </View>
                        </View>
                        <View style={styles.programCopy}>
                          <View
                            style={[
                              styles.programIcon,
                              { backgroundColor: index % 2 === 0 ? colors.navy : colors.teal },
                            ]}>
                            <Text style={styles.cardIconText}>✦</Text>
                          </View>
                          <Text style={[styles.cardTitle, { color: colors.text }]}>{program.grade}</Text>
                          <Text style={[styles.bodyText, { color: colors.muted }]}>
                            {program.description}
                          </Text>
                        </View>
                      </View>
                    </FadeIn>
                  ))}
                </Section>
              )}

              {activeView === 'campus' && (
                <Section id="campus" colors={colors} alt>
                  <SectionTitle
                    title="Our Campus"
                    subtitle="A modern learning environment designed for student success."
                    colors={colors}
                  />
                  <View style={styles.campusImageWrap}>
                    <Image
                      source={schoolImages[2]}
                      contentFit="cover"
                      style={styles.featureImage}
                      accessibilityLabel="Yekatit 25/67 School students"
                    />
                    <View
                      style={[
                        styles.campusBadge,
                        { backgroundColor: colors.surface, borderColor: colors.border },
                      ]}>
                      <View style={[styles.programIcon, { backgroundColor: colors.teal }]}>
                        <Text style={styles.cardIconText}>✦</Text>
                      </View>
                      <View>
                        <Text style={[styles.cardTitle, { color: colors.text, marginBottom: 0 }]}>
                          Smart Learning
                        </Text>
                        <Text style={[styles.bodyText, { color: colors.muted, fontSize: 12 }]}>
                          Modern facilities
                        </Text>
                      </View>
                    </View>
                  </View>
                  {[
                    {
                      title: 'Modern Facilities',
                      body: 'Well-equipped classrooms, science laboratories, library, and computer labs to support comprehensive learning.',
                    },
                    {
                      title: 'Safe Environment',
                      body: 'A safe, secure, and conducive learning environment where students can thrive academically and socially.',
                    },
                    {
                      title: 'Green Spaces',
                      body: 'Beautiful outdoor spaces and recreational areas for students to relax, socialize, and engage in physical activities.',
                    },
                  ].map((item) => (
                    <View
                      key={item.title}
                      style={[
                        styles.card,
                        styles.checkCard,
                        { backgroundColor: colors.surface, borderColor: colors.border },
                      ]}>
                      <View style={[styles.checkBadge, { backgroundColor: colors.gold }]}>
                        <Text style={[styles.checkBadgeText, { color: colors.navy }]}>✓</Text>
                      </View>
                      <View style={styles.contactCopy}>
                        <Text style={[styles.cardTitle, { color: colors.text }]}>{item.title}</Text>
                        <Text style={[styles.bodyText, { color: colors.muted }]}>{item.body}</Text>
                      </View>
                    </View>
                  ))}
                </Section>
              )}

              {activeView === 'contact' && (
                <>
                  <View style={[styles.ctaCard, { backgroundColor: colors.navy }]}>
                    <View style={styles.ctaBand}>
                    <FloatOrb
                      size={150}
                      color="rgba(240, 180, 60, 0.14)"
                      style={{ top: -60, right: -50 }}
                    />
                    <FloatOrb
                      size={120}
                      color="rgba(255, 255, 255, 0.07)"
                      delay={250}
                      duration={5000}
                      style={{ bottom: -60, left: -45 }}
                    />
                    <FadeIn>
                      <Text style={styles.ctaTitle}>Ready to Join Our School Community?</Text>
                      <Text style={styles.ctaBody}>
                        Admissions are open. Contact us today to learn more about our programs, schedule a
                        campus visit, or begin the enrollment process.
                      </Text>
                      <View style={styles.ctaActions}>
                        <Pressable
                          accessibilityRole="button"
                          style={[styles.primaryButton, styles.ctaButton, { backgroundColor: colors.gold }]}>
                          <Text style={[styles.primaryButtonText, { color: colors.navy }]}>
                            Contact Admissions  ›
                          </Text>
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          onPress={openLogin}
                          style={[styles.secondaryButton, styles.ctaButton, { borderColor: 'rgba(255,255,255,0.35)' }]}>
                          <Text style={[styles.secondaryButtonText, { color: '#FFFFFF' }]}>
                            Staff & Student Login
                          </Text>
                        </Pressable>
                      </View>
                    </FadeIn>
                    </View>
                  </View>

                  <Section id="contact" colors={colors}>
                    <SectionTitle
                      title="Get in Touch"
                      subtitle="Reach out with any questions or to schedule a visit."
                      colors={colors}
                    />
                    <Image
                      source={schoolImages[0]}
                      contentFit="cover"
                      style={styles.featureImage}
                      accessibilityLabel="Yekatit 25/67 School students"
                    />
                    {contactDetails.map((detail) => (
                      <View
                        key={detail.label}
                        style={[
                          styles.contactCard,
                          { backgroundColor: colors.surface, borderColor: colors.border },
                        ]}>
                        <View style={[styles.contactIcon, { backgroundColor: colors.teal }]}>
                          <Text style={styles.contactIconText}>
                            {detail.label === 'Phone' ? '☎' : detail.label === 'Email' ? '@' : '•'}
                          </Text>
                        </View>
                        <View style={styles.contactCopy}>
                          <Text style={[styles.cardTitle, { color: colors.text }]}>{detail.label}</Text>
                          <Text style={[styles.bodyText, { color: colors.muted }]}>{detail.value}</Text>
                        </View>
                      </View>
                    ))}
                  </Section>
                </>
              )}
            </View>

            <View
              style={[
                styles.footer,
                { backgroundColor: colors.footer, borderTopWidth: 3, borderTopColor: colors.gold },
              ]}>
              <Image
                source={require('../../assets/images/school-logo.jpg')}
                contentFit="cover"
                style={styles.footerLogo}
                accessibilityLabel="School logo"
              />
              <Text style={styles.footerSchoolName}>{schoolName}</Text>
              <Text style={styles.footerCaption}>
                Building Knowledge. Inspiring Character. Shaping the Future.
              </Text>
              <View style={styles.footerLinks}>
                {navLinks.map((link) => (
                  <Pressable key={link.id} onPress={() => selectView(link.id)}>
                    <Text style={styles.footerLink}>{link.label}</Text>
                  </Pressable>
                ))}
                <Pressable onPress={() => selectView('home')}>
                  <Text style={styles.footerLink}>Home</Text>
                </Pressable>
              </View>
              {contactInfo?.phone ? (
                <Text style={styles.footerContact}>☎ {contactInfo.phone}</Text>
              ) : null}
              <Text style={styles.footerCopyright}>
                © {new Date().getFullYear()} {schoolName}. All rights reserved.
              </Text>
            </View>
          </ScrollView>
        )}
      </View>
    </SafeAreaView>
  );
}

function DetailCard({
  label,
  value,
  colors,
}: {
  label: string;
  value: string;
  colors: Palette;
}) {
  return (
    <View
      style={[
        styles.detailCard,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}>
      <Text style={[styles.detailLabel, { color: colors.muted }]}>{label}</Text>
      <Text style={[styles.detailValue, { color: colors.text }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  header: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 8,
    shadowColor: '#1A0F08',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  brand: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  logo: {
    width: 44,
    height: 44,
    borderRadius: 10,
  },
  brandCopy: {
    flex: 1,
    minWidth: 0,
  },
  brandAmharic: {
    fontSize: 17,
    fontWeight: '700',
  },
  brandEnglish: {
    fontSize: 10,
    marginTop: 2,
  },
  loginButton: {
    minHeight: 40,
    borderRadius: 999,
    backgroundColor: '#8A3B12',
    paddingHorizontal: 15,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#1A0F08',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 3,
  },
  loginButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  menuButton: {
    width: 42,
    height: 42,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  menuLine: {
    width: 20,
    height: 2,
    borderRadius: 1,
  },
  drawerOverlay: {
    flex: 1,
  },
  drawerBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.48)',
  },
  drawerPanel: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: '84%',
    maxWidth: 320,
    paddingHorizontal: 20,
    borderRightWidth: StyleSheet.hairlineWidth,
  },
  drawerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 18,
  },
  drawerLogo: {
    width: 44,
    height: 44,
    borderRadius: 10,
  },
  drawerBrandCopy: {
    flex: 1,
  },
  closeButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeButtonText: {
    fontSize: 28,
    lineHeight: 32,
  },
  drawerDivider: {
    height: StyleSheet.hairlineWidth,
    marginBottom: 14,
  },
  drawerLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 16,
    marginBottom: 4,
  },
  drawerLinkActive: {
    backgroundColor: 'rgba(240, 180, 60, 0.18)',
  },
  drawerLinkText: {
    fontSize: 16,
    fontWeight: '600',
  },
  drawerLinkArrow: {
    fontSize: 24,
  },
  drawerLoginButton: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: '#8A3B12',
    marginBottom: 14,
  },
  drawerLoginText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  drawerLoginArrow: {
    color: '#FFFFFF',
    fontSize: 23,
  },
  themeButton: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: 16,
  },
  themeButtonText: {
    fontSize: 14,
    fontWeight: '600',
  },
  mainArea: {
    flex: 1,
  },
  heroScreen: {
    flex: 1,
    paddingHorizontal: 22,
    paddingTop: 10,
    paddingBottom: 18,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  heroCircleTop: {
    position: 'absolute',
    top: -110,
    right: -90,
    width: 300,
    height: 300,
    borderRadius: 150,
    backgroundColor: 'rgba(190, 80, 25, 0.55)',
  },
  heroCircleBottom: {
    position: 'absolute',
    bottom: -140,
    left: -110,
    width: 340,
    height: 340,
    borderRadius: 170,
    backgroundColor: 'rgba(240, 180, 60, 0.12)',
  },
  heroRing: {
    position: 'absolute',
    top: 90,
    right: 40,
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  heroDotGrid: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingTop: 140,
    paddingHorizontal: 30,
    opacity: 0.5,
  },
  heroDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.14)',
    margin: 14,
  },
  heroGoldBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 6,
    height: '100%',
    backgroundColor: '#F0B429',
    opacity: 0.85,
  },
  heroEyebrow: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginBottom: 18,
  },
  heroEyebrowDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#F0B429',
  },
  heroEyebrowText: {
    color: '#FFFFFF',
    fontSize: 10,
    letterSpacing: 1.4,
    fontWeight: '700',
  },
  heroAmharic: {
    color: '#FFFFFF',
    fontSize: 30,
    fontWeight: '800',
    lineHeight: 38,
    textShadowColor: 'rgba(0,0,0,0.4)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 8,
  },
  heroTitle: {
    color: '#F0B429',
    fontSize: 26,
    fontWeight: '800',
    lineHeight: 32,
    marginTop: 4,
    textShadowColor: 'rgba(0,0,0,0.4)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 8,
  },
  heroGlass: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginTop: 12,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 4,
  },
  heroWelcome: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
    textShadowColor: 'rgba(0,0,0,0.4)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 6,
  },
  heroDesc: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 13,
    lineHeight: 19,
    marginTop: 4,
  },
  heroImage: {
    width: '100%',
    height: 150,
    borderRadius: 18,
    marginTop: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  heroActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  primaryButton: {
    flex: 1,
    minHeight: 48,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 8,
    elevation: 6,
  },
  primaryButtonText: {
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
  secondaryButton: {
    flex: 1,
    minHeight: 48,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  secondaryButtonText: {
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
  heroStats: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 16,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    borderRadius: 16,
    padding: 12,
  },
  heroStat: {
    minWidth: 60,
    flexGrow: 1,
    alignItems: 'center',
  },
  heroStatValue: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '800',
  },
  heroStatLabel: {
    color: 'rgba(255,255,255,0.65)',
    fontSize: 9,
    fontWeight: '600',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    marginTop: 2,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    alignItems: 'center',
  },
  content: {
    width: '100%',
    maxWidth: 900,
  },
  statsBand: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 22,
    paddingHorizontal: 24,
    borderTopWidth: 3,
    borderTopColor: '#F0B429',
  },
  statsBandItem: {
    alignItems: 'center',
    minWidth: '22%',
    flexGrow: 1,
  },
  statsBandValue: {
    fontSize: 26,
    fontWeight: '800',
  },
  statsBandLabel: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginTop: 4,
  },
  section: {
    width: '100%',
    paddingHorizontal: 20,
    paddingVertical: 40,
  },
  sectionInner: {
    width: '100%',
  },
  sectionTitle: {
    alignItems: 'center',
    marginBottom: 26,
  },
  sectionPill: {
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 4,
    marginBottom: 12,
    backgroundColor: 'rgba(190,80,25,0.08)',
  },
  sectionPillText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.4,
    textTransform: 'uppercase',
  },
  sectionHeading: {
    fontSize: 26,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 10,
  },
  sectionSubtitle: {
    fontSize: 15,
    lineHeight: 23,
    textAlign: 'center',
  },
  sectionAccent: {
    width: 44,
    height: 3,
    borderRadius: 2,
    marginTop: 12,
  },
  featureGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  featureCell: {
    width: '47%',
    flexGrow: 1,
  },
  featureCard: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 18,
    minHeight: 160,
    shadowColor: '#1A0F08',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.07,
    shadowRadius: 14,
    elevation: 2,
  },
  featureIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  featureIconText: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '700',
  },
  featureTitle: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '700',
    marginBottom: 6,
  },
  featureBody: {
    fontSize: 12,
    lineHeight: 18,
  },
  card: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 22,
    marginBottom: 16,
    shadowColor: '#1A0F08',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.07,
    shadowRadius: 14,
    elevation: 2,
  },
  checkCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
  },
  checkBadge: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  checkBadgeText: {
    fontSize: 20,
    fontWeight: '800',
  },
  campusImageWrap: {
    marginBottom: 18,
  },
  campusBadge: {
    position: 'absolute',
    bottom: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 16,
    padding: 12,
    maxWidth: '78%',
    shadowColor: '#1A0F08',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
    elevation: 5,
  },
  cardIcon: {
    width: 48,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  cardIconText: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '700',
  },
  cardTitle: {
    fontSize: 18,
    lineHeight: 25,
    fontWeight: '700',
    marginBottom: 8,
  },
  bodyText: {
    fontSize: 14,
    lineHeight: 22,
  },
  featureImage: {
    width: '100%',
    height: 240,
    borderRadius: 20,
    marginBottom: 18,
  },
  detailsGrid: {
    gap: 12,
    marginTop: 4,
  },
  detailCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 18,
    shadowColor: '#1A0F08',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
  },
  detailLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 6,
  },
  detailValue: {
    fontSize: 17,
    lineHeight: 24,
    fontWeight: '700',
  },
  programCard: {
    overflow: 'hidden',
    borderRadius: 18,
    borderWidth: 1,
    marginBottom: 18,
  },
  programImage: {
    width: '100%',
    height: 180,
  },
  programBadge: {
    position: 'absolute',
    top: 14,
    left: 14,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 4,
  },
  programBadgeText: {
    fontSize: 13,
    fontWeight: '800',
  },
  programCopy: {
    padding: 20,
  },
  programIcon: {
    width: 46,
    height: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  ctaCard: {
    marginHorizontal: 18,
    marginTop: 6,
    borderRadius: 20,
    shadowColor: '#1A0F08',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 5,
  },
  ctaBand: {
    flex: 1,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(240, 180, 60, 0.35)',
    paddingHorizontal: 24,
    paddingVertical: 36,
    alignItems: 'center',
    overflow: 'hidden',
  },
  ctaTitle: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 12,
  },
  ctaBody: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 14,
    lineHeight: 22,
    textAlign: 'center',
    marginBottom: 24,
    maxWidth: 460,
  },
  ctaActions: {
    width: '100%',
    gap: 10,
  },
  ctaButton: {
    width: '100%',
    flex: 0,
  },
  contactCard: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
    marginBottom: 12,
    shadowColor: '#1A0F08',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
  },
  contactIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contactIconText: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '700',
  },
  contactCopy: {
    flex: 1,
  },
  footer: {
    width: '100%',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 36,
  },
  footerLogo: {
    width: 48,
    height: 48,
    borderRadius: 12,
    marginBottom: 12,
  },
  footerSchoolName: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  footerCaption: {
    color: '#BFAE93',
    fontSize: 12,
    marginTop: 4,
    textAlign: 'center',
    paddingHorizontal: 20,
  },
  footerLinks: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 18,
    marginTop: 18,
  },
  footerLink: {
    color: '#BFAE93',
    fontSize: 13,
    fontWeight: '600',
  },
  footerContact: {
    color: '#F0B429',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 14,
  },
  footerCopyright: {
    color: '#BFAE93',
    fontSize: 11,
    textAlign: 'center',
    marginTop: 18,
  },
});