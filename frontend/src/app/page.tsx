'use client';

import { useState, useEffect, useRef, type FormEvent, type ReactNode } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  School,
  ArrowRight,
  ChevronRight,
  ChevronDown,
  Phone,
  MapPin,
  Medal,
  GraduationCap,
  Moon,
  Sun,
  Mail,
  Users,
  BookOpen,
  Award,
  FlaskConical,
  Library,
  Monitor,
  ShieldCheck,
  Sparkles,
  CalendarDays,
  HeartHandshake,
  Menu,
  X,
  Clock,
  CheckCircle2,
  Copy,
  Send,
  FileText,
  Globe,
  Building2,
  Compass,
  type LucideIcon,
} from 'lucide-react';
import { API_BASE } from '@/lib/api';
import { useTheme } from '@/contexts/ThemeContext';
import { useLanguage } from '@/contexts/LanguageContext';
import {
  type AcademicPolicy,
  type AcademicProgram,
  type ContactInfo,
  type GradeCard,
  type SchoolInfo,
  DEFAULT_SCHOOL_FALLBACKS,
  cleanText,
  copy,
  defaultGrades,
  defaultPolicies,
} from '@/components/landing/landingData';

/* ---------- Scroll Reveal ---------- */

function useInView<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -32px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return { ref, inView };
}

function Reveal({
  children,
  delay = 0,
  className = '',
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  const { ref, inView } = useInView<HTMLDivElement>();
  return (
    <div
      ref={ref}
      className={`transition-all duration-700 ease-out ${className} ${
        inView ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'
      }`}
      style={{ transitionDelay: `${delay}ms` }}
    >
      {children}
    </div>
  );
}

/* ---------- Shared UI Primitives ---------- */

function SectionHeader({
  eyebrow,
  title,
  subtitle,
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
}) {
  return (
    <Reveal className="text-center mb-14 md:mb-16">
      <span className="inline-flex items-center gap-2 px-4 py-1.5 mb-4 rounded-full text-xs font-semibold uppercase tracking-widest bg-teal-50 text-teal-700 border border-teal-200 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-400/30">
        {eyebrow}
      </span>
      <h2 className="text-3xl md:text-5xl font-bold tracking-tight mb-4 text-transparent bg-clip-text bg-gradient-to-r from-navy-600 via-teal-600 to-teal-500 dark:from-teal-300 dark:via-teal-200 dark:to-gold-400">
        {title}
      </h2>
      {subtitle && (
        <p className="text-base md:text-lg text-slate-600 dark:text-slate-300 max-w-2xl mx-auto leading-relaxed">
          {subtitle}
        </p>
      )}
    </Reveal>
  );
}

function BrandLogo({ light = false }: { light?: boolean }) {
  return (
    <div className="flex items-center gap-3 min-w-0">
      <div className="w-10 h-10 sm:w-11 sm:h-11 bg-navy-600 rounded-xl flex items-center justify-center overflow-hidden ring-1 ring-slate-200 dark:ring-white/15 shadow-md flex-shrink-0">
        <Image src="/school-logo.jpg" alt="Yekatit 25/67 School Logo" width={44} height={44} className="w-full h-full object-cover" />
      </div>
      <div className="leading-tight min-w-0">
        <span className={`text-base sm:text-lg font-bold tracking-tight block truncate ${light ? 'text-white' : 'text-slate-900 dark:text-white'}`}>
          የካቲት 25/67
        </span>
        <span className={`block text-[11px] font-medium truncate ${light ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'}`}>
          Yekatit 25/67 Secondary School
        </span>
      </div>
    </div>
  );
}

function formatYear(dateValue?: string): string | null {
  if (!dateValue) return null;
  const parsed = new Date(dateValue);
  if (Number.isNaN(parsed.getTime())) return null;
  return String(parsed.getFullYear());
}

const featureIcons: LucideIcon[] = [
  Users,
  FlaskConical,
  Library,
  ShieldCheck,
  HeartHandshake,
  Sparkles,
];

const campusIcons: LucideIcon[] = [Monitor, ShieldCheck, Sparkles];

/* ---------- Page ---------- */

export default function LandingPage() {
  const { resolvedTheme, setTheme } = useTheme();
  const { language, setLanguage } = useLanguage();
  const t = copy[language];
  const isDark = resolvedTheme === 'dark';

  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [schoolInfo, setSchoolInfo] = useState<SchoolInfo | null>(null);
  const [academicPrograms, setAcademicPrograms] = useState<AcademicProgram[]>([]);
  const [contactInfo, setContactInfo] = useState<ContactInfo | null>(null);
  const [policies, setPolicies] = useState<AcademicPolicy[]>([]);

  const [selectedGradeIdx, setSelectedGradeIdx] = useState(0);
  const [policyFilter, setPolicyFilter] = useState<string>('ALL');
  const [legalModal, setLegalModal] = useState<'terms' | 'privacy' | null>(null);

  // Inquiry form state
  const [inquiryName, setInquiryName] = useState('');
  const [inquiryContact, setInquiryContact] = useState('');
  const [inquiryTopic, setInquiryTopic] = useState<string>(copy.en.form.topics[0]);
  const [inquiryGrade, setInquiryGrade] = useState<string>(copy.en.form.grades[0]);
  const [inquiryMessage, setInquiryMessage] = useState('');
  const [inquiryError, setInquiryError] = useState('');
  const [inquiryPrepared, setInquiryPrepared] = useState<string | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

  useEffect(() => {
    setInquiryTopic(t.form.topics[0]);
    setInquiryGrade(t.form.grades[0]);
  }, [t]);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 36);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileMenuOpen]);

  useEffect(() => {
    let active = true;
    const fetchData = async () => {
      try {
        const [schoolRes, programsRes, contactRes, policiesRes] = await Promise.all([
          fetch(`${API_BASE}/public/school-info`),
          fetch(`${API_BASE}/public/academic-programs`),
          fetch(`${API_BASE}/public/contact-info`),
          fetch(`${API_BASE}/public/policies`),
        ]);

        if (!active) return;

        if (schoolRes.ok) {
          const schoolData = await schoolRes.json();
          if (schoolData?.data) setSchoolInfo(schoolData.data);
        }

        if (programsRes.ok) {
          const programsData = await programsRes.json();
          if (Array.isArray(programsData?.data)) setAcademicPrograms(programsData.data);
        }

        if (contactRes.ok) {
          const contactData = await contactRes.json();
          if (contactData?.data) setContactInfo(contactData.data);
        }

        if (policiesRes.ok) {
          const policiesData = await policiesRes.json();
          if (Array.isArray(policiesData)) setPolicies(policiesData);
        }
      } catch (error) {
        console.error('Error fetching landing page data:', error);
      }
    };

    fetchData();
    return () => {
      active = false;
    };
  }, []);

  // Derived data with clean fallbacks (guards against bracketed placeholders)
  const schoolName = cleanText(schoolInfo?.school_name, DEFAULT_SCHOOL_FALLBACKS.schoolName);
  const schoolNameAmharic = cleanText(
    schoolInfo?.school_name_amharic,
    DEFAULT_SCHOOL_FALLBACKS.schoolNameAmharic
  );
  const tagline = cleanText(schoolInfo?.tagline, DEFAULT_SCHOOL_FALLBACKS.tagline);
  const mission = cleanText(schoolInfo?.mission, DEFAULT_SCHOOL_FALLBACKS.mission);
  const vision = cleanText(schoolInfo?.vision, DEFAULT_SCHOOL_FALLBACKS.vision);
  const establishedYear = formatYear(schoolInfo?.established_date);
  const principalName = cleanText(schoolInfo?.principal_name);
  const schoolType = cleanText(schoolInfo?.school_type);
  const currentTerm = cleanText(schoolInfo?.current_term);
  const gradesOffered = schoolInfo?.grades_offered;
  const studentCapacity = schoolInfo?.student_capacity;
  const departments = schoolInfo?.departments ?? [];

  const address = cleanText(contactInfo?.address, DEFAULT_SCHOOL_FALLBACKS.address);
  const phone = cleanText(contactInfo?.phone, DEFAULT_SCHOOL_FALLBACKS.phone);
  const email = cleanText(contactInfo?.email, DEFAULT_SCHOOL_FALLBACKS.email);
  const locationMeta = [contactInfo?.woreda, contactInfo?.zone, contactInfo?.region]
    .map((v) => cleanText(v))
    .filter(Boolean)
    .join(', ');

  const grades: GradeCard[] =
    academicPrograms.length > 0
      ? academicPrograms.map((program, index) => ({
          grade: program.grade,
          track: defaultGrades[index]?.track ?? { en: 'Secondary Track', am: 'የሁለተኛ ደረጃ' },
          description: cleanText(program.description, defaultGrades[index]?.description || ''),
          image: defaultGrades[index]?.image || defaultGrades[0].image,
          subjects: Array.isArray(program.subjects) ? program.subjects : [],
        }))
      : defaultGrades;

  const activeGrade = grades[selectedGradeIdx] || grades[0];

  const stats = schoolInfo?.statistics;
  const hasLiveStats = Boolean(
    stats &&
      ((stats.total_students ?? 0) > 0 ||
        (stats.total_teachers ?? 0) > 0 ||
        (stats.total_classes ?? 0) > 0 ||
        (stats.total_departments ?? 0) > 0)
  );

  const statCards = hasLiveStats
    ? [
        { icon: Users, label: t.statLabels.students, value: stats?.total_students?.toLocaleString() ?? '0' },
        { icon: GraduationCap, label: t.statLabels.teachers, value: stats?.total_teachers?.toLocaleString() ?? '0' },
        { icon: BookOpen, label: t.statLabels.classes, value: stats?.total_classes?.toLocaleString() ?? '0' },
        { icon: Award, label: t.statLabels.departments, value: stats?.total_departments?.toLocaleString() ?? '0' },
      ]
    : [
        { icon: GraduationCap, label: t.fallbackHighlights[0].label, value: t.fallbackHighlights[0].value },
        { icon: FlaskConical, label: t.fallbackHighlights[1].label, value: t.fallbackHighlights[1].value },
        { icon: Monitor, label: t.fallbackHighlights[2].label, value: t.fallbackHighlights[2].value },
        { icon: HeartHandshake, label: t.fallbackHighlights[3].label, value: t.fallbackHighlights[3].value },
      ];

  const schoolFacts = [
    establishedYear ? { label: t.details.established, value: establishedYear } : null,
    schoolType ? { label: t.details.schoolType, value: schoolType } : null,
    gradesOffered
      ? {
          label: t.details.gradesOffered,
          value: Array.isArray(gradesOffered)
            ? gradesOffered.map((g) => `Grade ${g}`).join(', ')
            : `Grades ${gradesOffered}`,
        }
      : { label: t.details.gradesOffered, value: 'Grades 9 – 12' },
    principalName ? { label: t.details.principal, value: principalName } : null,
    currentTerm ? { label: t.details.currentTerm, value: currentTerm } : null,
    studentCapacity ? { label: t.details.capacity, value: `${studentCapacity.toLocaleString()}` } : null,
  ].filter(Boolean) as { label: string; value: string }[];

  const displayedPolicies = policies.length > 0 ? policies : defaultPolicies;
  const policyTypes = ['ALL', ...Array.from(new Set(displayedPolicies.map((p) => p.policy_type)))];
  const filteredPolicies =
    policyFilter === 'ALL'
      ? displayedPolicies
      : displayedPolicies.filter((p) => p.policy_type === policyFilter);

  const handleInquirySubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!inquiryName.trim() || !inquiryContact.trim() || !inquiryMessage.trim()) {
      setInquiryError(t.form.validationError);
      return;
    }
    setInquiryError('');
    const summary = [
      `School: ${schoolName}`,
      `Topic: ${inquiryTopic}`,
      `Grade Level: ${inquiryGrade}`,
      `Name: ${inquiryName.trim()}`,
      `Contact: ${inquiryContact.trim()}`,
      ``,
      `Message:`,
      inquiryMessage.trim(),
    ].join('\n');
    setInquiryPrepared(summary);
    setCopiedSummary(false);
  };

  const handleCopySummary = async () => {
    if (!inquiryPrepared) return;
    try {
      await navigator.clipboard.writeText(inquiryPrepared);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2500);
    } catch {
      // Clipboard blocked in some contexts; mailto remains available
    }
  };

  const mailtoHref = inquiryPrepared
    ? `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(
        `[${inquiryTopic}] ${inquiryName.trim()}`
      )}&body=${encodeURIComponent(inquiryPrepared)}`
    : `mailto:${email}`;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-sans transition-colors duration-300">
      {/* Navbar */}
      <header
        className={`fixed top-0 left-0 right-0 z-[100] border-b backdrop-blur-xl transition-all duration-300 ${
          scrolled
            ? 'bg-white/90 dark:bg-slate-900/90 border-slate-200 dark:border-slate-700 shadow-lg shadow-navy-900/5'
            : 'bg-white/80 dark:bg-slate-900/80 border-slate-200/70 dark:border-slate-800'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-20 flex items-center justify-between gap-3">
          <Link href="/" className="min-w-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold-500 rounded-xl">
            <BrandLogo />
          </Link>

          <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
            {t.nav.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="hover:text-teal-600 dark:hover:text-teal-300 transition-colors relative py-1 group"
              >
                {link.label}
                <span className="absolute bottom-0 left-0 w-0 h-0.5 bg-teal-600 dark:bg-gold-400 group-hover:w-full transition-all duration-300" />
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
            {/* Language switcher (shown inline on sm+, inside mobile menu on small screens) */}
            <button
              type="button"
              onClick={() => setLanguage(language === 'en' ? 'am' : 'en')}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-teal-500/50 transition-colors"
              aria-label="Switch language"
              title={language === 'en' ? 'Switch to Amharic' : 'Switch to English'}
            >
              <Globe className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              <span>{language === 'en' ? 'አማ' : 'EN'}</span>
            </button>

            {/* Theme toggle synced with ThemeContext (shown inline on sm+, inside mobile menu on small screens) */}
            <button
              type="button"
              onClick={() => setTheme(isDark ? 'light' : 'dark')}
              className="hidden sm:inline-flex p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-teal-500/50 transition-colors"
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {isDark ? <Sun className="w-4 h-4 text-gold-400" /> : <Moon className="w-4 h-4 text-navy-600" />}
            </button>

            <Link
              href="/login"
              className="hidden sm:inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-teal-600 to-teal-500 hover:from-teal-700 hover:to-teal-600 text-white text-sm font-semibold rounded-xl shadow-md shadow-teal-600/20 transition-all hover:-translate-y-0.5"
            >
              {t.login}
              <ArrowRight className="w-4 h-4" />
            </Link>

            {/* Three-line hamburger menu button for small & tablet devices */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="lg:hidden inline-flex items-center justify-center w-11 h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100/90 dark:bg-slate-800 text-slate-800 dark:text-white hover:border-teal-500/60 transition-colors flex-shrink-0"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-drawer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" strokeWidth={2.25} /> : <Menu className="w-5 h-5" strokeWidth={2.25} />}
            </button>
          </div>
        </div>

        {/* Mobile menu drawer */}
        {mobileMenuOpen && (
          <>
            <div
              className="lg:hidden fixed inset-x-0 top-20 bottom-0 bg-black/40 backdrop-blur-xs z-40"
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />
            <div
              id="mobile-nav-drawer"
              className="lg:hidden relative z-50 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 py-5 space-y-4 shadow-2xl"
            >
              <nav aria-label="Mobile navigation" className="flex flex-col gap-1.5">
                {t.nav.map((link) => (
                  <a
                    key={link.href}
                    href={link.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center justify-between px-4 py-3 rounded-xl text-base font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <span>{link.label}</span>
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </a>
                ))}
              </nav>

              {/* Quick settings on small screens */}
              <div className="sm:hidden grid grid-cols-2 gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setLanguage(language === 'en' ? 'am' : 'en')}
                  className="inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                >
                  <Globe className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  <span>{language === 'en' ? 'አማርኛ (አማ)' : 'English (EN)'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTheme(isDark ? 'light' : 'dark')}
                  className="inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                >
                  {isDark ? <Sun className="w-4 h-4 text-gold-400" /> : <Moon className="w-4 h-4 text-navy-600" />}
                  <span>{isDark ? 'Light Mode' : 'Dark Mode'}</span>
                </button>
              </div>

              <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                <Link
                  href="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 bg-gradient-to-r from-teal-600 to-teal-500 text-white text-sm font-semibold rounded-xl shadow-md"
                >
                  {t.login}
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </>
        )}
      </header>

      {/* Hero */}
      <section className="relative min-h-[94vh] flex items-center pt-28 pb-20 lg:pt-32 lg:pb-24 px-5 sm:px-6 overflow-hidden bg-navy-900">
        {/* Atmospheric multi-layered backdrop */}
        <div className="absolute inset-0 z-0">
          <Image
            src="/hero-campus.jpg"
            alt=""
            fill
            priority
            sizes="100vw"
            className="object-cover opacity-15 scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-br from-navy-950/95 via-navy-900/90 to-teal-950/92" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(15,82,87,0.45),transparent_55%)]" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_bottom_left,rgba(244,185,66,0.18),transparent_50%)]" />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_1px_1px,rgba(255,255,255,0.06)_1px,transparent_0)] bg-[size:26px_26px]" />
        </div>
        <div className="absolute -top-24 right-[12%] z-0 w-[420px] h-[420px] rounded-full bg-teal-400/20 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-32 left-[8%] z-0 w-[420px] h-[420px] rounded-full bg-gold-500/15 blur-3xl pointer-events-none" />
        <div className="absolute left-0 top-0 bottom-0 z-0 w-1.5 bg-gradient-to-b from-gold-400 via-teal-400 to-transparent" />

        <div className="max-w-7xl mx-auto relative z-10 w-full grid lg:grid-cols-12 gap-12 lg:gap-10 items-center">
          {/* Left Editorial Column */}
          <div className="lg:col-span-6">
            <div className="inline-flex items-center gap-2.5 px-4 py-2 mb-7 rounded-full bg-white/10 border border-white/20 backdrop-blur-md shadow-lg shadow-black/20">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-gold-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-gold-400" />
              </span>
              <span className="text-xs sm:text-sm font-medium text-white/95 tracking-wide">
                {establishedYear ? `Est. ${establishedYear} · ` : ''}
                {currentTerm ? `${currentTerm} · ` : ''}
                {t.heroBadgeDefault}
              </span>
            </div>

            <h1 className="text-4xl sm:text-5xl xl:text-6xl font-extrabold tracking-tight mb-6 leading-[1.08] text-white drop-shadow-sm">
              <span className="block">{schoolNameAmharic}</span>
              <span className="block text-transparent bg-clip-text bg-gradient-to-r from-gold-300 via-teal-200 to-teal-300 mt-2.5 text-3xl sm:text-4xl xl:text-[2.85rem] leading-[1.12]">
                {schoolName}
              </span>
            </h1>

            <div className="flex items-start gap-4 mb-9 max-w-xl">
              <span className="w-1 self-stretch rounded-full bg-gradient-to-b from-gold-400 to-teal-400 flex-shrink-0" />
              <p className="text-base sm:text-lg md:text-xl text-slate-200/95 leading-relaxed">
                {tagline}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3.5">
              <a
                href="#contact"
                className="px-7 py-4 bg-gradient-to-r from-gold-500 via-gold-400 to-gold-500 text-navy-950 font-bold rounded-xl hover:brightness-105 transition-all shadow-xl shadow-gold-500/25 flex items-center justify-center gap-2.5 group hover:-translate-y-0.5"
              >
                {t.heroApply}
                <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
              </a>
              <Link
                href="/login"
                className="px-7 py-4 bg-white/12 text-white border border-white/25 hover:bg-white/20 hover:border-white/40 font-semibold rounded-xl backdrop-blur-md transition-all flex items-center justify-center gap-2 hover:-translate-y-0.5 shadow-lg shadow-black/15"
              >
                {t.heroPortal}
                <ChevronRight className="w-5 h-5" />
              </Link>
              <a
                href="#academics"
                className="px-5 py-4 text-sm font-semibold text-teal-200 hover:text-gold-300 transition-colors flex items-center justify-center gap-1.5"
              >
                <BookOpen className="w-4 h-4" />
                {t.heroExplore}
              </a>
            </div>

            {/* Unified Portal Quick Strip */}
            <div className="mt-10 p-4 sm:p-5 rounded-2xl bg-white/[0.06] border border-white/15 backdrop-blur-md">
              <div className="text-[11px] font-semibold uppercase tracking-widest text-gold-300/90 mb-3">
                {t.portalsLabel}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {t.portalRoles.map((role, idx) => {
                  const RoleIcon = [GraduationCap, HeartHandshake, Users, ShieldCheck][idx % 4];
                  return (
                    <Link
                      key={role}
                      href="/login"
                      className="group flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold bg-white/10 hover:bg-teal-500/30 text-white border border-white/15 hover:border-teal-300/50 transition-all"
                    >
                      <RoleIcon className="w-3.5 h-3.5 text-gold-300 flex-shrink-0 group-hover:scale-110 transition-transform" />
                      <span className="truncate">{role}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Layered Bento Showcase */}
          <div className="lg:col-span-6">
            <div className="relative mx-auto max-w-xl lg:max-w-none pb-6 sm:pb-10">
              {/* Decorative ring behind collage */}
              <div className="hidden sm:block absolute -top-6 -right-6 w-40 h-40 rounded-full border border-gold-400/25 pointer-events-none" />
              <div className="hidden sm:block absolute -bottom-2 -left-6 w-28 h-28 rounded-full border border-teal-400/25 pointer-events-none" />

              {/* Main Campus Card */}
              <div className="relative rounded-3xl overflow-hidden border border-white/25 shadow-2xl shadow-black/40 bg-navy-900/70 backdrop-blur-md group">
                <div className="relative h-[340px] sm:h-[430px]">
                  <Image
                    src="/hero-campus.jpg"
                    alt="Yekatit 25/67 Secondary School Campus and Students"
                    fill
                    priority
                    sizes="(max-width: 1024px) 100vw, 48vw"
                    className="object-cover object-center group-hover:scale-105 transition-transform duration-700"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-navy-950 via-navy-950/35 to-transparent" />

                  {/* Top-left floating tag */}
                  <div className="absolute top-4 left-4 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-navy-950/75 border border-white/20 backdrop-blur-md text-xs font-semibold text-gold-300 shadow-lg">
                    <Sparkles className="w-3.5 h-3.5 text-gold-400" />
                    <span>{t.heroCardTag}</span>
                  </div>

                  {/* Top-right live stats or academic badge */}
                  <div className="hidden sm:flex absolute top-4 right-4 items-center gap-2.5 px-4 py-2 rounded-2xl bg-white/15 border border-white/25 backdrop-blur-md text-white shadow-lg">
                    <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-teal-500 to-teal-600 flex items-center justify-center">
                      <Monitor className="w-4 h-4 text-white" />
                    </div>
                    <div className="leading-tight">
                      <div className="text-xs font-bold">
                        {hasLiveStats && stats?.total_students
                          ? `${stats.total_students.toLocaleString()} ${t.statLabels.students}`
                          : t.heroFloatingStatTitle}
                      </div>
                      <div className="text-[11px] text-slate-200/85">
                        {hasLiveStats && stats?.total_teachers
                          ? `${stats.total_teachers.toLocaleString()} ${t.statLabels.teachers}`
                          : t.heroFloatingStatSub}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="p-6 sm:p-7 sm:pr-44 relative">
                  <h2 className="text-xl sm:text-2xl font-bold text-white mb-1.5">{t.heroCardTitle}</h2>
                  <p className="text-sm text-slate-300 leading-relaxed">{t.heroCardSubtitle}</p>
                </div>
              </div>

              {/* Overlapping Secondary Student-Life Card */}
              <div className="hidden sm:block absolute bottom-0 right-4 w-44 md:w-52 rounded-2xl overflow-hidden border-2 border-white/80 dark:border-slate-700 shadow-2xl shadow-black/50 bg-navy-900 group">
                <div className="relative h-28 md:h-32">
                  <Image
                    src="/school-group-2.png"
                    alt="Yekatit 25/67 Students"
                    fill
                    sizes="220px"
                    className="object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-navy-950/90 via-transparent to-transparent" />
                  <div className="absolute bottom-2 left-2.5 right-2.5 text-[11px] font-semibold text-white leading-tight">
                    {t.heroStudentCardLabel}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <a
          href="#snapshot"
          className="hidden md:flex absolute bottom-5 left-1/2 -translate-x-1/2 z-10 flex-col items-center gap-1 text-white/60 hover:text-gold-300 transition-colors"
          aria-label="Scroll to school snapshot"
        >
          <ChevronDown className="w-5 h-5 animate-bounce" />
        </a>
      </section>

      {/* School Snapshot / Statistics Band */}
      <section
        id="snapshot"
        className="py-16 px-5 sm:px-6 bg-gradient-to-r from-navy-800 via-navy-700 to-teal-800 border-y border-white/10 relative overflow-hidden"
      >
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(244,185,66,0.12),transparent_60%)]" />
        <div className="max-w-7xl mx-auto relative">
          <Reveal className="text-center mb-10">
            <span className="text-xs font-semibold uppercase tracking-widest text-gold-300">{t.statsEyebrow}</span>
            <h2 className="text-2xl md:text-4xl font-bold text-white mt-2">{t.statsTitle}</h2>
            <p className="text-slate-300 mt-2 max-w-xl mx-auto text-sm md:text-base">{t.statsSubtitle}</p>
          </Reveal>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
            {statCards.map(({ icon: Icon, label, value }, i) => (
              <Reveal key={label} delay={i * 80}>
                <div className="group text-center p-6 sm:p-7 rounded-2xl bg-white/10 border border-white/15 backdrop-blur-sm hover:bg-white/15 hover:border-gold-400/50 transition-all duration-300">
                  <div className="w-12 h-12 mx-auto mb-3.5 rounded-xl bg-gradient-to-br from-gold-500 to-gold-400 flex items-center justify-center shadow-lg shadow-gold-500/20 group-hover:scale-105 transition-transform">
                    <Icon className="w-6 h-6 text-navy-900" />
                  </div>
                  <div className="text-2xl sm:text-3xl md:text-4xl font-bold text-white mb-1">{value}</div>
                  <p className="text-xs sm:text-sm text-slate-200/80 font-medium">{label}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Why Choose Yekatit 25/67 */}
      <section className="py-20 px-5 sm:px-6 bg-white dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto">
          <SectionHeader eyebrow={t.whyEyebrow} title={t.whyTitle} subtitle={t.whySubtitle} />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {t.features.map((feat, i) => {
              const Icon = featureIcons[i % featureIcons.length];
              return (
                <Reveal key={feat.title} delay={i * 70}>
                  <div className="group h-full p-7 rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-800/70 hover:border-teal-500/50 dark:hover:border-teal-400/50 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-teal-600/10">
                    <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-teal-600 to-teal-500 flex items-center justify-center mb-5 shadow-md shadow-teal-600/20 group-hover:scale-105 transition-transform">
                      <Icon className="w-6 h-6 text-white" />
                    </div>
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2">{feat.title}</h3>
                    <p className="text-slate-600 dark:text-slate-300 text-sm leading-relaxed">{feat.description}</p>
                  </div>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>

      {/* About & Leadership */}
      <section id="about" className="scroll-mt-24 py-24 px-5 sm:px-6">
        <div className="max-w-7xl mx-auto">
          <SectionHeader
            eyebrow={t.aboutEyebrow}
            title={`${t.aboutTitlePrefix} ${schoolName}`}
            subtitle={t.aboutSubtitle}
          />

          <div className="grid lg:grid-cols-12 gap-10 items-center mb-12">
            <div className="lg:col-span-6 space-y-6">
              <Reveal>
                <div className="relative p-7 sm:p-8 rounded-3xl bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 shadow-lg">
                  <div className="flex items-center gap-4 mb-4">
                    <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-teal-600 to-teal-500 flex items-center justify-center shadow-md">
                      <Medal className="w-6 h-6 text-white" />
                    </div>
                    <h3 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">{t.missionTitle}</h3>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{mission}</p>
                </div>
              </Reveal>

              <Reveal delay={100}>
                <div className="relative p-7 sm:p-8 rounded-3xl bg-gradient-to-br from-navy-600 to-teal-700 text-white border border-white/10 shadow-lg">
                  <div className="flex items-center gap-4 mb-4">
                    <div className="w-12 h-12 rounded-xl bg-gold-500 flex items-center justify-center shadow-md">
                      <Compass className="w-6 h-6 text-navy-900" />
                    </div>
                    <h3 className="text-xl sm:text-2xl font-bold">{t.visionTitle}</h3>
                  </div>
                  <p className="text-slate-100/90 leading-relaxed">{vision}</p>
                </div>
              </Reveal>
            </div>

            <Reveal delay={150} className="lg:col-span-6">
              <div className="relative h-[420px] sm:h-[460px] rounded-3xl overflow-hidden shadow-2xl group border border-slate-200 dark:border-slate-700">
                <Image
                  src="/school-group-2.png"
                  alt="Yekatit 25/67 School Students"
                  fill
                  sizes="(max-width: 1024px) 100vw, 50vw"
                  className="object-cover group-hover:scale-105 transition-transform duration-700"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-navy-900/75 via-transparent to-transparent" />
                <div className="absolute bottom-5 left-5 right-5">
                  <div className="px-5 py-3.5 rounded-2xl bg-white/15 backdrop-blur-md border border-white/25 text-white text-sm font-medium">
                    {t.campusCaption}
                  </div>
                </div>
              </div>
            </Reveal>
          </div>

          {/* School Profile Facts */}
          {schoolFacts.length > 0 && (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
              {schoolFacts.map((fact, idx) => (
                <Reveal key={fact.label} delay={idx * 60}>
                  <div className="h-full p-5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 shadow-sm">
                    <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                      {fact.label}
                    </div>
                    <div className="text-base sm:text-lg font-bold text-slate-900 dark:text-white break-words">
                      {fact.value}
                    </div>
                  </div>
                </Reveal>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Academics & Departments */}
      <section
        id="academics"
        className="scroll-mt-24 py-24 px-5 sm:px-6 bg-white dark:bg-slate-900/60 border-y border-slate-200 dark:border-slate-800"
      >
        <div className="max-w-7xl mx-auto">
          <SectionHeader
            eyebrow={t.academicsEyebrow}
            title={t.academicsTitle}
            subtitle={t.academicsSubtitle}
          />

          {/* Interactive Grade Selector */}
          <div className="flex flex-wrap justify-center gap-3 mb-10" role="tablist" aria-label="Grade Levels">
            {grades.map((g, index) => {
              const selected = index === selectedGradeIdx;
              return (
                <button
                  key={g.grade}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setSelectedGradeIdx(index)}
                  className={`px-5 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                    selected
                      ? 'bg-gradient-to-r from-navy-600 to-teal-600 text-white shadow-md'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {g.grade}
                </button>
              );
            })}
          </div>

          {/* Highlighted Grade Panel */}
          {activeGrade && (
            <Reveal className="mb-14">
              <div className="rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/90 shadow-xl grid lg:grid-cols-12">
                <div className="lg:col-span-5 relative min-h-[260px]">
                  <Image
                    src={activeGrade.image}
                    alt={activeGrade.grade}
                    fill
                    sizes="(max-width: 1024px) 100vw, 42vw"
                    className="object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-navy-900/70 via-navy-900/20 to-transparent" />
                  <div className="absolute bottom-5 left-5 right-5 flex items-center justify-between">
                    <span className="px-3.5 py-1.5 rounded-full bg-gold-500 text-navy-900 text-xs font-bold">
                      {activeGrade.track[language]}
                    </span>
                  </div>
                </div>
                <div className="lg:col-span-7 p-7 sm:p-10 flex flex-col justify-center">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-11 h-11 rounded-xl bg-teal-600 flex items-center justify-center text-white shadow-md">
                      <GraduationCap className="w-6 h-6" />
                    </div>
                    <h3 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
                      {activeGrade.grade}
                    </h3>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed mb-6">
                    {activeGrade.description}
                  </p>
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
                      {t.subjectsLabel}
                    </div>
                    {activeGrade.subjects.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {activeGrade.subjects.map((sub) => (
                          <span
                            key={sub.subject_id}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                          >
                            <BookOpen className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                            <span>{sub.subject_name}</span>
                            {sub.credit_hour ? (
                              <span className="text-slate-400">
                                ({sub.credit_hour} {t.creditHours})
                              </span>
                            ) : null}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-slate-500 dark:text-slate-400">{t.noSubjectsFallback}</p>
                    )}
                  </div>
                </div>
              </div>
            </Reveal>
          )}

          {/* Active Academic Departments (when returned by backend) */}
          {departments.length > 0 && (
            <div>
              <Reveal>
                <h3 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white text-center mb-6">
                  {t.departmentsTitle}
                </h3>
              </Reveal>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {departments.map((dept, idx) => (
                  <Reveal key={dept.department_id} delay={idx * 60}>
                    <div className="h-full p-5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 flex items-start gap-4">
                      <div className="w-10 h-10 rounded-xl bg-navy-600 text-gold-400 flex items-center justify-center flex-shrink-0">
                        <Building2 className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="font-bold text-slate-900 dark:text-white">{dept.name}</h4>
                          {dept.code && (
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-teal-100 dark:bg-teal-900/50 text-teal-700 dark:text-teal-300">
                              {dept.code}
                            </span>
                          )}
                        </div>
                        {dept.description && (
                          <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
                            {dept.description}
                          </p>
                        )}
                      </div>
                    </div>
                  </Reveal>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Campus & Portal */}
      <section id="campus" className="scroll-mt-24 py-24 px-5 sm:px-6">
        <div className="max-w-7xl mx-auto">
          <SectionHeader eyebrow={t.campusEyebrow} title={t.campusTitle} subtitle={t.campusSubtitle} />

          <div className="grid lg:grid-cols-12 gap-10 items-center">
            <Reveal className="lg:col-span-6">
              <div className="relative">
                <div className="relative h-[380px] sm:h-[420px] rounded-3xl overflow-hidden shadow-2xl border border-slate-200 dark:border-slate-700 group">
                  <Image
                    src="/school-group-3.png"
                    alt="Yekatit 25/67 Campus and Students"
                    fill
                    sizes="(max-width: 1024px) 100vw, 50vw"
                    className="object-cover group-hover:scale-105 transition-transform duration-700"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-navy-900/60 via-transparent to-transparent" />
                </div>
                <div className="hidden sm:block absolute -bottom-6 -right-4 w-48 h-32 rounded-2xl overflow-hidden shadow-2xl border-4 border-white dark:border-slate-800">
                  <Image src="/school-group-1.png" alt="Students collaborating" width={192} height={128} className="w-full h-full object-cover" />
                </div>
              </div>
            </Reveal>

            <div className="lg:col-span-6 space-y-5">
              {t.campusHighlights.map((item, i) => {
                const Icon = campusIcons[i % campusIcons.length];
                return (
                  <Reveal key={item.title} delay={i * 100}>
                    <div className="flex gap-5 p-6 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 hover:border-teal-500/50 transition-all shadow-sm hover:shadow-md">
                      <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-teal-600 to-teal-500 flex items-center justify-center flex-shrink-0 shadow-md">
                        <Icon className="w-6 h-6 text-white" />
                      </div>
                      <div>
                        <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-1">{item.title}</h3>
                        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{item.text}</p>
                      </div>
                    </div>
                  </Reveal>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* School Policies & Guidelines */}
      <section
        id="policies"
        className="scroll-mt-24 py-24 px-5 sm:px-6 bg-white dark:bg-slate-900/60 border-y border-slate-200 dark:border-slate-800"
      >
        <div className="max-w-7xl mx-auto">
          <SectionHeader eyebrow={t.policiesEyebrow} title={t.policiesTitle} subtitle={t.policiesSubtitle} />

          {policyTypes.length > 2 && (
            <div className="flex flex-wrap justify-center gap-2.5 mb-10">
              {policyTypes.map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setPolicyFilter(type)}
                  className={`px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-wider transition-colors ${
                    policyFilter === type
                      ? 'bg-teal-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {type.replace(/_/g, ' ')}
                </button>
              ))}
            </div>
          )}

          <div className="grid md:grid-cols-3 gap-6">
            {filteredPolicies.map((policy, idx) => (
              <Reveal key={policy.policy_id} delay={idx * 80}>
                <article className="h-full p-7 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-4">
                      <span className="px-3 py-1 rounded-full text-[11px] font-semibold uppercase tracking-wider bg-navy-100 dark:bg-navy-500/30 text-navy-700 dark:text-gold-300">
                        {policy.policy_type.replace(/_/g, ' ')}
                      </span>
                      <FileText className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                    </div>
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2.5">{policy.policy_name}</h3>
                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{policy.content}</p>
                  </div>
                  {formatYear(policy.effective_date) && (
                    <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-700 text-xs text-slate-500 dark:text-slate-400">
                      {t.effectiveFrom}: {new Date(policy.effective_date).toLocaleDateString()}
                    </div>
                  )}
                </article>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Banner */}
      <section className="relative py-20 px-5 sm:px-6 overflow-hidden bg-gradient-to-r from-navy-800 via-navy-700 to-teal-800">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_right,rgba(244,185,66,0.15),transparent_55%)]" />
        <div className="max-w-4xl mx-auto relative text-center">
          <Reveal>
            <CalendarDays className="w-11 h-11 text-gold-400 mx-auto mb-5" />
            <h2 className="text-3xl md:text-5xl font-bold text-white mb-4">{t.ctaTitle}</h2>
            <p className="text-base md:text-lg text-slate-200 mb-9 max-w-2xl mx-auto">{t.ctaSubtitle}</p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <a
                href="#contact"
                className="w-full sm:w-auto px-8 py-4 bg-gradient-to-r from-gold-500 to-gold-400 text-navy-900 font-bold rounded-xl hover:from-gold-400 hover:to-gold-300 transition-all shadow-xl flex items-center justify-center gap-2.5 group"
              >
                {t.ctaPrimary}
                <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
              </a>
              <Link
                href="/login"
                className="w-full sm:w-auto px-8 py-4 bg-white/10 text-white font-semibold rounded-xl border border-white/25 backdrop-blur-md hover:bg-white/20 transition-all flex items-center justify-center gap-2"
              >
                {t.ctaSecondary}
              </Link>
            </div>
          </Reveal>
        </div>
      </section>

      {/* Contact & Inquiry Composer */}
      <section id="contact" className="scroll-mt-24 py-24 px-5 sm:px-6">
        <div className="max-w-7xl mx-auto">
          <SectionHeader eyebrow={t.contactEyebrow} title={t.contactTitle} subtitle={t.contactSubtitle} />

          <div className="grid lg:grid-cols-12 gap-10 items-start">
            {/* Contact cards */}
            <div className="lg:col-span-5 space-y-4">
              {[
                { icon: School, label: schoolName, value: locationMeta || tagline },
                { icon: MapPin, label: 'Address', value: address },
                { icon: Phone, label: 'Phone', value: phone, href: `tel:${phone.replace(/\s+/g, '')}` },
                { icon: Mail, label: 'Email', value: email, href: `mailto:${email}` },
                { icon: Clock, label: t.officeHoursLabel, value: t.officeHoursValue },
              ].map(({ icon: Icon, label, value, href }, idx) => (
                <Reveal key={label} delay={idx * 70}>
                  <div className="flex items-start gap-4 p-5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 shadow-sm">
                    <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-teal-600 to-teal-500 flex items-center justify-center flex-shrink-0 shadow-md">
                      <Icon className="w-5 h-5 text-white" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">{label}</h3>
                      {href ? (
                        <a
                          href={href}
                          className="text-sm text-teal-700 dark:text-teal-300 hover:underline break-all"
                        >
                          {value}
                        </a>
                      ) : (
                        <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">{value}</p>
                      )}
                    </div>
                  </div>
                </Reveal>
              ))}
            </div>

            {/* Interactive Inquiry Form */}
            <Reveal delay={120} className="lg:col-span-7">
              <div className="p-7 sm:p-9 rounded-3xl bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 shadow-xl">
                <h3 className="text-2xl font-bold text-slate-900 dark:text-white mb-1.5">{t.inquiryTitle}</h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 mb-6">{t.inquirySubtitle}</p>

                {inquiryPrepared ? (
                  <div className="space-y-5">
                    <div className="p-5 rounded-2xl bg-teal-50 dark:bg-teal-900/30 border border-teal-200 dark:border-teal-700/60 flex items-start gap-3">
                      <CheckCircle2 className="w-6 h-6 text-teal-600 dark:text-teal-400 flex-shrink-0 mt-0.5" />
                      <div>
                        <h4 className="font-bold text-slate-900 dark:text-white">{t.form.successTitle}</h4>
                        <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">{t.form.successDesc}</p>
                      </div>
                    </div>

                    <pre className="p-4 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap font-sans leading-relaxed">
                      {inquiryPrepared}
                    </pre>

                    <div className="flex flex-wrap gap-3">
                      <a
                        href={mailtoHref}
                        className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-teal-600 to-teal-500 text-white text-sm font-semibold shadow-md hover:from-teal-700 hover:to-teal-600 transition-all"
                      >
                        <Send className="w-4 h-4" />
                        {t.form.sendEmail}
                      </a>
                      <button
                        type="button"
                        onClick={handleCopySummary}
                        className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-slate-300 dark:border-slate-600 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                      >
                        <Copy className="w-4 h-4" />
                        {copiedSummary ? t.form.copied : t.form.copyText}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setInquiryPrepared(null);
                          setInquiryMessage('');
                        }}
                        className="px-4 py-3 text-sm font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
                      >
                        {t.form.reset}
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleInquirySubmit} className="space-y-4">
                    <div className="grid sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                          {t.form.name}
                        </label>
                        <input
                          type="text"
                          value={inquiryName}
                          onChange={(e) => setInquiryName(e.target.value)}
                          placeholder={t.form.namePlaceholder}
                          className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 px-4 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                          {t.form.contact}
                        </label>
                        <input
                          type="text"
                          value={inquiryContact}
                          onChange={(e) => setInquiryContact(e.target.value)}
                          placeholder={t.form.contactPlaceholder}
                          className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 px-4 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                        />
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                          {t.form.topic}
                        </label>
                        <select
                          value={inquiryTopic}
                          onChange={(e) => setInquiryTopic(e.target.value)}
                          className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 px-4 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                        >
                          {t.form.topics.map((topic) => (
                            <option key={topic} value={topic}>
                              {topic}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                          {t.form.grade}
                        </label>
                        <select
                          value={inquiryGrade}
                          onChange={(e) => setInquiryGrade(e.target.value)}
                          className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 px-4 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                        >
                          {t.form.grades.map((grade) => (
                            <option key={grade} value={grade}>
                              {grade}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                        {t.form.message}
                      </label>
                      <textarea
                        rows={4}
                        value={inquiryMessage}
                        onChange={(e) => setInquiryMessage(e.target.value)}
                        placeholder={t.form.messagePlaceholder}
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 px-4 py-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                      />
                    </div>

                    {inquiryError && (
                      <p className="text-sm text-red-600 dark:text-red-400" role="alert">
                        {inquiryError}
                      </p>
                    )}

                    <button
                      type="submit"
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3 rounded-xl bg-gradient-to-r from-navy-600 to-teal-600 hover:from-navy-700 hover:to-teal-700 text-white text-sm font-semibold shadow-lg transition-all"
                    >
                      <Send className="w-4 h-4" />
                      {t.form.submit}
                    </button>
                  </form>
                )}
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="relative bg-navy-900 text-slate-300 py-16 px-5 sm:px-6 overflow-hidden border-t border-white/10">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(15,82,87,0.25),transparent_60%)]" />
        <div className="max-w-7xl mx-auto relative">
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-10 mb-12">
            <div>
              <div className="mb-4">
                <BrandLogo light />
              </div>
              <p className="text-sm text-slate-400 leading-relaxed">{tagline}</p>
            </div>

            <div>
              <h4 className="text-white font-bold mb-4 text-sm uppercase tracking-wider">{t.footerQuickLinks}</h4>
              <div className="flex flex-col gap-2.5">
                {t.nav.map((link) => (
                  <a
                    key={link.href}
                    href={link.href}
                    className="text-sm text-slate-400 hover:text-gold-400 transition-colors w-fit"
                  >
                    {link.label}
                  </a>
                ))}
              </div>
            </div>

            <div>
              <h4 className="text-white font-bold mb-4 text-sm uppercase tracking-wider">{t.footerContact}</h4>
              <div className="flex flex-col gap-2.5 text-sm text-slate-400">
                <span className="flex items-start gap-2">
                  <MapPin className="w-4 h-4 flex-shrink-0 mt-0.5 text-teal-400" />
                  <span>{address}</span>
                </span>
                <a href={`tel:${phone.replace(/\s+/g, '')}`} className="flex items-center gap-2 hover:text-gold-400 transition-colors w-fit">
                  <Phone className="w-4 h-4 text-teal-400" /> {phone}
                </a>
                <a href={`mailto:${email}`} className="flex items-center gap-2 hover:text-gold-400 transition-colors w-fit">
                  <Mail className="w-4 h-4 text-teal-400" /> {email}
                </a>
              </div>
            </div>

            <div>
              <h4 className="text-white font-bold mb-4 text-sm uppercase tracking-wider">{t.footerPortals}</h4>
              <p className="text-sm text-slate-400 mb-4 leading-relaxed">{t.footerPortalDesc}</p>
              <Link
                href="/login"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-sm font-semibold transition-colors"
              >
                {t.login}
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

          <div className="pt-8 border-t border-white/10 flex flex-col md:flex-row items-center justify-between gap-4 text-sm text-slate-400">
            <p>
              &copy; {new Date().getFullYear()} {schoolName}. All rights reserved.
            </p>
            <div className="flex items-center gap-6">
              <button
                type="button"
                onClick={() => setLegalModal('terms')}
                className="hover:text-gold-400 transition-colors"
              >
                {t.terms}
              </button>
              <button
                type="button"
                onClick={() => setLegalModal('privacy')}
                className="hover:text-gold-400 transition-colors"
              >
                {t.privacy}
              </button>
              <a href="#contact" className="hover:text-gold-400 transition-colors">
                {t.nav[4].label}
              </a>
            </div>
          </div>
        </div>
      </footer>

      {/* Legal Info Modal */}
      {legalModal && (
        <div
          className="fixed inset-0 z-[200] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="legal-modal-title"
          onClick={() => setLegalModal(null)}
        >
          <div
            className="max-w-lg w-full rounded-3xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-7 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 id="legal-modal-title" className="text-xl font-bold text-slate-900 dark:text-white">
                {legalModal === 'terms' ? t.terms : t.privacy}
              </h3>
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700"
                aria-label={t.close}
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-6">
              {legalModal === 'terms'
                ? `${schoolName} provides this public information portal and connected academic dashboards for students, parents, teachers, and authorized staff. Portal accounts are issued by the school administration and must be used responsibly in accordance with school academic and conduct policies.`
                : `${schoolName} respects student, parent, and staff privacy. Academic, attendance, and administrative records are accessible only to authenticated, role-authorized users through secure school portal accounts. Public inquiries are used solely to respond to admissions or general requests.`}
            </p>
            <button
              type="button"
              onClick={() => setLegalModal(null)}
              className="w-full py-2.5 rounded-xl bg-navy-600 hover:bg-navy-700 text-white text-sm font-semibold transition-colors"
            >
              {t.close}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
