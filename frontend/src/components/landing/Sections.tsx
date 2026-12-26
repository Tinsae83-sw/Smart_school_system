'use client';

import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  Users,
  GraduationCap,
  Calendar,
  BarChart3,
  BookOpenCheck,
  BookOpen,
  Video,
  MessageSquare,
  Building2,
  Wallet,
  Fingerprint,
  Bell,
  Lightbulb,
  CheckCircle2,
  ArrowRight,
  UserRound,
  HeartHandshake,
  Landmark,
  ShieldCheck,
  Sparkles,
  Copy,
  Check,
  Mail,
  Send,
  Clock,
  type LucideIcon,
} from 'lucide-react';
import { Reveal, SectionHeader } from './Reveal';

/* ---------------- Stats band ---------------- */

const statIcons: LucideIcon[] = [Users, GraduationCap, BookOpenCheck, Building2];

export function StatsBand({ stats }: { stats: { label: string; value: string }[] }) {
  return (
    <section className="relative z-20 px-4 sm:px-6 lg:px-8 pt-2 sm:pt-0 sm:-mt-2">
      <div className="max-w-7xl mx-auto">
        <div className="rounded-2xl sm:rounded-3xl border border-[var(--color-border)] bg-[var(--color-border)] shadow-[0_10px_32px_rgb(13_22_40/6%)] dark:shadow-[0_12px_40px_rgb(0_0_0/30%)] overflow-hidden">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-px">
            {stats.map((s, i) => {
              const Icon = statIcons[i % statIcons.length];
              return (
                <Reveal
                  key={s.label}
                  delay={i * 75}
                  className="group flex flex-col sm:flex-row items-center justify-center gap-2.5 sm:gap-4 px-4 py-5 sm:px-5 sm:py-8 bg-[var(--color-surface)] dark:bg-navy-800/95 hover:bg-teal-500/[0.03] transition-colors"
                >
                  <span className="flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-xl sm:rounded-2xl bg-teal-500/10 text-teal-600 dark:text-teal-300 transition-transform duration-300 group-hover:scale-110 shrink-0">
                    <Icon className="h-4 w-4 sm:h-5 sm:w-5" />
                  </span>
                  <div className="text-center sm:text-left">
                    <p className="text-xl sm:text-3xl font-bold tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-teal-600 to-navy-600 dark:from-teal-300 dark:to-gold-300">
                      {s.value}
                    </p>
                    <p className="mt-0.5 text-[11px] sm:text-sm font-medium text-[var(--color-muted)]">{s.label}</p>
                  </div>
                </Reveal>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------------- About ---------------- */

const aboutPoints = [
  'Unified management of students, staff, classes, and departments',
  'Real-time communication between school, teachers, students, and parents',
  'Data-driven insights for sharper academic and administrative decisions',
];

export function About({
  schoolName,
  mission,
  vision,
}: {
  schoolName: string;
  mission: string;
  vision?: string;
}) {
  return (
    <section id="about" className="section scroll-mt-24">
      <div className="section-inner">
        <div className="grid lg:grid-cols-12 gap-12 lg:gap-14 items-center">
          {/* Visual Column */}
          <Reveal className="relative lg:col-span-6 order-2 lg:order-1">
            <div className="relative">
              <div className="pointer-events-none absolute -inset-4 bg-gradient-to-br from-teal-500/20 via-transparent to-gold-500/20 blur-2xl rounded-[2.5rem]" />
              <div className="relative rounded-[2rem] overflow-hidden border border-[var(--color-border)] shadow-[var(--shadow-lift)] sss-image-frame bg-[var(--color-surface)] p-2">
                <div className="relative rounded-[1.5rem] overflow-hidden">
                  <Image
                    src="/hero-african.jpg"
                    alt={`${schoolName} students studying and collaborating`}
                    width={960}
                    height={640}
                    sizes="(max-width: 1024px) 100vw, 48vw"
                    className="w-full h-[270px] sm:h-[400px] lg:h-[430px] object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-navy-900/75 via-navy-900/10 to-transparent" />
                  <div className="absolute bottom-3.5 left-3.5 right-3.5 sm:bottom-5 sm:left-5 sm:right-5 flex items-center gap-3 rounded-xl sm:rounded-2xl bg-white/92 dark:bg-navy-900/90 backdrop-blur-md px-3.5 py-3 sm:px-4 sm:py-3.5 border border-white/50 dark:border-white/10 shadow-lg">
                    <span className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl bg-gradient-to-br from-teal-500 to-teal-700 flex items-center justify-center shrink-0 shadow-md">
                      <GraduationCap className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-bold text-[var(--color-text-strong)] truncate">
                        Digital transformation in education
                      </p>
                      <p className="text-[11px] sm:text-xs text-[var(--color-muted)] truncate">{schoolName}</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Floating Stat Badge */}
              <div className="absolute top-4 right-4 sm:-top-5 sm:-right-5 sm:animate-float">
                <div className="rounded-xl sm:rounded-2xl bg-navy-800/95 dark:bg-navy-700 text-white px-3.5 py-2 sm:px-5 sm:py-3.5 shadow-xl border border-white/10 backdrop-blur-md">
                  <p className="text-lg sm:text-2xl font-bold text-gold-400 leading-none">24/7</p>
                  <p className="mt-0.5 sm:mt-1 text-[10px] sm:text-[11px] font-medium text-navy-100/85">Always connected</p>
                </div>
              </div>
            </div>
          </Reveal>

          {/* Copy Column */}
          <div className="lg:col-span-6 order-1 lg:order-2">
            <Reveal>
              <SectionHeader
                align="left"
                eyebrow="About the Platform"
                title={`The digital backbone of ${schoolName}`}
                subtitle="Smart School Connect brings every part of school life — academics, attendance, communication, and administration — into one calm, modern workspace."
              />
            </Reveal>

            <Reveal delay={100}>
              <ul className="space-y-3.5 mb-7">
                {aboutPoints.map((point) => (
                  <li key={point} className="flex items-start gap-3">
                    <span className="mt-0.5 w-6 h-6 rounded-full bg-teal-500/12 text-teal-600 dark:text-teal-300 flex items-center justify-center shrink-0">
                      <CheckCircle2 className="w-4 h-4" />
                    </span>
                    <span className="text-[15px] text-[var(--color-text)] leading-relaxed">{point}</span>
                  </li>
                ))}
              </ul>

              <div className="grid sm:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-teal-500/20 bg-teal-500/[0.05] p-5">
                  <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-teal-700 dark:text-teal-300 mb-2">
                    Our Mission
                  </p>
                  <p className="text-xs sm:text-[13px] text-[var(--color-muted)] leading-relaxed">{mission}</p>
                </div>
                <div className="rounded-2xl border border-gold-500/25 bg-gold-500/[0.06] p-5">
                  <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-gold-700 dark:text-gold-300 mb-2">
                    Our Vision
                  </p>
                  <p className="text-xs sm:text-[13px] text-[var(--color-muted)] leading-relaxed">
                    {vision ||
                      'Empowering every student with the knowledge, character, and digital readiness to thrive in university and society.'}
                  </p>
                </div>
              </div>
            </Reveal>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------------- Features (Interactive Bento) ---------------- */

type FeatureCategory = 'All' | 'Academics' | 'Operations' | 'Communication';

type Feature = {
  icon: LucideIcon;
  title: string;
  description: string;
  category: Exclude<FeatureCategory, 'All'>;
  tint: string;
  featured?: boolean;
};

const featureCategories: FeatureCategory[] = ['All', 'Academics', 'Operations', 'Communication'];

const features: Feature[] = [
  {
    icon: BarChart3,
    title: 'Performance Tracking & Analytics',
    description: 'Live grades, digital transcripts, automated report cards, and class-wide progress analytics for every learner.',
    category: 'Academics',
    tint: 'from-teal-500 to-navy-600',
    featured: true,
  },
  {
    icon: Fingerprint,
    title: 'Smart & Face Attendance',
    description: 'Digital attendance registers paired with fast face recognition support, trend summaries, and instant absence alerts.',
    category: 'Operations',
    tint: 'from-teal-700 to-teal-500',
    featured: true,
  },
  {
    icon: Users,
    title: 'Student Management',
    description: 'Complete records, admissions, class placement, and profile tracking in one place.',
    category: 'Operations',
    tint: 'from-teal-500 to-teal-700',
  },
  {
    icon: HeartHandshake,
    title: 'Parent Portal',
    description: 'Follow grades, attendance, fees, conduct, and updates from any device.',
    category: 'Communication',
    tint: 'from-gold-500 to-orange-500',
  },
  {
    icon: GraduationCap,
    title: 'Teacher Portal',
    description: 'Lesson planning, grading, evaluations, attendance, and class messaging.',
    category: 'Academics',
    tint: 'from-navy-500 to-navy-700',
  },
  {
    icon: Calendar,
    title: 'Timetable & Scheduling',
    description: 'Class timetables, academic calendar, exam schedules, and school events.',
    category: 'Operations',
    tint: 'from-navy-600 to-teal-600',
  },
  {
    icon: BookOpenCheck,
    title: 'Assignments & Exams',
    description: 'Create, distribute, and grade coursework and exams with file submissions.',
    category: 'Academics',
    tint: 'from-orange-500 to-gold-600',
  },
  {
    icon: BookOpen,
    title: 'Lesson Plans & Library',
    description: 'Structured lesson plans, teaching materials, and a shared digital library.',
    category: 'Academics',
    tint: 'from-teal-700 to-teal-500',
  },
  {
    icon: Video,
    title: 'Online Classes',
    description: 'Schedule and run live virtual classes with built-in session attendance.',
    category: 'Academics',
    tint: 'from-navy-700 to-teal-600',
  },
  {
    icon: MessageSquare,
    title: 'Real-Time Messaging',
    description: 'Secure direct conversations and school-wide announcements that keep everyone aligned.',
    category: 'Communication',
    tint: 'from-teal-800 to-navy-600',
  },
  {
    icon: Bell,
    title: 'Notifications & Alerts',
    description: 'Timely alerts for attendance, new grades, deadlines, and urgent notices.',
    category: 'Communication',
    tint: 'from-gold-500 to-teal-600',
  },
  {
    icon: Wallet,
    title: 'Finance & Fee Management',
    description: 'Fee structures, digital receipts, budgets, income, and expenditure tracking.',
    category: 'Operations',
    tint: 'from-gold-600 to-navy-600',
  },
  {
    icon: Building2,
    title: 'School Administration',
    description: 'Departments, staff management, academic programs, and central settings.',
    category: 'Operations',
    tint: 'from-teal-600 to-teal-800',
  },
  {
    icon: Lightbulb,
    title: 'AI Recommendations',
    description: 'Surface helpful learning patterns and insights to support informed decisions.',
    category: 'Academics',
    tint: 'from-navy-600 to-teal-500',
  },
];

export function Features() {
  const [activeCategory, setActiveCategory] = useState<FeatureCategory>('All');
  const visibleFeatures =
    activeCategory === 'All' ? features : features.filter((f) => f.category === activeCategory);

  return (
    <section
      id="features"
      className="section scroll-mt-24 bg-[var(--color-surface-muted)]/50 dark:bg-navy-900/40 border-y border-[var(--color-border)]/70"
    >
      <div className="section-inner">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6 mb-10 md:mb-12">
          <div className="max-w-2xl">
            <div className="mb-4">
              <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-[11px] font-semibold tracking-[0.14em] uppercase border bg-teal-500/10 text-teal-700 dark:text-teal-300 border-teal-500/20">
                <Sparkles className="w-3.5 h-3.5 text-gold-500" />
                Platform Features
              </span>
            </div>
            <h2 className="text-3xl sm:text-4xl lg:text-[2.85rem] font-bold tracking-[-0.03em] leading-[1.12] text-[var(--color-text-strong)]">
              Everything a modern school needs
            </h2>
            <p className="mt-3 text-base sm:text-lg text-[var(--color-muted)] leading-relaxed">
              Integrated modules built to work together — less paperwork, fewer spreadsheets, zero communication gaps.
            </p>
          </div>

          {/* Filter Pills */}
          <div className="flex flex-nowrap overflow-x-auto gap-1.5 p-1.5 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] shadow-sm self-start md:self-auto w-full md:w-auto max-w-full [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {featureCategories.map((cat) => {
              const active = activeCategory === cat;
              return (
                <button
                  key={cat}
                  onClick={() => setActiveCategory(cat)}
                  className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all duration-200 cursor-pointer ${
                    active
                      ? 'bg-teal-600 text-white shadow-sm'
                      : 'text-[var(--color-muted)] hover:text-[var(--color-text-strong)] hover:bg-[var(--color-surface-muted)]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5">
          {visibleFeatures.map((f, i) => {
            const isWide = activeCategory === 'All' && f.featured;
            return (
              <Reveal
                key={f.title}
                delay={(i % 4) * 55}
                className={isWide ? 'sm:col-span-2' : ''}
              >
                <div
                  className={`group relative h-full rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 sm:p-6 sss-card overflow-hidden flex flex-col ${
                    isWide ? 'justify-between bg-gradient-to-br from-[var(--color-surface)] via-[var(--color-surface)] to-teal-500/[0.06]' : ''
                  }`}
                >
                  <div className="pointer-events-none absolute -top-14 -right-14 w-36 h-36 rounded-full bg-teal-500/10 blur-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
                  <div>
                    <div className="flex items-start justify-between gap-3 mb-5">
                      <div
                        className={`relative w-11 h-11 rounded-xl bg-gradient-to-br ${f.tint} flex items-center justify-center shadow-md group-hover:scale-110 group-hover:-rotate-3 transition-transform duration-300`}
                      >
                        <f.icon className="w-5 h-5 text-white" strokeWidth={2} />
                      </div>
                      <span className="rounded-full bg-[var(--color-surface-muted)] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                        {f.category}
                      </span>
                    </div>
                    <h3
                      className={`font-bold text-[var(--color-text-strong)] mb-2 group-hover:text-teal-700 dark:group-hover:text-teal-300 transition-colors ${
                        isWide ? 'text-xl' : 'text-[15px]'
                      }`}
                    >
                      {f.title}
                    </h3>
                    <p className="text-sm text-[var(--color-muted)] leading-relaxed">{f.description}</p>
                  </div>
                  {isWide && (
                    <div className="mt-5 pt-4 border-t border-[var(--color-border)]/70 flex items-center justify-between text-xs font-semibold text-teal-600 dark:text-teal-400">
                      <span>Core Ecosystem Module</span>
                      <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                    </div>
                  )}
                </div>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ---------------- How it works ---------------- */

const steps = [
  {
    icon: Building2,
    role: 'School Administrators',
    title: 'Set up & configure',
    text: 'Onboard students and staff, structure departments and sections, and publish the academic calendar.',
  },
  {
    icon: GraduationCap,
    role: 'Teachers',
    title: 'Teach & assess',
    text: 'Record daily attendance, grade assessments, share lesson plans, and message classes effortlessly.',
  },
  {
    icon: Users,
    role: 'Students',
    title: 'Learn & engage',
    text: 'Access study resources, submit assignments, track results, and stay connected with teachers.',
  },
  {
    icon: HeartHandshake,
    role: 'Parents',
    title: 'Monitor & support',
    text: 'Follow attendance, grades, fee receipts, and announcements from any phone or computer.',
  },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" className="section scroll-mt-24">
      <div className="section-inner">
        <SectionHeader
          eyebrow="How It Works"
          title="One platform, four connected journeys"
          subtitle="Every member of the school community works from the same live source of truth — keeping everyone effortlessly in sync."
        />
        <div className="relative grid md:grid-cols-2 xl:grid-cols-4 gap-5">
          {/* Connector track on xl */}
          <div className="hidden xl:block absolute top-14 left-[12%] right-[12%] h-[2px] bg-gradient-to-r from-teal-500/40 via-gold-500/40 to-teal-500/40" />

          {steps.map((step, i) => (
            <Reveal key={step.role} delay={i * 90} className="relative">
              <div className="group h-full rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 sm:p-6 sss-card flex items-start gap-4 text-left sm:flex-col sm:items-center sm:text-center sm:gap-0">
                <div className="relative w-14 h-14 sm:w-16 sm:h-16 sm:mx-auto sm:mb-5 shrink-0">
                  <span className="absolute inset-0 rounded-2xl bg-teal-500/15 rotate-6 group-hover:rotate-12 transition-transform duration-300" />
                  <span className="relative w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-br from-teal-600 to-navy-700 flex items-center justify-center shadow-lg">
                    <step.icon className="w-6 h-6 sm:w-7 sm:h-7 text-white" />
                  </span>
                  <span className="absolute -top-2 -right-2 w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-gold-500 text-navy-900 text-[11px] sm:text-xs font-bold flex items-center justify-center shadow ring-2 ring-[var(--color-surface)]">
                    {i + 1}
                  </span>
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-teal-600 dark:text-teal-400 mb-1 sm:mb-1.5">
                    {step.role}
                  </p>
                  <h3 className="text-base sm:text-lg font-bold text-[var(--color-text-strong)] mb-1.5 sm:mb-2">{step.title}</h3>
                  <p className="text-[13px] sm:text-sm text-[var(--color-muted)] leading-relaxed">{step.text}</p>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------------- Roles ---------------- */

const roles: { icon: LucideIcon; name: string; description: string; accent: string; highlights: string[] }[] = [
  {
    icon: ShieldCheck,
    name: 'Super Administrator',
    description: 'Platform-wide oversight, school onboarding, role permissions, and system health.',
    accent: 'bg-navy-700',
    highlights: ['Role & Access Control', 'Audit Logs', 'System Backups'],
  },
  {
    icon: Landmark,
    name: 'School Administrators',
    description: 'Principals, administrators, and registrars coordinate operations and student admissions.',
    accent: 'bg-teal-700',
    highlights: ['Admissions & Enrollment', 'Staff Directory', 'School Analytics'],
  },
  {
    icon: Building2,
    name: 'Vice Principals',
    description: 'Academic and administrative leadership with clear oversight across all programs.',
    accent: 'bg-teal-600',
    highlights: ['Academic Oversight', 'Operations Tracking', 'Policy Management'],
  },
  {
    icon: UserRound,
    name: 'Department Heads',
    description: 'Department coordination, grade approvals, lesson reviews, and teacher mentoring.',
    accent: 'bg-teal-800',
    highlights: ['Grade Approvals', 'Lesson Plan Review', 'Curriculum Resources'],
  },
  {
    icon: GraduationCap,
    name: 'Teachers',
    description: 'Tools for lesson planning, grading, evaluations, attendance, and parent messaging.',
    accent: 'bg-navy-600',
    highlights: ['Digital Attendance', 'Assignments & Grading', 'Online Classes'],
  },
  {
    icon: BookOpen,
    name: 'Students',
    description: 'Access learning materials, submit coursework, view grades, and check schedules.',
    accent: 'bg-gold-600',
    highlights: ['Course Materials', 'Grades & Transcripts', 'Timetable & Alerts'],
  },
  {
    icon: HeartHandshake,
    name: 'Parents',
    description: 'Monitor academic progress, attendance alerts, fee receipts, and school messages.',
    accent: 'bg-teal-700',
    highlights: ['Attendance Alerts', 'Fee Receipts', 'Direct Teacher Chat'],
  },
  {
    icon: Wallet,
    name: 'Financial Officers',
    description: 'Budget management, fee collection, income records, and transparent expenditures.',
    accent: 'bg-navy-600',
    highlights: ['Budget Allocation', 'Income & Expenses', 'Fee Reconciliation'],
  },
  {
    icon: Users,
    name: 'PTSA & SIC Members',
    description: 'School-community collaboration, governance tracking, and transparent communication.',
    accent: 'bg-teal-800',
    highlights: ['Meeting Records', 'Governance Oversight', 'Community Updates'],
  },
];

export function Roles() {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const selectedRole = roles[selectedIndex];
  const SelectedIcon = selectedRole.icon;

  return (
    <section
      id="roles"
      className="section scroll-mt-24 bg-[var(--color-surface-muted)]/50 dark:bg-navy-900/40 border-y border-[var(--color-border)]/70"
    >
      <div className="section-inner">
        <SectionHeader
          eyebrow="Who It's For"
          title="Built for every member of the school"
          subtitle="Dedicated portals and tailored permissions ensure every role gets exactly the workspace they need."
        />

        {/* Interactive Role Spotlight on Desktop */}
        <Reveal className="mb-8 hidden lg:block">
          <div className="rounded-3xl border border-[var(--color-border)] bg-[var(--color-surface)] p-7 shadow-[var(--shadow-card)] flex items-center justify-between gap-8">
            <div className="flex items-start gap-5 max-w-2xl">
              <div className={`w-16 h-16 rounded-2xl ${selectedRole.accent} flex items-center justify-center shrink-0 shadow-lg`}>
                <SelectedIcon className="w-8 h-8 text-white" />
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-teal-600 dark:text-teal-400 mb-1">
                  Dedicated Portal
                </p>
                <h3 className="text-2xl font-bold text-[var(--color-text-strong)]">{selectedRole.name}</h3>
                <p className="mt-1.5 text-[15px] text-[var(--color-muted)] leading-relaxed">{selectedRole.description}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 justify-end max-w-sm">
              {selectedRole.highlights.map((item) => (
                <span
                  key={item}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-500/8 border border-teal-500/15 text-xs font-semibold text-teal-700 dark:text-teal-300"
                >
                  <Check className="w-3.5 h-3.5" />
                  {item}
                </span>
              ))}
            </div>
          </div>
        </Reveal>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {roles.map((role, i) => {
            const isSelected = selectedIndex === i;
            return (
              <Reveal key={role.name} delay={(i % 3) * 65}>
                <button
                  type="button"
                  onClick={() => setSelectedIndex(i)}
                  className={`w-full text-left group flex items-start gap-4 rounded-2xl border p-5 h-full transition-all duration-200 cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--color-surface)] border-teal-500/60 shadow-[var(--shadow-card)] ring-1 ring-teal-500/20'
                      : 'bg-[var(--color-surface)] border-[var(--color-border)] hover:border-[var(--color-border-strong)] sss-card'
                  }`}
                >
                  <div
                    className={`w-12 h-12 rounded-xl ${role.accent} flex items-center justify-center shrink-0 shadow-md group-hover:scale-105 transition-transform duration-300`}
                  >
                    <role.icon className="w-6 h-6 text-white" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-[15px] font-bold text-[var(--color-text-strong)] mb-1 group-hover:text-teal-700 dark:group-hover:text-teal-300 transition-colors">
                      {role.name}
                    </h3>
                    <p className="text-xs sm:text-[13px] text-[var(--color-muted)] leading-relaxed">{role.description}</p>
                    {isSelected && (
                      <div className="mt-3 flex flex-wrap gap-1.5 lg:hidden">
                        {role.highlights.map((item) => (
                          <span
                            key={item}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-500/10 text-[10px] font-semibold text-teal-700 dark:text-teal-300"
                          >
                            <Check className="w-3 h-3" />
                            {item}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </button>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ---------------- Contact ---------------- */

export function Contact({
  schoolName,
  contactRows,
}: {
  schoolName: string;
  contactRows: { icon: LucideIcon; label: string; value: string }[];
}) {
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [message, setMessage] = useState('');
  const [copied, setCopied] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const emailRow = contactRows.find((r) => r.label.toLowerCase() === 'email');
  const targetEmail = emailRow?.value || '';

  const summary = `Inquiry for ${schoolName}\nName: ${name}\nContact: ${contact}\n\nMessage:\n${message}`;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !contact.trim() || !message.trim()) return;
    setSubmitted(true);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(summary);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <section id="contact" className="section scroll-mt-24">
      <div className="section-inner">
        <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          {/* Left: Info Cards */}
          <div className="lg:col-span-5">
            <SectionHeader
              align="left"
              eyebrow="Contact"
              title={`Get in touch with ${schoolName}`}
              subtitle="Questions about admissions, portals, or campus visits? Reach our school office directly."
            />

            <div className="space-y-4">
              {contactRows.map((row, i) => (
                <Reveal key={row.label} delay={i * 70}>
                  <div className="group flex items-start gap-4 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 sss-card">
                    <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-teal-500 to-teal-700 flex items-center justify-center shrink-0 shadow-md group-hover:scale-105 transition-transform">
                      <row.icon className="w-5 h-5 text-white" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold uppercase tracking-wider text-[var(--color-muted)]">{row.label}</p>
                      <p className="mt-0.5 text-sm sm:text-[15px] text-[var(--color-text-strong)] font-medium break-words">
                        {row.value}
                      </p>
                    </div>
                  </div>
                </Reveal>
              ))}

              <Reveal delay={240}>
                <div className="flex items-start gap-4 rounded-2xl border border-gold-500/25 bg-gold-500/[0.06] p-5">
                  <div className="w-11 h-11 rounded-xl bg-gold-500/20 text-gold-700 dark:text-gold-300 flex items-center justify-center shrink-0">
                    <Clock className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-gold-700 dark:text-gold-300">
                      Office Hours
                    </p>
                    <p className="mt-0.5 text-sm text-[var(--color-text-strong)] font-medium">
                      Monday – Friday · 8:00 AM – 4:30 PM
                    </p>
                  </div>
                </div>
              </Reveal>
            </div>
          </div>

          {/* Right: Quick Inquiry Composer */}
          <Reveal delay={120} className="lg:col-span-7">
            <div className="rounded-3xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 sm:p-8 shadow-[var(--shadow-card)]">
              <div className="flex items-center justify-between gap-4 mb-6">
                <div>
                  <h3 className="text-xl font-bold text-[var(--color-text-strong)]">Quick Inquiry</h3>
                  <p className="mt-1 text-sm text-[var(--color-muted)]">
                    Prepare a message for our admissions or administrative office.
                  </p>
                </div>
                <span className="hidden sm:flex h-11 w-11 items-center justify-center rounded-2xl bg-teal-500/10 text-teal-600 dark:text-teal-300 shrink-0">
                  <Mail className="w-5 h-5" />
                </span>
              </div>

              {submitted ? (
                <div className="rounded-2xl border border-teal-500/25 bg-teal-500/[0.05] p-6 space-y-4">
                  <div className="flex items-start gap-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-600 text-white shrink-0">
                      <CheckCircle2 className="w-5 h-5" />
                    </span>
                    <div>
                      <h4 className="text-base font-bold text-[var(--color-text-strong)]">Your inquiry is ready</h4>
                      <p className="text-sm text-[var(--color-muted)] mt-0.5">
                        Copy the summary below or open it directly in your email app.
                      </p>
                    </div>
                  </div>
                  <pre className="whitespace-pre-wrap rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] p-4 text-xs sm:text-sm text-[var(--color-text)] font-sans leading-relaxed">
                    {summary}
                  </pre>
                  <div className="flex flex-wrap gap-3">
                    {targetEmail && (
                      <a
                        href={`mailto:${targetEmail}?subject=${encodeURIComponent(`Inquiry: ${schoolName}`)}&body=${encodeURIComponent(summary)}`}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-600 text-white text-sm font-semibold hover:bg-teal-700 transition-colors"
                      >
                        <Send className="w-4 h-4" />
                        Open in Email App
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={handleCopy}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-[var(--color-text-strong)] text-sm font-semibold hover:bg-[var(--color-surface-muted)] transition-colors cursor-pointer"
                    >
                      {copied ? <Check className="w-4 h-4 text-teal-600" /> : <Copy className="w-4 h-4" />}
                      {copied ? 'Copied!' : 'Copy Summary'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSubmitted(false)}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium text-[var(--color-muted)] hover:text-[var(--color-text-strong)] cursor-pointer"
                    >
                      Edit Message
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="inq-name" className="label">Full Name</label>
                      <input
                        id="inq-name"
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Parent or student name"
                        className="input"
                      />
                    </div>
                    <div>
                      <label htmlFor="inq-contact" className="label">Email or Phone</label>
                      <input
                        id="inq-contact"
                        type="text"
                        required
                        value={contact}
                        onChange={(e) => setContact(e.target.value)}
                        placeholder="name@example.com or +251..."
                        className="input"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="inq-message" className="label">Message</label>
                    <textarea
                      id="inq-message"
                      rows={4}
                      required
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="How can our admissions or school office assist you?"
                      className="textarea resize-none"
                    />
                  </div>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
                    <button
                      type="submit"
                      className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-teal-600 text-white text-sm font-semibold shadow-md shadow-teal-900/20 hover:bg-teal-700 hover:-translate-y-0.5 transition-all cursor-pointer"
                    >
                      Prepare Inquiry
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <Link
                      href="/login"
                      className="text-sm font-semibold text-teal-600 dark:text-teal-400 hover:underline text-center sm:text-right"
                    >
                      Already have an account? Sign in →
                    </Link>
                  </div>
                </form>
              )}
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
