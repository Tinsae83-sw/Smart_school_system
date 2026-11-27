'use client';

import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';

import { API_BASE } from '@/lib/api';
import { getToken } from '@/lib/auth';
import { useTheme } from '@/contexts/ThemeContext';

const schoolImages = [
  '/school-group-1.png',
  '/school-group-2.png',
  '/school-group-3.png',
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
    body: 'Close collaboration between school and families for every child’s success.',
  },
  {
    icon: '★',
    title: 'Holistic Development',
    body: 'Sports, arts, clubs, and values education alongside academic excellence.',
  },
];

const navLinks = [
  { id: 'about', label: 'About' },
  { id: 'academics', label: 'Academics' },
  { id: 'campus', label: 'Campus' },
  { id: 'contact', label: 'Contact' },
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
  className,
}: {
  children: ReactNode;
  delay?: number;
  style?: CSSProperties;
  className?: string;
}) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div
      className={className}
      style={{
        opacity: visible ? 1 : 0,
        transform: visible ? 'translateY(0)' : 'translateY(18px)',
        transition: `opacity 650ms ease-out ${delay}ms, transform 650ms ease-out ${delay}ms`,
        ...style,
      }}
    >
      {children}
    </div>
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
    <div style={{ textAlign: 'center', marginBottom: 30 }}>
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          borderWidth: 1,
          borderStyle: 'solid',
          borderRadius: 20,
          padding: '4px 12px',
          marginBottom: 12,
          backgroundColor: 'rgba(15, 82, 87, 0.08)',
          borderColor: colors.border,
        }}
      >
        <span
          style={{
            fontSize: 10,
            fontWeight: 700,
            letterSpacing: 1.4,
            textTransform: 'uppercase',
            color: colors.teal,
          }}
        >
          {title.split(' ').pop()}
        </span>
      </div>
      <div
        style={{
          fontSize: 27,
          fontWeight: 800,
          textAlign: 'center',
          marginBottom: 10,
          color: colors.text,
        }}
      >
        {title}
      </div>
      {subtitle ? (
        <div
          style={{
            fontSize: 15,
            lineHeight: '23px',
            textAlign: 'center',
            color: colors.muted,
          }}
        >
          {subtitle}
        </div>
      ) : null}
    </div>
  );
}

function Section({
  id,
  colors,
  alt = false,
  children,
}: {
  id: string;
  colors: Palette;
  alt?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      className="sss-pad-x"
      style={{
        width: '100%',
        padding: '48px 20px',
        scrollMarginTop: 76,
        backgroundColor: alt ? colors.surface : colors.background,
        borderTop: alt ? `1px solid ${colors.border}` : undefined,
      }}
    >
      <div style={{ width: '100%' }}>{children}</div>
    </section>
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
    <div
      className="sss-card"
      style={{
        borderWidth: 1,
        borderStyle: 'solid',
        borderRadius: 14,
        padding: 18,
        backgroundColor: colors.surface,
        borderColor: colors.border,
      }}
    >
      <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6, color: colors.muted }}>
        {label}
      </div>
      <div style={{ fontSize: 17, lineHeight: '24px', fontWeight: 700, color: colors.text }}>
        {value}
      </div>
    </div>
  );
}

function DrawerLink({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  const [hovered, setHovered] = useState(false);
  return (
    <button
      type="button"
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        width: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderRadius: 10,
        padding: '16px 14px',
        marginBottom: 4,
        border: 'none',
        cursor: 'pointer',
        textAlign: 'left',
        backgroundColor: hovered ? 'rgba(255,255,255,0.12)' : 'transparent',
      }}
    >
      <span style={{ fontSize: 16, fontWeight: 600, color: '#CFE3E4' }}>{label}</span>
      <span style={{ fontSize: 24, color: '#F4B942' }}>›</span>
    </button>
  );
}

function Logo({ size = 44 }: { size?: number }) {
  return (
    <Image
      src="/school-logo.jpg"
      alt="Yekatit 25/67 School logo"
      width={size}
      height={size}
      style={{ width: size, height: size, borderRadius: 10, objectFit: 'cover' }}
    />
  );
}

export default function LandingPage() {
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const darkMode = resolvedTheme === 'dark';
  const colors: Palette = darkMode
    ? {
        background: '#10182B',
        surface: '#1B2A4A',
        text: '#F7F8FA',
        muted: '#CDD4E0',
        border: '#34415D',
        teal: '#9FC4C6',
        navy: '#1B2A4A',
        gold: '#F4B942',
        footer: '#03060B',
      }
    : {
        background: '#F7F8FA',
        surface: '#FFFFFF',
        text: '#16233E',
        muted: '#5B6781',
        border: '#E3E7EE',
        teal: '#0F5257',
        navy: '#1B2A4A',
        gold: '#F4B942',
        footer: '#10182B',
      };

  const [menuOpen, setMenuOpen] = useState(false);
  const [authRole, setAuthRole] = useState<'teacher' | 'parent' | 'student' | null>(null);
  const [schoolInfo, setSchoolInfo] = useState<SchoolInfo | null>(null);
  const [academicPrograms, setAcademicPrograms] = useState<Program[]>([]);
  const [contactInfo, setContactInfo] = useState<ContactInfo | null>(null);

  useEffect(() => {
    let active = true;
    if (getToken('TEACHER')) setAuthRole('teacher');
    else if (getToken('PARENT')) setAuthRole('parent');
    else if (getToken('STUDENT')) setAuthRole('student');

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

  useEffect(() => {
    if (!menuOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
    };
  }, [menuOpen]);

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
    ? ([
        ['Students', schoolInfo.statistics.total_students],
        ['Teachers', schoolInfo.statistics.total_teachers],
        ['Classes', schoolInfo.statistics.total_classes],
        ['Departments', schoolInfo.statistics.total_departments],
      ] as [string, number | undefined][])
    : null;

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  const openLogin = () => {
    if (authRole === 'teacher') {
      router.push('/teacher');
    } else if (authRole === 'parent') {
      router.push('/parent');
    } else if (authRole === 'student') {
      router.push('/student');
    } else {
      router.push('/login');
    }
  };

  const isLoggedIn = authRole !== null;

  return (
    <div style={{ minHeight: '100vh', backgroundColor: colors.background, color: colors.text }}>
      <style>{`
        .sss-pad-x { width: 100%; }
        .sss-feature-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
          gap: 16px;
        }
        .sss-detail-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
          gap: 14px;
        }
        .sss-program-list { display: flex; flex-direction: column; }
        .sss-hero-actions,
        .sss-cta-actions { flex-wrap: wrap; }
        .sss-hero-actions > *,
        .sss-cta-actions > * { min-width: 140px; }
        @media (max-width: 560px) {
          .sss-feature-grid { grid-template-columns: 1fr; }
          .sss-detail-grid { grid-template-columns: 1fr; }
          .sss-hero-actions > *,
          .sss-cta-actions > * { min-width: 0; }
        }
      `}</style>

      {/* Header */}
      <header
        style={{
          position: 'sticky',
          top: 0,
          left: 0,
          right: 0,
          zIndex: 50,
          backgroundColor: colors.surface,
          borderBottom: `1px solid ${colors.border}`,
          padding: '8px 16px',
        }}
      >
        <div
          style={{
            minHeight: 52,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
          }}
        >
          <Logo />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div
              style={{
                fontSize: 17,
                fontWeight: 700,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                color: colors.navy,
              }}
            >
              የካቲት 25/67
            </div>
            <div
              style={{
                fontSize: 10,
                marginTop: 2,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                color: colors.muted,
              }}
            >
              Yekatit 25/67 Secondary School
            </div>
          </div>
          <button
            type="button"
            onClick={openLogin}
            style={{
              minHeight: 40,
              borderRadius: 10,
              backgroundColor: colors.gold,
              border: 'none',
              padding: '0 15px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <span style={{ color: colors.navy, fontSize: 14, fontWeight: 700 }}>
              {isLoggedIn ? 'Dashboard' : 'Login'}
            </span>
          </button>
          <button
            type="button"
            aria-label="Open navigation menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(true)}
            style={{
              width: 42,
              height: 42,
              borderRadius: 9,
              border: 'none',
              cursor: 'pointer',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 4,
              backgroundColor: colors.background,
              flexShrink: 0,
            }}
          >
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                style={{
                  width: 20,
                  height: 2,
                  borderRadius: 1,
                  backgroundColor: colors.text,
                  display: 'block',
                }}
              />
            ))}
          </button>
        </div>
      </header>

      {/* Navigation drawer */}
      {menuOpen && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 70 }}>
          <div
            onClick={() => setMenuOpen(false)}
            style={{
              position: 'absolute',
              inset: 0,
              backgroundColor: 'rgba(0,0,0,0.48)',
            }}
          />
          <div
            style={{
              position: 'absolute',
              top: 0,
              bottom: 0,
              left: 0,
              width: '84%',
              maxWidth: 320,
              padding: '0 20px',
              backgroundColor: '#0F5257',
              borderRight: '1px solid #0C4246',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '18px 0',
              }}
            >
              <Logo />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 17, fontWeight: 700, color: '#FFFFFF' }}>
                  የካቲት 25/67
                </div>
                <div style={{ fontSize: 10, marginTop: 2, color: '#CFE3E4' }}>
                  Yekatit 25/67 Secondary School
                </div>
              </div>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMenuOpen(false)}
                style={{
                  width: 36,
                  height: 36,
                  border: 'none',
                  background: 'transparent',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#FFFFFF',
                  fontSize: 28,
                  lineHeight: '32px',
                }}
              >
                ×
              </button>
            </div>
            <div style={{ height: 1, backgroundColor: 'rgba(255,255,255,0.16)', marginBottom: 14 }} />
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                openLogin();
              }}
              style={{
                minHeight: 50,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0 16px',
                borderRadius: 12,
                border: 'none',
                cursor: 'pointer',
                backgroundColor: '#F4B942',
                marginBottom: 14,
              }}
            >
              <span style={{ color: '#1B2A4A', fontSize: 15, fontWeight: 700 }}>
                {isLoggedIn ? 'Open your dashboard' : 'Login to your account'}
              </span>
              <span style={{ color: '#1B2A4A', fontSize: 23 }}>›</span>
            </button>
            {navLinks.map((link) => (
              <DrawerLink
                key={link.id}
                label={link.label}
                onClick={() => {
                  setMenuOpen(false);
                  scrollToSection(link.id);
                }}
              />
            ))}
            <button
              type="button"
              onClick={() => setTheme(darkMode ? 'light' : 'dark')}
              style={{
                minHeight: 48,
                display: 'flex',
                alignItems: 'center',
                padding: '0 14px',
                borderTop: '1px solid rgba(255,255,255,0.16)',
                marginTop: 'auto',
                borderLeft: 'none',
                borderRight: 'none',
                borderBottom: 'none',
                background: 'transparent',
                cursor: 'pointer',
              }}
            >
              <span style={{ fontSize: 14, fontWeight: 600, color: '#CFE3E4' }}>
                {darkMode ? '☼  Light appearance' : '☾  Dark appearance'}
              </span>
            </button>
          </div>
        </div>
      )}

      <div style={{ width: '100%' }}>
        <div style={{ width: '100%', maxWidth: 900, margin: '0 auto' }}>
          {/* Hero */}
          <div
            style={{
              position: 'relative',
              minHeight: 620,
              backgroundColor: colors.navy,
              padding: '52px 26px 96px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'flex-end',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                position: 'absolute',
                top: -110,
                right: -90,
                width: 300,
                height: 300,
                borderRadius: '50%',
                backgroundColor: 'rgba(15, 82, 87, 0.55)',
              }}
            />
            <div
              style={{
                position: 'absolute',
                bottom: -140,
                left: -110,
                width: 340,
                height: 340,
                borderRadius: '50%',
                backgroundColor: 'rgba(244, 185, 66, 0.12)',
              }}
            />
            <div
              style={{
                position: 'absolute',
                top: 90,
                right: 40,
                width: 120,
                height: 120,
                borderRadius: '50%',
                borderWidth: 2,
                borderStyle: 'solid',
                borderColor: 'rgba(255,255,255,0.12)',
              }}
            />
            <div
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                display: 'flex',
                flexWrap: 'wrap',
                paddingTop: 140,
                paddingLeft: 30,
                paddingRight: 30,
                opacity: 0.5,
                pointerEvents: 'none',
              }}
            >
              {Array.from({ length: 24 }).map((_, i) => (
                <span
                  key={i}
                  style={{
                    width: 4,
                    height: 4,
                    borderRadius: 2,
                    backgroundColor: 'rgba(255,255,255,0.14)',
                    margin: 14,
                    flexShrink: 0,
                  }}
                />
              ))}
            </div>
            <div
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: 6,
                height: '100%',
                backgroundColor: '#F4B942',
                opacity: 0.85,
              }}
            />

            <FadeIn delay={0}>
              <div
                style={{
                  alignSelf: 'flex-start',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  borderRadius: 20,
                  backgroundColor: 'rgba(255,255,255,0.14)',
                  border: '1px solid rgba(255,255,255,0.22)',
                  padding: '8px 14px',
                  marginBottom: 22,
                }}
              >
                <span
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: 4,
                    backgroundColor: '#F4B942',
                    flexShrink: 0,
                  }}
                />
                <span
                  style={{
                    color: '#FFFFFF',
                    fontSize: 10,
                    letterSpacing: 1.4,
                    fontWeight: 700,
                  }}
                >
                  {schoolInfo?.established_date
                    ? `EST. ${new Date(schoolInfo.established_date).getFullYear()} · `
                    : ''}
                  EXCELLENCE IN EDUCATION
                </span>
              </div>
            </FadeIn>

            <FadeIn delay={120}>
              <div
                className="sss-hero-amharic"
                style={{
                  color: '#FFFFFF',
                  fontSize: 36,
                  fontWeight: 800,
                  lineHeight: '46px',
                  textShadow: '0 2px 8px rgba(0,0,0,0.4)',
                }}
              >
                {schoolNameAmharic}
              </div>
              <div
                className="sss-hero-title"
                style={{
                  color: '#F4B942',
                  fontSize: 32,
                  fontWeight: 800,
                  lineHeight: '40px',
                  marginTop: 6,
                  textShadow: '0 2px 8px rgba(0,0,0,0.4)',
                }}
              >
                {schoolName}
              </div>
            </FadeIn>

            <FadeIn delay={220}>
              <div
                style={{
                  color: 'rgba(255,255,255,0.92)',
                  fontSize: 16,
                  lineHeight: '25px',
                  marginTop: 16,
                  marginBottom: 24,
                }}
              >
                {tagline}
              </div>
            </FadeIn>

            <FadeIn delay={320}>
              <div className="sss-hero-actions" style={{ display: 'flex', gap: 10 }}>
                <button
                  type="button"
                  onClick={() => scrollToSection('contact')}
                  className="sss-btn sss-btn-gold"
                  style={{
                    flex: 1,
                    minHeight: 52,
                    borderRadius: 14,
                    border: 'none',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '0 12px',
                    backgroundColor: colors.gold,
                  }}
                >
                  <span style={{ fontSize: 14, fontWeight: 700, textAlign: 'center', color: colors.navy }}>
                    Apply Now  ›
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('about')}
                  className="sss-btn sss-btn-ghost"
                  style={{
                    flex: 1,
                    minHeight: 52,
                    borderRadius: 14,
                    backgroundColor: 'rgba(255,255,255,0.12)',
                    border: '1px solid rgba(255,255,255,0.4)',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '0 12px',
                  }}
                >
                  <span style={{ fontSize: 14, fontWeight: 700, textAlign: 'center', color: '#FFFFFF' }}>
                    Learn More
                  </span>
                </button>
              </div>
            </FadeIn>

            {stats ? (
              <FadeIn delay={420}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18, marginTop: 30 }}>
                  {stats.map(([label, value]) => (
                    <div key={label} style={{ minWidth: 70 }}>
                      <div style={{ color: '#FFFFFF', fontSize: 26, fontWeight: 800 }}>
                        {value ?? '—'}
                      </div>
                      <div
                        style={{
                          color: 'rgba(255,255,255,0.65)',
                          fontSize: 10,
                          fontWeight: 600,
                          letterSpacing: 0.8,
                          textTransform: 'uppercase',
                          marginTop: 2,
                        }}
                      >
                        {label}
                      </div>
                    </div>
                  ))}
                </div>
              </FadeIn>
            ) : null}

            <button
              type="button"
              aria-label="Scroll to about section"
              onClick={() => scrollToSection('about')}
              style={{
                position: 'absolute',
                bottom: 18,
                left: '50%',
                transform: 'translateX(-50%)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 2,
                border: 'none',
                background: 'transparent',
                cursor: 'pointer',
                padding: 0,
              }}
            >
              <span style={{ color: 'rgba(255,255,255,0.55)', fontSize: 9, fontWeight: 700, letterSpacing: 2 }}>
                SCROLL
              </span>
              <span style={{ color: 'rgba(255,255,255,0.55)', fontSize: 16, lineHeight: '18px' }}>∨</span>
            </button>
          </div>

          {/* Features */}
          <Section id="features" colors={colors}>
            <SectionTitle
              title="Why Choose Us"
              subtitle="Everything your child needs to thrive — under one roof."
              colors={colors}
            />
            <div className="sss-feature-grid">
              {features.map((feature, index) => (
                <FadeIn
                  key={feature.title}
                  delay={index * 70}
                  style={{ minWidth: 0 }}
                >
                  <div
                    className="sss-card"
                    style={{
                      borderWidth: 1,
                      borderStyle: 'solid',
                      borderRadius: 18,
                      padding: 18,
                      minHeight: 170,
                      height: '100%',
                      boxSizing: 'border-box',
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                    }}
                  >
                    <div
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 12,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        marginBottom: 14,
                        backgroundColor: colors.teal,
                      }}
                    >
                      <span style={{ color: '#FFFFFF', fontSize: 20, fontWeight: 700 }}>
                        {feature.icon}
                      </span>
                    </div>
                    <div style={{ fontSize: 16, lineHeight: '22px', fontWeight: 700, marginBottom: 6, color: colors.text }}>
                      {feature.title}
                    </div>
                    <div style={{ fontSize: 12, lineHeight: '18px', color: colors.muted }}>
                      {feature.body}
                    </div>
                  </div>
                </FadeIn>
              ))}
            </div>
          </Section>

          {/* Statistics band */}
          {stats ? (
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                gap: 10,
                padding: '26px 24px',
                backgroundColor: colors.navy,
              }}
            >
              {stats.map(([label, value]) => (
                <div
                  key={label}
                  style={{ textAlign: 'center', minWidth: '22%', flexGrow: 1 }}
                >
                  <div style={{ fontSize: 30, fontWeight: 800, color: colors.gold }}>
                    {value ?? '—'}
                  </div>
                  <div
                    style={{
                      color: 'rgba(255,255,255,0.6)',
                      fontSize: 11,
                      fontWeight: 600,
                      letterSpacing: 1,
                      textTransform: 'uppercase',
                      marginTop: 4,
                    }}
                  >
                    {label}
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          <Section id="about" colors={colors} alt>
            <SectionTitle
              title={`About ${schoolName}`}
              subtitle="Providing quality education in a safe, inclusive, and student-centered environment."
              colors={colors}
            />
            <FadeIn className="sss-narrow">
              <div
                className="sss-card"
                style={{
                  borderWidth: 1,
                  borderStyle: 'solid',
                  borderRadius: 18,
                  padding: 22,
                  marginBottom: 16,
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                }}
              >
                <div
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 12,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginBottom: 18,
                    backgroundColor: colors.teal,
                  }}
                >
                  <span style={{ color: '#FFFFFF', fontSize: 24, fontWeight: 700 }}>★</span>
                </div>
                <div style={{ fontSize: 18, lineHeight: '25px', fontWeight: 700, marginBottom: 8, color: colors.text }}>
                  Our Mission
                </div>
                <div style={{ fontSize: 14, lineHeight: '22px', color: colors.muted }}>{mission}</div>
              </div>
            </FadeIn>
            <div
              className="sss-image-frame"
              style={{
                position: 'relative',
                width: '100%',
                height: 240,
                borderRadius: 20,
                overflow: 'hidden',
                marginBottom: 18,
              }}
            >
              <Image
                src={schoolImages[1]}
                alt="Yekatit 25/67 School students"
                fill
                style={{ objectFit: 'cover' }}
              />
            </div>
            {schoolInfo?.vision ? (
              <FadeIn delay={100} className="sss-narrow">
                <div
                  className="sss-card"
                  style={{
                    borderWidth: 1,
                    borderStyle: 'solid',
                    borderRadius: 18,
                    padding: 22,
                    marginBottom: 16,
                    backgroundColor: colors.teal,
                    borderColor: 'transparent',
                  }}
                >
                  <div
                    style={{
                      width: 48,
                      height: 48,
                      borderRadius: 12,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginBottom: 18,
                      backgroundColor: colors.gold,
                    }}
                  >
                    <span style={{ color: colors.navy, fontSize: 24, fontWeight: 700 }}>✦</span>
                  </div>
                  <div style={{ fontSize: 18, lineHeight: '25px', fontWeight: 700, marginBottom: 8, color: '#FFFFFF' }}>
                    Our Vision
                  </div>
                  <div style={{ fontSize: 14, lineHeight: '22px', color: 'rgba(255,255,255,0.85)' }}>
                    {schoolInfo.vision}
                  </div>
                </div>
              </FadeIn>
            ) : null}
            <div className="sss-detail-grid" style={{ marginTop: 4 }}>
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
            </div>
          </Section>

          <Section id="academics" colors={colors}>
            <SectionTitle
              title="Academic Programs"
              subtitle="Comprehensive education from Grade 9 through Grade 12."
              colors={colors}
            />
            <div className="sss-program-list">
            {programs.map((program, index) => (
              <FadeIn key={`${program.grade}-${index}`} delay={index * 80}>
                <div
                  style={{
                    overflow: 'hidden',
                    borderRadius: 18,
                    borderWidth: 1,
                    borderStyle: 'solid',
                    marginBottom: 18,
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  }}
                >
                  <div style={{ position: 'relative', width: '100%', height: 180 }}>
                    <Image
                      src={schoolImages[index % schoolImages.length]}
                      alt={`${program.grade} students`}
                      fill
                      style={{ objectFit: 'cover' }}
                    />
                    <div
                      style={{
                        position: 'absolute',
                        top: 14,
                        left: 14,
                        borderRadius: 10,
                        padding: '6px 12px',
                        backgroundColor: colors.gold,
                      }}
                    >
                      <span style={{ fontSize: 13, fontWeight: 800, color: colors.navy }}>
                        {program.grade.replace('Grade ', 'G')}
                      </span>
                    </div>
                  </div>
                  <div style={{ padding: 20 }}>
                    <div
                      style={{
                        width: 46,
                        height: 46,
                        borderRadius: 12,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        marginBottom: 14,
                        backgroundColor: index % 2 === 0 ? colors.navy : colors.teal,
                      }}
                    >
                      <span style={{ color: '#FFFFFF', fontSize: 24, fontWeight: 700 }}>✦</span>
                    </div>
                    <div style={{ fontSize: 18, lineHeight: '25px', fontWeight: 700, marginBottom: 8, color: colors.text }}>
                      {program.grade}
                    </div>
                    <div style={{ fontSize: 14, lineHeight: '22px', color: colors.muted }}>
                      {program.description}
                    </div>
                  </div>
                </div>
              </FadeIn>
            ))}
            </div>
          </Section>

          <Section id="campus" colors={colors} alt>
            <SectionTitle
              title="Our Campus"
              subtitle="A modern learning environment designed for student success."
              colors={colors}
            />
            <div style={{ position: 'relative', marginBottom: 18 }}>
              <div
                className="sss-image-frame"
                style={{
                  position: 'relative',
                  width: '100%',
                  height: 240,
                  borderRadius: 20,
                  overflow: 'hidden',
                }}
              >
                <Image
                  src={schoolImages[2]}
                  alt="Yekatit 25/67 School students"
                  fill
                  style={{ objectFit: 'cover' }}
                />
              </div>
              <div
                style={{
                  position: 'absolute',
                  bottom: 16,
                  right: 16,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  borderWidth: 1,
                  borderStyle: 'solid',
                  borderRadius: 16,
                  padding: 12,
                  maxWidth: '78%',
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                }}
              >
                <div
                  style={{
                    width: 46,
                    height: 46,
                    borderRadius: 12,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    backgroundColor: colors.teal,
                  }}
                >
                  <span style={{ color: '#FFFFFF', fontSize: 24, fontWeight: 700 }}>✦</span>
                </div>
                <div>
                  <div style={{ fontSize: 18, lineHeight: '25px', fontWeight: 700, marginBottom: 0, color: colors.text }}>
                    Smart Learning
                  </div>
                  <div style={{ fontSize: 12, lineHeight: '18px', color: colors.muted }}>
                    Modern facilities
                  </div>
                </div>
              </div>
            </div>
            <div className="sss-narrow" style={{ display: 'flex', flexDirection: 'column' }}>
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
              <div
                key={item.title}
                className="sss-card"
                style={{
                  borderWidth: 1,
                  borderStyle: 'solid',
                  borderRadius: 18,
                  padding: 22,
                  marginBottom: 16,
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 14,
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                }}
              >
                <div
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 12,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginTop: 2,
                    flexShrink: 0,
                    backgroundColor: colors.gold,
                  }}
                >
                  <span style={{ fontSize: 20, fontWeight: 800, color: colors.navy }}>✓</span>
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 18, lineHeight: '25px', fontWeight: 700, marginBottom: 8, color: colors.text }}>
                    {item.title}
                  </div>
                  <div style={{ fontSize: 14, lineHeight: '22px', color: colors.muted }}>{item.body}</div>
                </div>
              </div>
            ))}
            </div>
          </Section>

          {/* CTA band */}
          <div
            style={{
              padding: '44px 26px',
              backgroundColor: colors.navy,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
            }}
          >
            <FadeIn>
              <div
                style={{
                  color: '#FFFFFF',
                  fontSize: 24,
                  fontWeight: 800,
                  textAlign: 'center',
                  marginBottom: 12,
                }}
              >
                Ready to Join Our School Community?
              </div>
              <div
                style={{
                  color: 'rgba(255,255,255,0.7)',
                  fontSize: 14,
                  lineHeight: '22px',
                  textAlign: 'center',
                  marginBottom: 24,
                  maxWidth: 460,
                }}
              >
                Admissions are open. Contact us today to learn more about our programs, schedule a
                campus visit, or begin the enrollment process.
              </div>
              <div className="sss-cta-actions" style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 10 }}>
                <button
                  type="button"
                  onClick={() => scrollToSection('contact')}
                  className="sss-btn sss-btn-gold"
                  style={{
                    width: '100%',
                    minHeight: 52,
                    borderRadius: 14,
                    border: 'none',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '0 12px',
                    backgroundColor: colors.gold,
                  }}
                >
                  <span style={{ fontSize: 14, fontWeight: 700, textAlign: 'center', color: colors.navy }}>
                    Contact Admissions  ›
                  </span>
                </button>
                <button
                  type="button"
                  onClick={openLogin}
                  className="sss-btn sss-btn-ghost"
                  style={{
                    width: '100%',
                    minHeight: 52,
                    borderRadius: 14,
                    backgroundColor: 'rgba(255,255,255,0.12)',
                    border: '1px solid rgba(255,255,255,0.35)',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '0 12px',
                  }}
                >
                  <span style={{ fontSize: 14, fontWeight: 700, textAlign: 'center', color: '#FFFFFF' }}>
                    Staff & Student Login
                  </span>
                </button>
              </div>
            </FadeIn>
          </div>

          <Section id="contact" colors={colors}>
            <SectionTitle
              title="Get in Touch"
              subtitle="Reach out with any questions or to schedule a visit."
              colors={colors}
            />
            <div
              className="sss-image-frame"
              style={{
                position: 'relative',
                width: '100%',
                height: 240,
                borderRadius: 20,
                overflow: 'hidden',
                marginBottom: 18,
              }}
            >
              <Image
                src={schoolImages[0]}
                alt="Yekatit 25/67 School students"
                fill
                style={{ objectFit: 'cover' }}
              />
            </div>
            <div className="sss-narrow" style={{ display: 'flex', flexDirection: 'column' }}>
            {contactDetails.map((detail) => (
              <div
                key={detail.label}
                className="sss-card"
                style={{
                  borderWidth: 1,
                  borderStyle: 'solid',
                  borderRadius: 16,
                  padding: 16,
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 14,
                  marginBottom: 12,
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                }}
              >
                <div
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 12,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    backgroundColor: colors.teal,
                  }}
                >
                  <span style={{ color: '#FFFFFF', fontSize: 20, fontWeight: 700 }}>
                    {detail.label === 'Phone' ? '☎' : detail.label === 'Email' ? '@' : '•'}
                  </span>
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 18, lineHeight: '25px', fontWeight: 700, marginBottom: 8, color: colors.text }}>
                    {detail.label}
                  </div>
                  <div style={{ fontSize: 14, lineHeight: '22px', color: colors.muted }}>{detail.value}</div>
                </div>
              </div>
            ))}
            </div>
          </Section>
        </div>

        {/* Footer */}
        <footer
          style={{
            width: '100%',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            padding: '40px 24px',
            backgroundColor: colors.footer,
            borderTop: `3px solid ${colors.gold}`,
          }}
        >
          <Image
            src="/school-logo.jpg"
            alt="School logo"
            width={48}
            height={48}
            style={{ width: 48, height: 48, borderRadius: 12, objectFit: 'cover', marginBottom: 12 }}
          />
          <div style={{ color: '#FFFFFF', fontSize: 18, fontWeight: 700, textAlign: 'center' }}>
            {schoolName}
          </div>
          <div
            style={{
              color: '#9AA4B8',
              fontSize: 12,
              marginTop: 4,
              textAlign: 'center',
              paddingLeft: 20,
              paddingRight: 20,
            }}
          >
            Building Knowledge. Inspiring Character. Shaping the Future.
          </div>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'center',
              gap: 18,
              marginTop: 18,
            }}
          >
            {navLinks.map((link) => (
              <button
                key={link.id}
                type="button"
                onClick={() => scrollToSection(link.id)}
                style={{
                  color: '#9AA4B8',
                  fontSize: 13,
                  fontWeight: 600,
                  border: 'none',
                  background: 'transparent',
                  cursor: 'pointer',
                  padding: 0,
                }}
              >
                {link.label}
              </button>
            ))}
          </div>
          {contactInfo?.phone ? (
            <div style={{ color: '#F4B942', fontSize: 13, fontWeight: 600, marginTop: 14 }}>
              ☎ {contactInfo.phone}
            </div>
          ) : null}
          <div style={{ color: '#9AA4B8', fontSize: 11, textAlign: 'center', marginTop: 18 }}>
            © {new Date().getFullYear()} {schoolName}. All rights reserved.
          </div>
        </footer>
      </div>
    </div>
  );
}
