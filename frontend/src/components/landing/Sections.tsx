import Link from 'next/link';
import Image from 'next/image';
import {
  Users,
  GraduationCap,
  ClipboardList,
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
  type LucideIcon,
} from 'lucide-react';
import { Reveal, SectionHeader } from './Reveal';

/* ---------------- Stats band ---------------- */

export function StatsBand({ stats }: { stats: { label: string; value: string }[] }) {
  return (
    <section className="relative border-y border-[var(--color-border)] bg-[var(--color-surface)]/60 backdrop-blur-sm">
      <div className="max-w-7xl mx-auto px-5 sm:px-6 lg:px-8 py-10">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
          {stats.map((s, i) => (
            <Reveal key={s.label} delay={i * 90} className="text-center">
              <p className="text-3xl md:text-4xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-teal-600 to-navy-500 dark:from-teal-300 dark:to-teal-500">
                {s.value}
              </p>
              <p className="mt-1 text-sm font-medium text-[var(--color-muted)]">{s.label}</p>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------------- About ---------------- */

const aboutPoints = [
  'Unified management of students, staff, classes, and departments',
  'Real-time communication between school, teachers, students, and parents',
  'Data-driven insights for better academic and administrative decisions',
];

export function About({ schoolName, mission, vision }: { schoolName: string; mission: string; vision?: string }) {
  return (
    <section id="about" className="section scroll-mt-24">
      <div className="section-inner">
        <div className="grid lg:grid-cols-2 gap-12 lg:gap-16 items-center">
          {/* Visual */}
          <Reveal className="relative order-2 lg:order-1">
            <div className="relative">
              <div className="absolute -inset-4 bg-gradient-to-br from-teal-500/20 to-gold-500/20 blur-2xl rounded-3xl" />
              <div className="relative rounded-3xl overflow-hidden border border-[var(--color-border)] shadow-[var(--shadow-lift)] sss-image-frame">
                <Image
                  src="/school-group-2.png"
                  alt={`${schoolName} students learning together`}
                  width={516}
                  height={398}
                  sizes="(max-width: 1024px) 100vw, 46vw"
                  className="w-full h-[380px] md:h-[460px] object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-navy-900/60 via-transparent to-transparent" />
                <div className="absolute bottom-5 left-5 right-5 flex items-center gap-3 rounded-2xl bg-white/90 dark:bg-navy-800/90 backdrop-blur px-5 py-4 border border-white/40 dark:border-white/10">
                  <span className="w-10 h-10 rounded-xl bg-teal-600 flex items-center justify-center flex-shrink-0">
                    <GraduationCap className="w-5 h-5 text-white" />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-[var(--color-text-strong)]">Digital transformation in education</p>
                    <p className="text-xs text-[var(--color-muted)]">{schoolName}</p>
                  </div>
                </div>
              </div>
              {/* floating badge */}
              <div className="absolute -top-5 -right-3 sm:-right-5 animate-float">
                <div className="rounded-2xl bg-navy-700 text-white px-5 py-4 shadow-xl border border-white/10">
                  <p className="text-2xl font-bold text-gold-400">24/7</p>
                  <p className="text-xs text-navy-200">School connected</p>
                </div>
              </div>
            </div>
          </Reveal>

          {/* Copy */}
          <div className="order-1 lg:order-2">
            <Reveal>
              <SectionHeader
                eyebrow="About the Platform"
                title={`The digital backbone of ${schoolName}`}
                subtitle="Smart School Connect is a comprehensive school management platform that brings every part of school life onto one intelligent, secure, and easy-to-use system."
              />
            </Reveal>
            <Reveal delay={100}>
              <ul className="space-y-4 mb-8">
                {aboutPoints.map((point) => (
                  <li key={point} className="flex items-start gap-3">
                    <span className="mt-0.5 w-6 h-6 rounded-full bg-teal-500/15 text-teal-600 dark:text-teal-400 flex items-center justify-center flex-shrink-0">
                      <CheckCircle2 className="w-4 h-4" />
                    </span>
                    <span className="text-[var(--color-text)] leading-relaxed">{point}</span>
                  </li>
                ))}
              </ul>
              <blockquote className="rounded-2xl border-l-4 border-teal-500 bg-teal-500/5 p-5">
                <p className="text-sm text-[var(--color-muted)] italic leading-relaxed">{mission}</p>
              </blockquote>
              {vision && (
                <p className="mt-4 text-sm text-[var(--color-muted)]">
                  <span className="font-semibold text-[var(--color-text-strong)]">Vision — </span>
                  {vision}
                </p>
              )}
            </Reveal>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------------- Features ---------------- */

type Feature = { icon: LucideIcon; title: string; description: string; tint: string };

const features: Feature[] = [
  { icon: Users, title: 'Student Management', description: 'Complete student records, enrollment, class assignments, and profile tracking in one place.', tint: 'from-teal-500 to-teal-700' },
  { icon: HeartHandshake, title: 'Parent Portal', description: 'Parents monitor grades, attendance, fees, conduct, and school updates from any device.', tint: 'from-gold-500 to-gold-700' },
  { icon: GraduationCap, title: 'Teacher Portal', description: 'Tools for lesson planning, grading, evaluations, attendance, and classroom communication.', tint: 'from-navy-500 to-navy-700' },
  { icon: ClipboardList, title: 'Attendance Management', description: 'Digital attendance registers with summaries, trends, and alerts for every class.', tint: 'from-teal-600 to-navy-600' },
  { icon: Fingerprint, title: 'Face Recognition Attendance', description: 'A faster, convenient attendance experience supported by face recognition.', tint: 'from-teal-700 to-navy-600' },
  { icon: Calendar, title: 'Timetable & Scheduling', description: 'Class timetables, academic calendar, exam schedules, and event planning.', tint: 'from-navy-600 to-teal-600' },
  { icon: BarChart3, title: 'Performance Tracking', description: 'Grades, transcripts, report cards, and progress analytics for every student.', tint: 'from-teal-500 to-navy-500' },
  { icon: BookOpenCheck, title: 'Assignments & Exams', description: 'Create, distribute, and grade assignments and examinations with file submissions.', tint: 'from-gold-600 to-orange-600' },
  { icon: BookOpen, title: 'Lesson Plans & Resources', description: 'Structured lesson plans, teaching materials, and a digital library for students.', tint: 'from-teal-700 to-teal-500' },
  { icon: Video, title: 'Online Classes', description: 'Schedule and run live online classes with attendance and session tracking.', tint: 'from-navy-700 to-teal-600' },
  { icon: MessageSquare, title: 'Real-Time Communication', description: 'Secure conversations and school-wide announcements that keep everyone in sync.', tint: 'from-teal-800 to-navy-600' },
  { icon: Bell, title: 'Notifications & Alerts', description: 'Timely updates about attendance, assignments, results, and important school news.', tint: 'from-gold-500 to-teal-600' },
  { icon: Building2, title: 'School Administration', description: 'Departments, staff, admissions, academic programs, and settings managed centrally.', tint: 'from-teal-600 to-teal-800' },
  { icon: Wallet, title: 'Finance & Fee Management', description: 'Fee structures, payment records, receipts, budgets, and expense tracking.', tint: 'from-gold-500 to-teal-600' },
  { icon: Lightbulb, title: 'AI-Powered Recommendations', description: 'Surface helpful learning and progress insights to support more informed decisions.', tint: 'from-navy-600 to-teal-500' },
];

export function Features() {
  return (
    <section id="features" className="section scroll-mt-24 bg-[var(--color-surface-muted)]/40">
      <div className="section-inner">
        <SectionHeader
          eyebrow="Platform Features"
          title="Everything a modern school needs"
          subtitle="Integrated modules that work together — fewer spreadsheets, less paperwork, and no communication gaps."
        />
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {features.map((f, i) => (
            <Reveal key={f.title} delay={(i % 4) * 80}>
              <div className="group relative h-full rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 sss-card overflow-hidden">
                <div className="absolute -top-12 -right-12 w-32 h-32 rounded-full bg-teal-500/10 blur-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
                <div className={`relative w-12 h-12 rounded-xl bg-gradient-to-br ${f.tint} flex items-center justify-center mb-5 shadow-lg group-hover:scale-110 group-hover:-rotate-3 transition-transform duration-300`}>
                  <f.icon className="w-6 h-6 text-white" strokeWidth={2} />
                </div>
                <h3 className="relative text-base font-bold text-[var(--color-text-strong)] mb-2 group-hover:text-teal-700 dark:group-hover:text-teal-300 transition-colors">
                  {f.title}
                </h3>
                <p className="relative text-sm text-[var(--color-muted)] leading-relaxed">{f.description}</p>
                <span className="absolute bottom-5 right-5 w-6 h-6 rounded-full border border-[var(--color-border)] flex items-center justify-center opacity-0 -translate-x-2 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-300 text-teal-600 dark:text-teal-400">
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </Reveal>
          ))}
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
    text: 'Onboard students and staff, structure departments and classes, and configure the academic calendar.',
  },
  {
    icon: GraduationCap,
    role: 'Teachers',
    title: 'Teach & assess',
    text: 'Take digital attendance, grade work, post assignments, and message students and parents.',
  },
  {
    icon: Users,
    role: 'Students',
    title: 'Learn & engage',
    text: 'Access lessons, submit work, view grades, and stay connected with teachers in real time.',
  },
  {
    icon: HeartHandshake,
    role: 'Parents',
    title: 'Monitor & support',
    text: 'Follow attendance, grades, fees, and announcements from the parent portal on any device.',
  },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" className="section scroll-mt-24">
      <div className="section-inner">
        <SectionHeader
          eyebrow="How It Works"
          title="One platform, four connected roles"
          subtitle="Every member of the school community plays a part — Smart School Connect keeps them in perfect sync."
        />
        <div className="relative grid md:grid-cols-2 xl:grid-cols-4 gap-6">
          {/* connector line */}
          <div className="hidden xl:block absolute top-16 left-[12%] right-[12%] h-px bg-gradient-to-r from-teal-500/40 via-teal-500/20 to-gold-500/40" />
          {steps.map((step, i) => (
            <Reveal key={step.role} delay={i * 120} className="relative">
              <div className="group h-full rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 sss-card text-center">
                <div className="relative mx-auto w-16 h-16 mb-5">
                  <span className="absolute inset-0 rounded-2xl bg-teal-500/15 rotate-6 group-hover:rotate-12 transition-transform duration-300" />
                  <span className="relative w-16 h-16 rounded-2xl bg-gradient-to-br from-teal-600 to-navy-700 flex items-center justify-center shadow-lg">
                    <step.icon className="w-7 h-7 text-white" />
                  </span>
                  <span className="absolute -top-2 -right-2 w-7 h-7 rounded-full bg-gold-500 text-navy-800 text-xs font-bold flex items-center justify-center shadow">
                    {i + 1}
                  </span>
                </div>
                <p className="text-xs font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400 mb-1">{step.role}</p>
                <h3 className="text-lg font-bold text-[var(--color-text-strong)] mb-2">{step.title}</h3>
                <p className="text-sm text-[var(--color-muted)] leading-relaxed">{step.text}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------------- Roles ---------------- */

const roles: { icon: LucideIcon; name: string; description: string; accent: string }[] = [
  { icon: ShieldCheck, name: 'Super Administrator', description: 'Platform-wide oversight, school onboarding, and system administration.', accent: 'bg-navy-700' },
  { icon: Landmark, name: 'School Administrators', description: 'Principals, administrators, and registrars coordinate school operations and admissions.', accent: 'bg-teal-700' },
  { icon: Building2, name: 'Vice Principals', description: 'Academic and administrative leadership with oversight across school programs.', accent: 'bg-teal-600' },
  { icon: UserRound, name: 'Department Heads', description: 'Department coordination, academic reviews, and support for teaching teams.', accent: 'bg-teal-800' },
  { icon: GraduationCap, name: 'Teachers', description: 'Lesson plans, grading, evaluations, attendance, and student communication.', accent: 'bg-navy-600' },
  { icon: BookOpen, name: 'Students', description: 'Learning materials, assignments, exams, grades, and conduct records.', accent: 'bg-gold-600' },
  { icon: HeartHandshake, name: 'Parents', description: 'Progress monitoring, fee tracking and receipts, attendance alerts, and messaging.', accent: 'bg-teal-700' },
  { icon: Wallet, name: 'Financial Officers', description: 'Financial oversight, budgets, income, expenditures, and fee management.', accent: 'bg-navy-600' },
  { icon: Users, name: 'PTSA & SIC Members', description: 'School-community collaboration, governance, and transparent communication.', accent: 'bg-teal-800' },
];

export function Roles() {
  return (
    <section id="roles" className="section scroll-mt-24 bg-[var(--color-surface-muted)]/40">
      <div className="section-inner">
        <SectionHeader
          eyebrow="Who It’s For"
          title="Built for every member of the school"
          subtitle="Dedicated portals and permissions ensure each role sees exactly what they need — nothing more."
        />
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {roles.map((role, i) => (
            <Reveal key={role.name} delay={(i % 3) * 90}>
              <div className="group flex items-start gap-5 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 sss-card h-full">
                <div className={`relative w-14 h-14 rounded-2xl ${role.accent} flex items-center justify-center flex-shrink-0 shadow-lg group-hover:scale-110 group-hover:-rotate-6 transition-transform duration-300`}>
                  <role.icon className="w-7 h-7 text-white" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[var(--color-text-strong)] mb-1.5 group-hover:text-teal-700 dark:group-hover:text-teal-300 transition-colors">
                    {role.name}
                  </h3>
                  <p className="text-sm text-[var(--color-muted)] leading-relaxed">{role.description}</p>
                </div>
              </div>
            </Reveal>
          ))}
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
  return (
    <section id="contact" className="section scroll-mt-24">
      <div className="section-inner">
        <SectionHeader
          eyebrow="Contact"
          title={`Get in touch with ${schoolName}`}
          subtitle="Questions about the platform, admissions, or a school demo — our team is ready to help."
        />
        <div className="max-w-4xl mx-auto grid sm:grid-cols-2 gap-5">
          {contactRows.map((row, i) => (
            <Reveal key={row.label} delay={i * 90}>
              <div className="group flex items-start gap-4 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 sss-card h-full">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-teal-500 to-teal-700 flex items-center justify-center flex-shrink-0 shadow-md group-hover:scale-110 transition-transform duration-300">
                  <row.icon className="w-6 h-6 text-white" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-[var(--color-muted)] mb-1">{row.label}</h3>
                  <p className="text-[var(--color-text-strong)] font-medium leading-relaxed break-words">{row.value}</p>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
        <Reveal delay={200} className="text-center mt-10">
          <Link
            href="/registeral/register"
            className="inline-flex items-center gap-2 px-8 py-4 rounded-2xl bg-teal-600 text-white font-semibold shadow-lg shadow-teal-900/20 hover:bg-teal-700 hover:-translate-y-0.5 transition-all"
          >
            Start Your Application
            <ArrowRight className="w-5 h-5" />
          </Link>
        </Reveal>
      </div>
    </section>
  );
}
