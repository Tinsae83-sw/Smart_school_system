import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowRight,
  Bell,
  BookOpenCheck,
  CalendarCheck,
  Check,
  GraduationCap,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
} from 'lucide-react';

function HeroShowcase({ schoolName }: { schoolName: string }) {
  return (
    <div className="relative mx-auto w-full max-w-[660px] animate-fade-up [animation-delay:160ms]">
      {/* Ambient glows */}
      <div className="pointer-events-none absolute -inset-4 sm:-inset-6 rounded-[2.5rem] sm:rounded-[3rem] bg-gradient-to-tr from-teal-500/25 via-transparent to-gold-500/20 blur-3xl" />

      {/* Main Campus Visual */}
      <div className="relative overflow-hidden rounded-[1.5rem] sm:rounded-[2.25rem] border border-white/70 dark:border-white/15 bg-[var(--color-surface)] p-1.5 sm:p-2.5 shadow-[0_20px_50px_rgb(13_22_40/16%)] dark:shadow-[0_24px_70px_rgb(0_0_0/50%)]">
        <div className="relative h-[250px] sm:h-[420px] lg:h-[460px] overflow-hidden rounded-[1.2rem] sm:rounded-[1.75rem]">
          <Image
            src="/hero-campus.jpg"
            alt={`Students walking together across the ${schoolName} campus`}
            fill
            priority
            sizes="(max-width: 1024px) 100vw, 54vw"
            className="object-cover object-center transition-transform duration-1000 hover:scale-[1.03]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-navy-900/85 via-navy-900/15 to-transparent" />

          {/* Top pill inside photo */}
          <div className="absolute left-3.5 top-3.5 sm:left-6 sm:top-6 inline-flex items-center gap-2 rounded-full border border-white/25 bg-navy-900/50 px-3 py-1 sm:px-3.5 sm:py-1.5 text-[10px] sm:text-[11px] font-medium text-white backdrop-blur-md">
            <span className="h-1.5 w-1.5 sm:h-2 sm:w-2 rounded-full bg-green-400 animate-pulse" />
            Live Digital Campus
          </div>

          {/* Caption overlay */}
          <div className="absolute inset-x-4 bottom-4 text-white sm:inset-x-7 sm:bottom-7">
            <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.15em] text-gold-300 mb-1 sm:mb-1.5">
              Grades 9 – 12 · Unified Ecosystem
            </p>
            <p className="max-w-md text-lg sm:text-2xl font-semibold leading-snug tracking-tight">
              Every voice connected. Every learner supported.
            </p>
          </div>
        </div>
      </div>

      {/* Mobile-only clean metric strip (prevents overlapping the photo) */}
      <div className="mt-3 grid grid-cols-2 gap-2.5 sm:hidden">
        <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5 shadow-sm">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gold-500/15 text-gold-700 dark:text-gold-300">
              <CalendarCheck className="h-4 w-4" />
            </span>
            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-green-600 dark:text-green-400">
              <TrendingUp className="h-3 w-3" /> +2.4%
            </span>
          </div>
          <p className="text-lg font-bold tracking-tight text-[var(--color-text-strong)] leading-none">96.8%</p>
          <p className="mt-1 text-[11px] text-[var(--color-muted)]">Today&apos;s attendance</p>
        </div>
        <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5 shadow-sm">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-500/12 text-teal-600 dark:text-teal-300">
              <Bell className="h-4 w-4" />
            </span>
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-teal-600 text-white">
              <Check className="h-3 w-3" strokeWidth={3} />
            </span>
          </div>
          <p className="text-xs font-bold text-[var(--color-text-strong)] leading-snug">Parent alerts</p>
          <p className="mt-0.5 text-[11px] text-[var(--color-muted)]">Grades synced live</p>
        </div>
      </div>

      {/* Floating Card 1: Real-time Parent Notification (sm+) */}
      <div className="hidden sm:flex absolute -left-5 top-16 lg:-left-9 lg:top-20 animate-float items-center gap-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)]/95 dark:bg-navy-800/95 px-4 py-3 shadow-xl shadow-navy-900/10 backdrop-blur-xl">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-500/12 text-teal-600 dark:text-teal-300 shrink-0">
          <Bell className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p className="text-[13px] font-bold text-[var(--color-text-strong)]">Instant parent alert</p>
          <p className="text-[11px] text-[var(--color-muted)] truncate">Attendance & grades synced</p>
        </div>
        <span className="ml-1 flex h-5 w-5 items-center justify-center rounded-full bg-teal-600 text-white shrink-0">
          <Check className="h-3 w-3" strokeWidth={3} />
        </span>
      </div>

      {/* Floating Card 2: Attendance Analytics (sm+) */}
      <div className="hidden sm:block absolute -right-4 -bottom-7 lg:-right-7 lg:-bottom-8 w-[224px] lg:w-[232px] rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)]/95 dark:bg-navy-800/95 p-4 shadow-xl shadow-navy-900/12 backdrop-blur-xl">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-medium text-[var(--color-muted)]">Today&apos;s attendance</p>
            <div className="mt-0.5 flex items-baseline gap-1.5">
              <p className="text-2xl font-bold tracking-tight text-[var(--color-text-strong)]">96.8%</p>
              <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-green-600 dark:text-green-400">
                <TrendingUp className="h-3 w-3" /> +2.4%
              </span>
            </div>
          </div>
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gold-500/15 text-gold-700 dark:text-gold-300 shrink-0">
            <CalendarCheck className="h-4 w-4" />
          </span>
        </div>
        <div className="mt-3.5 flex h-9 items-end gap-1" aria-hidden="true">
          {[42, 68, 54, 80, 62, 88, 72, 100, 84, 92, 76, 90].map((height, index) => (
            <span
              key={index}
              className={`flex-1 rounded-t-sm transition-all ${
                index === 7 ? 'bg-teal-600 dark:bg-teal-400' : index === 11 ? 'bg-gold-500' : 'bg-teal-500/20'
              }`}
              style={{ height: `${height}%` }}
            />
          ))}
        </div>
        <div className="mt-3 flex items-center justify-between border-t border-[var(--color-border)] pt-2.5 text-[11px] text-[var(--color-muted)]">
          <span className="flex items-center gap-1.5 font-medium">
            <Users className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
            All sections live
          </span>
          <span className="font-semibold text-teal-600 dark:text-teal-400">Real-time</span>
        </div>
      </div>

      {/* Floating Chip 3: Learning Pill (sm+) */}
      <div className="hidden sm:flex absolute -bottom-5 left-10 items-center gap-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]/95 dark:bg-navy-800/95 px-3.5 py-2.5 shadow-lg backdrop-blur-xl">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-500/12 text-orange-600 dark:text-orange-400">
          <BookOpenCheck className="h-4 w-4" />
        </span>
        <div className="leading-tight">
          <p className="text-xs font-bold text-[var(--color-text-strong)]">Digital Gradebooks</p>
          <p className="text-[10px] text-[var(--color-muted)]">Instant report cards</p>
        </div>
      </div>
    </div>
  );
}

const trustPills = [
  { icon: ShieldCheck, label: 'Role-Based Security' },
  { icon: GraduationCap, label: '9 Connected Portals' },
  { icon: Sparkles, label: 'AI-Assisted Insights' },
];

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
    <section
      id="home"
      className="relative isolate overflow-hidden pt-24 pb-12 sm:pt-32 sm:pb-24 lg:pt-36 lg:pb-28"
    >
      {/* Subtle layered architectural background */}
      <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute -left-32 -top-40 h-[34rem] w-[34rem] rounded-full bg-teal-500/12 dark:bg-teal-500/10 blur-3xl" />
        <div className="absolute -right-40 top-10 h-[32rem] w-[32rem] rounded-full bg-gold-500/12 dark:bg-gold-500/8 blur-3xl" />
        <div className="absolute bottom-0 left-1/3 h-[20rem] w-[28rem] rounded-full bg-orange-500/6 blur-3xl" />
        <div
          className="absolute inset-0 opacity-35 dark:opacity-20"
          style={{
            backgroundImage:
              'linear-gradient(to right, var(--color-border) 1px, transparent 1px), linear-gradient(to bottom, var(--color-border) 1px, transparent 1px)',
            backgroundSize: '56px 56px',
            maskImage: 'radial-gradient(ellipse 80% 70% at 50% 35%, black, transparent 85%)',
            WebkitMaskImage: 'radial-gradient(ellipse 80% 70% at 50% 35%, black, transparent 85%)',
          }}
        />
      </div>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid items-center gap-10 sm:gap-14 lg:grid-cols-[0.95fr_1.05fr] lg:gap-12">
          {/* Left Copy Column */}
          <div className="relative z-10 max-w-2xl animate-fade-up text-center lg:text-left">
            <div className="mb-5 sm:mb-6 inline-flex items-center gap-2 rounded-full border border-teal-500/25 bg-[var(--color-surface)]/85 dark:bg-white/5 px-3.5 py-1.5 text-[11px] sm:text-xs font-semibold text-teal-700 dark:text-teal-300 shadow-sm backdrop-blur-md">
              <span className="flex h-2 w-2 rounded-full bg-gold-500 shrink-0" />
              <span className="truncate">{schoolNameAmharic}</span>
              <span className="hidden sm:inline text-[var(--color-border-strong)]">|</span>
              <span className="hidden sm:inline text-[var(--color-muted)] font-medium">{schoolName}</span>
            </div>

            <h1 className="text-[2.35rem] sm:text-5xl lg:text-[3.75rem] font-bold leading-[1.06] tracking-[-0.04em] text-[var(--color-text-strong)]">
              One platform.
              <span className="mt-1 block bg-gradient-to-r from-[#0B3D2E] via-[#0F5132] to-[#B8860B] bg-clip-text text-transparent dark:from-[#86C4A4] dark:via-[#D4A72C] dark:to-[#B8860B]">
                A smarter school.
              </span>
            </h1>

            <p className="mt-4 sm:mt-6 mx-auto lg:mx-0 max-w-xl text-[15px] sm:text-lg leading-6 sm:leading-8 text-[var(--color-muted)]">
              Smart School Connect unites students, parents, teachers, and administrators in one modern digital campus — from real-time attendance and grades to finance and family communication.
            </p>
            <p className="mt-2 sm:mt-2.5 mx-auto lg:mx-0 max-w-lg text-xs sm:text-sm font-medium text-[var(--color-subtle)]">{tagline}</p>

            <div className="mt-7 sm:mt-8 flex flex-col sm:flex-row sm:items-center justify-center lg:justify-start gap-3">
              <Link
                href="/login"
                className="group inline-flex min-h-[50px] sm:h-13 items-center justify-center gap-2.5 rounded-xl bg-teal-600 px-7 text-sm font-semibold text-white shadow-lg shadow-teal-900/25 transition-all duration-200 hover:-translate-y-0.5 hover:bg-teal-700 hover:shadow-xl"
              >
                Access Your Portal
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </Link>
              <a
                href="#features"
                className="inline-flex min-h-[50px] sm:h-13 items-center justify-center rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface)]/80 dark:bg-white/5 px-7 text-sm font-semibold text-[var(--color-text-strong)] backdrop-blur-sm transition-all duration-200 hover:border-teal-500/50 hover:bg-teal-500/5"
              >
                Explore Features
              </a>
            </div>

            {/* Trust badges */}
            <div className="mt-7 sm:mt-10 pt-5 sm:pt-7 border-t border-[var(--color-border)]/80 flex flex-wrap items-center justify-center lg:justify-start gap-x-5 gap-y-2.5">
              {trustPills.map((pill) => (
                <div key={pill.label} className="flex items-center gap-2 text-xs sm:text-[13px] font-medium text-[var(--color-muted)]">
                  <span className="flex h-6 w-6 sm:h-7 sm:w-7 items-center justify-center rounded-lg bg-teal-500/10 text-teal-600 dark:text-teal-300">
                    <pill.icon className="h-3.5 w-3.5" />
                  </span>
                  {pill.label}
                </div>
              ))}
            </div>
          </div>

          {/* Right Showcase Column */}
          <div className="relative px-0 sm:px-6 lg:px-0 pb-2 sm:pb-8">
            <HeroShowcase schoolName={schoolName} />
          </div>
        </div>
      </div>
    </section>
  );
}
