import Link from 'next/link';
import {
  ArrowRight,
  Sparkles,
  CheckCircle2,
  Bell,
  TrendingUp,
  Users,
  CalendarCheck,
  GraduationCap,
} from 'lucide-react';

function DashboardMockup() {
  const bars = [42, 68, 55, 80, 62, 90, 74];
  return (
    <div className="relative">
      {/* glow */}
      <div className="absolute -inset-8 bg-gradient-to-tr from-teal-500/25 via-teal-400/10 to-gold-400/20 blur-3xl rounded-full" />

      {/* Main dashboard card */}
      <div className="relative rounded-3xl border border-[var(--color-border)] bg-[var(--color-surface)]/90 backdrop-blur-xl shadow-[var(--shadow-lift)] overflow-hidden">
        {/* window chrome */}
        <div className="flex items-center gap-2 px-5 py-3.5 border-b border-[var(--color-border)] bg-[var(--color-surface-muted)]/60">
          <span className="w-3 h-3 rounded-full bg-red-400/80" />
          <span className="w-3 h-3 rounded-full bg-gold-400/80" />
          <span className="w-3 h-3 rounded-full bg-green-400/80" />
          <span className="ml-3 text-xs font-medium text-[var(--color-muted)]">app.smartschoolconnect.et — Dashboard</span>
        </div>

        <div className="p-5 sm:p-6">
          {/* mini stats */}
          <div className="grid grid-cols-3 gap-3 mb-5">
            {[
              { icon: Users, label: 'Students', value: '1,248', tint: 'bg-teal-500/10 text-teal-600 dark:text-teal-300' },
              { icon: CalendarCheck, label: 'Attendance', value: '96%', tint: 'bg-gold-500/10 text-gold-600 dark:text-gold-400' },
              { icon: GraduationCap, label: 'Avg. Grade', value: 'A-', tint: 'bg-navy-500/10 text-navy-500 dark:text-navy-300' },
            ].map((s) => (
              <div key={s.label} className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)]/60 p-3">
                <div className={`w-8 h-8 rounded-lg ${s.tint} flex items-center justify-center mb-2`}>
                  <s.icon className="w-4 h-4" />
                </div>
                <p className="text-sm font-bold text-[var(--color-text-strong)] leading-none">{s.value}</p>
                <p className="text-[11px] text-[var(--color-muted)] mt-1">{s.label}</p>
              </div>
            ))}
          </div>

          {/* chart + ring */}
          <div className="grid grid-cols-5 gap-4">
            <div className="col-span-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)]/60 p-4">
              <div className="flex items-center justify-between mb-3">
                <p className="text-xs font-semibold text-[var(--color-text-strong)]">Weekly Attendance</p>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-green-600 dark:text-green-400">
                  <TrendingUp className="w-3 h-3" /> +4.2%
                </span>
              </div>
              <div className="flex items-end gap-2 h-24">
                {bars.map((h, i) => (
                  <div key={i} className="flex-1 flex flex-col justify-end h-full">
                    <div
                      className={`w-full rounded-t-md ${i === bars.length - 2 ? 'bg-gradient-to-t from-teal-600 to-teal-400' : 'bg-teal-500/25'}`}
                      style={{ height: `${h}%` }}
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* attendance ring */}
            <div className="col-span-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)]/60 p-4 flex flex-col items-center justify-center">
              <svg viewBox="0 0 80 80" className="w-20 h-20 -rotate-90">
                <circle cx="40" cy="40" r="34" fill="none" stroke="var(--color-border)" strokeWidth="8" />
                <circle
                  cx="40" cy="40" r="34" fill="none"
                  stroke="url(#ringGrad)" strokeWidth="8" strokeLinecap="round"
                  strokeDasharray={`${2 * Math.PI * 34}`}
                  strokeDashoffset={`${2 * Math.PI * 34 * (1 - 0.94)}`}
                />
                <defs>
                  <linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#0F5257" />
                    <stop offset="100%" stopColor="#9fc4c6" />
                  </linearGradient>
                </defs>
              </svg>
              <p className="text-lg font-bold text-[var(--color-text-strong)] -mt-12 mb-4">94%</p>
              <p className="text-[11px] font-medium text-[var(--color-muted)]">Present Today</p>
            </div>
          </div>

          {/* recent activity rows */}
          <div className="mt-4 space-y-2">
            {[
              { dot: 'bg-teal-500', text: 'Grade 10-A attendance submitted', time: '2m ago' },
              { dot: 'bg-gold-500', text: 'Fee payment received — Birr 1,200', time: '18m ago' },
              { dot: 'bg-navy-400', text: 'New assignment posted — Mathematics', time: '1h ago' },
            ].map((row) => (
              <div key={row.text} className="flex items-center gap-3 rounded-lg px-3 py-2 hover:bg-[var(--color-surface-muted)]/60 transition-colors">
                <span className={`w-2 h-2 rounded-full ${row.dot} flex-shrink-0`} />
                <p className="flex-1 text-xs text-[var(--color-text)] truncate">{row.text}</p>
                <span className="text-[10px] text-[var(--color-muted)]">{row.time}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Floating chips */}
      <div className="absolute -top-6 -right-4 sm:-right-8 animate-float">
        <div className="flex items-center gap-2.5 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)]/95 backdrop-blur px-4 py-3 shadow-xl">
          <span className="w-9 h-9 rounded-xl bg-green-500/15 text-green-600 dark:text-green-400 flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" />
          </span>
          <div>
            <p className="text-sm font-bold text-[var(--color-text-strong)] leading-none">Attendance</p>
            <p className="text-[11px] text-[var(--color-muted)] mt-1">12 students marked present</p>
          </div>
        </div>
      </div>

      <div className="absolute -bottom-6 -left-4 sm:-left-10 animate-float-slow">
        <div className="flex items-center gap-2.5 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)]/95 backdrop-blur px-4 py-3 shadow-xl">
          <span className="w-9 h-9 rounded-xl bg-gold-500/15 text-gold-600 dark:text-gold-400 flex items-center justify-center">
            <Bell className="w-5 h-5" />
          </span>
          <div>
            <p className="text-sm font-bold text-[var(--color-text-strong)] leading-none">Parent Alert</p>
            <p className="text-[11px] text-[var(--color-muted)] mt-1">Exam results shared</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Hero({
  schoolName,
  schoolNameAmharic,
  tagline,
}: {
  schoolName: string;
  schoolNameAmharic: string;
  tagline: string;
}) {
  return (
    <section className="relative overflow-hidden pt-32 pb-20 lg:pt-40 lg:pb-28">
      {/* backdrop */}
      <div className="absolute inset-0 -z-10">
        <div className="absolute inset-0 bg-[var(--color-bg)]" />
        <div className="absolute -top-40 -left-40 w-[36rem] h-[36rem] rounded-full bg-teal-500/15 blur-3xl" />
        <div className="absolute top-20 -right-40 w-[32rem] h-[32rem] rounded-full bg-navy-500/10 blur-3xl" />
        <div className="absolute bottom-0 left-1/3 w-[28rem] h-[28rem] rounded-full bg-gold-500/10 blur-3xl" />
        <div
          className="absolute inset-0 opacity-[0.5]"
          style={{
            backgroundImage:
              'linear-gradient(to right, var(--color-border) 1px, transparent 1px), linear-gradient(to bottom, var(--color-border) 1px, transparent 1px)',
            backgroundSize: '56px 56px',
            maskImage: 'radial-gradient(ellipse 80% 60% at 50% 0%, black 40%, transparent 100%)',
            WebkitMaskImage: 'radial-gradient(ellipse 80% 60% at 50% 0%, black 40%, transparent 100%)',
          }}
        />
      </div>

      <div className="max-w-7xl mx-auto px-5 sm:px-6 lg:px-8">
        <div className="grid lg:grid-cols-2 gap-14 lg:gap-10 items-center">
          {/* Copy */}
          <div>
            <div
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/70 dark:bg-white/5 border border-teal-500/25 text-teal-700 dark:text-teal-300 text-xs sm:text-sm font-semibold backdrop-blur-sm shadow-sm animate-fade-up"
              style={{ animationDelay: '0ms' }}
            >
              <Sparkles className="w-4 h-4 text-gold-500" />
              {schoolNameAmharic}
            </div>

            <h1
              className="mt-6 text-4xl sm:text-5xl xl:text-6xl font-bold tracking-tight leading-[1.08] text-[var(--color-text-strong)] animate-fade-up"
              style={{ animationDelay: '100ms' }}
            >
              One platform.
              <br />
              Every classroom{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-teal-600 via-teal-500 to-navy-500 dark:from-teal-300 dark:to-teal-400">
                connected.
              </span>
            </h1>

            <p
              className="mt-6 text-lg text-[var(--color-muted)] leading-relaxed max-w-xl animate-fade-up"
              style={{ animationDelay: '200ms' }}
            >
              Smart School Connect unifies students, parents, teachers, and administrators into a single intelligent ecosystem — attendance, academics, communication, timetables, and fee management in real time.
            </p>
            <p
              className="mt-3 text-sm text-[var(--color-subtle)] italic animate-fade-up"
              style={{ animationDelay: '260ms' }}
            >
              {tagline}
            </p>

            <div
              className="mt-9 flex flex-col sm:flex-row items-stretch sm:items-center gap-4 animate-fade-up"
              style={{ animationDelay: '350ms' }}
            >
              <Link
                href="/registeral/register"
                className="group px-8 py-4 bg-gradient-to-r from-teal-600 to-teal-700 text-white font-semibold rounded-2xl shadow-xl shadow-teal-900/25 hover:shadow-2xl hover:shadow-teal-900/30 hover:-translate-y-0.5 transition-all duration-300 flex items-center justify-center gap-2"
              >
                Get Started Free
                <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
              </Link>
              <Link
                href="#features"
                className="px-8 py-4 font-semibold rounded-2xl border border-[var(--color-border)] text-[var(--color-text-strong)] bg-[var(--color-surface)]/60 backdrop-blur-sm hover:border-teal-500/50 hover:bg-teal-500/5 transition-all duration-300 flex items-center justify-center"
              >
                Explore Features
              </Link>
            </div>

            <div
              className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-[var(--color-muted)] animate-fade-up"
              style={{ animationDelay: '450ms' }}
            >
              <span className="font-semibold text-[var(--color-text)]">{schoolName}</span>
              <span className="hidden sm:inline w-px h-4 bg-[var(--color-border)]" />
              <span>Attendance · Grades · Fees · Messaging</span>
            </div>
          </div>

          {/* Visual */}
          <div className="relative animate-fade-up" style={{ animationDelay: '300ms' }}>
            <DashboardMockup />
          </div>
        </div>
      </div>
    </section>
  );
}
