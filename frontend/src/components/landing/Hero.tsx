import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowRight,
  Bell,
  BookOpenCheck,
  CalendarCheck,
  Check,
  GraduationCap,
  Sparkles,
  Users,
} from 'lucide-react';

function SchoolPreview() {
  return (
    <div className="relative mx-auto w-full max-w-[650px]">
      <div className="absolute -inset-8 rounded-[3rem] bg-gradient-to-br from-teal-500/20 via-transparent to-gold-500/20 blur-3xl" />

      <div className="relative overflow-hidden rounded-[2rem] border border-white/60 bg-[var(--color-surface)] p-2.5 shadow-[var(--shadow-lift)] sm:rounded-[2.4rem] sm:p-3">
        <div className="relative h-[330px] overflow-hidden rounded-[1.5rem] sm:h-[440px] sm:rounded-[1.9rem]">
          <Image
            src="/hero-campus.jpg"
            alt="Students connecting and learning together on their school campus"
            fill
            priority
            sizes="(max-width: 1024px) 100vw, 52vw"
            className="object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-navy-900/75 via-navy-900/5 to-navy-900/10" />
          <div className="absolute inset-x-5 bottom-5 text-white sm:inset-x-8 sm:bottom-8">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/15 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-md">
              <span className="h-1.5 w-1.5 rounded-full bg-gold-400" />
              A closer school community
            </div>
            <p className="max-w-sm text-2xl font-semibold leading-tight tracking-tight sm:text-3xl">
              Every voice connected.
              <br />
              Every learner supported.
            </p>
          </div>
        </div>
      </div>

      <div className="absolute -left-2 top-7 flex items-center gap-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)]/95 px-3.5 py-3 shadow-xl backdrop-blur-xl sm:-left-8 sm:top-12 sm:px-4">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-300">
          <Bell className="h-5 w-5" />
        </span>
        <div>
          <p className="text-xs font-semibold text-[var(--color-text-strong)] sm:text-sm">Family update</p>
          <p className="mt-0.5 text-[11px] text-[var(--color-muted)]">Progress shared with parents</p>
        </div>
        <span className="ml-1 flex h-5 w-5 items-center justify-center rounded-full bg-teal-600 text-white">
          <Check className="h-3 w-3" />
        </span>
      </div>

      <div className="absolute -right-1 bottom-7 w-[196px] rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)]/95 p-4 shadow-xl backdrop-blur-xl sm:-right-7 sm:bottom-12 sm:w-[220px] sm:p-5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-medium text-[var(--color-muted)]">Today’s attendance</p>
            <p className="mt-1 text-2xl font-bold tracking-tight text-[var(--color-text-strong)]">96.8%</p>
          </div>
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gold-500/15 text-gold-700 dark:text-gold-300">
            <CalendarCheck className="h-4 w-4" />
          </span>
        </div>
        <div className="mt-4 flex h-9 items-end gap-1.5" aria-hidden="true">
          {[45, 70, 56, 83, 64, 92, 75, 100, 82, 94, 72, 88].map((height, index) => (
            <span
              key={index}
              className={`flex-1 rounded-t-sm ${index === 7 ? 'bg-teal-600' : 'bg-teal-500/20'}`}
              style={{ height: `${height}%` }}
            />
          ))}
        </div>
        <div className="mt-3 flex items-center gap-2 border-t border-[var(--color-border)] pt-3">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-teal-500/10 text-teal-700 dark:text-teal-300">
            <Users className="h-3.5 w-3.5" />
          </span>
          <span className="text-[11px] font-medium text-[var(--color-muted)]">School-wide, in real time</span>
        </div>
      </div>

      <div className="absolute -bottom-5 left-[28%] hidden items-center gap-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2.5 shadow-lg sm:flex">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gold-500/15 text-gold-700 dark:text-gold-300">
          <BookOpenCheck className="h-4 w-4" />
        </span>
        <span className="text-xs font-semibold text-[var(--color-text-strong)]">Learning, made visible</span>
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
    <section id="home" className="relative isolate overflow-hidden pb-20 pt-32 sm:pb-24 sm:pt-36 lg:pb-28 lg:pt-40">
      <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute -left-40 -top-56 h-[36rem] w-[36rem] rounded-full bg-teal-500/10 blur-3xl" />
        <div className="absolute -right-48 top-24 h-[34rem] w-[34rem] rounded-full bg-gold-500/10 blur-3xl" />
        <div
          className="absolute inset-0 opacity-40"
          style={{
            backgroundImage:
              'linear-gradient(to right, var(--color-border) 1px, transparent 1px), linear-gradient(to bottom, var(--color-border) 1px, transparent 1px)',
            backgroundSize: '64px 64px',
            maskImage: 'linear-gradient(to bottom, black, transparent 82%)',
            WebkitMaskImage: 'linear-gradient(to bottom, black, transparent 82%)',
          }}
        />
      </div>

      <div className="mx-auto grid max-w-7xl items-center gap-16 px-5 sm:px-6 lg:grid-cols-[0.92fr_1.08fr] lg:gap-10 lg:px-8">
        <div className="relative z-10 max-w-2xl">
          <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-teal-500/20 bg-[var(--color-surface)]/75 px-4 py-2 text-xs font-semibold text-teal-700 shadow-sm backdrop-blur dark:text-teal-300 sm:text-sm">
            <Sparkles className="h-4 w-4 text-gold-500" />
            <span>{schoolNameAmharic}</span>
          </div>

          <h1 className="text-[2.7rem] font-bold leading-[1.06] tracking-[-0.045em] text-[var(--color-text-strong)] sm:text-6xl xl:text-[4rem]">
            One platform.
            <span className="mt-1 block bg-gradient-to-r from-teal-600 via-teal-500 to-navy-500 bg-clip-text text-transparent dark:from-teal-300 dark:via-teal-300 dark:to-gold-400">
              Stronger together.
            </span>
          </h1>

          <p className="mt-6 max-w-xl text-base leading-7 text-[var(--color-muted)] sm:text-lg sm:leading-8">
            One thoughtful platform for students, families, teachers, and school leaders to stay in sync—from attendance and learning to communication and school operations.
          </p>
          <p className="mt-3 max-w-lg text-sm leading-6 text-[var(--color-subtle)]">{tagline}</p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Link
              href="/registeral/register"
              className="group inline-flex min-h-14 items-center justify-center gap-2 rounded-xl bg-teal-600 px-7 text-sm font-semibold text-white shadow-lg shadow-teal-900/20 transition-all duration-200 hover:-translate-y-0.5 hover:bg-teal-700 hover:shadow-xl focus-visible:outline-offset-4"
            >
              Get started
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </Link>
            <Link
              href="#features"
              className="inline-flex min-h-14 items-center justify-center rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface)]/75 px-7 text-sm font-semibold text-[var(--color-text-strong)] transition-all duration-200 hover:border-teal-500/50 hover:bg-teal-500/5"
            >
              Explore the platform
            </Link>
          </div>

          <div className="mt-9 flex flex-wrap items-center gap-x-5 gap-y-3 text-xs font-medium text-[var(--color-muted)] sm:text-sm">
            <span className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-teal-500/10 text-teal-700 dark:text-teal-300">
                <GraduationCap className="h-3.5 w-3.5" />
              </span>
              Made for modern education
            </span>
            <span className="hidden h-4 w-px bg-[var(--color-border-strong)] sm:block" />
            <span className="max-w-full truncate">{schoolName}</span>
          </div>
        </div>

        <div className="relative px-1 pb-5 pt-4 sm:px-7 sm:pb-8 sm:pt-6 lg:px-0">
          <SchoolPreview />
        </div>
      </div>
    </section>
  );
}
