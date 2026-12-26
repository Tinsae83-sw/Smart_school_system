'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Menu, X, ArrowRight, Moon, Sun } from 'lucide-react';

const links = [
  { href: '#home', label: 'Home', id: 'home' },
  { href: '#about', label: 'About', id: 'about' },
  { href: '#features', label: 'Features', id: 'features' },
  { href: '#how-it-works', label: 'How It Works', id: 'how-it-works' },
  { href: '#roles', label: 'Roles', id: 'roles' },
  { href: '#contact', label: 'Contact', id: 'contact' },
];

export function Brand({ light = false }: { light?: boolean }) {
  return (
    <Link href="/" className="flex items-center gap-2.5 sm:gap-3 group shrink-0 min-w-0">
      <div className="relative w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white flex items-center justify-center shadow-md shadow-navy-900/10 overflow-hidden ring-1 ring-black/5 dark:ring-white/15 transition-transform duration-300 group-hover:scale-105 shrink-0">
        <Image
          src="/school-logo.jpg"
          alt="Smart School Connect logo"
          width={80}
          height={80}
          className="h-full w-full object-cover"
        />
      </div>
      <div className="leading-tight min-w-0">
        <span
          className={`block text-[14px] sm:text-base font-bold tracking-tight truncate ${
            light ? 'text-white' : 'text-[var(--color-text-strong)]'
          }`}
        >
          Smart School <span className={light ? 'text-gold-400' : 'text-teal-600 dark:text-teal-400'}>Connect</span>
        </span>
        <span
          className={`block text-[10px] sm:text-[11px] font-medium tracking-wide truncate ${
            light ? 'text-navy-200/80' : 'text-[var(--color-muted)]'
          }`}
        >
          Yekatit 25/67 Secondary
        </span>
      </div>
    </Link>
  );
}

export default function Navbar({
  darkMode,
  onToggleDarkMode,
}: {
  darkMode: boolean;
  onToggleDarkMode: () => void;
}) {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [activeId, setActiveId] = useState('home');

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 28);
      const scrollPos = window.scrollY + 140;
      for (let i = links.length - 1; i >= 0; i--) {
        const el = document.getElementById(links[i].id);
        if (el && el.offsetTop <= scrollPos) {
          setActiveId(links[i].id);
          break;
        }
      }
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  return (
    <header className="fixed top-0 inset-x-0 z-[100] px-3 sm:px-5 pt-3 pointer-events-none">
      <div
        className={`pointer-events-auto max-w-7xl mx-auto rounded-2xl border transition-all duration-300 ${
          scrolled || open
            ? 'bg-[var(--color-surface)]/92 dark:bg-navy-900/90 backdrop-blur-2xl border-[var(--color-border)] shadow-[0_12px_40px_rgb(13_22_40/12%)] dark:shadow-[0_12px_40px_rgb(0_0_0/40%)]'
            : 'bg-[var(--color-surface)]/75 dark:bg-navy-900/70 backdrop-blur-xl border-white/50 dark:border-white/10 shadow-[0_4px_24px_rgb(13_22_40/6%)]'
        }`}
      >
        <div className="flex items-center justify-between h-16 px-4 sm:px-6">
          <Brand />

          <nav className="hidden lg:flex items-center gap-0.5 rounded-full bg-[var(--color-surface-muted)]/70 dark:bg-white/5 p-1 border border-[var(--color-border)]/70">
            {links.map((link) => {
              const isActive = activeId === link.id;
              return (
                <a
                  key={link.href}
                  href={link.href}
                  className={`px-3.5 py-1.5 rounded-full text-[13px] font-medium transition-all duration-200 ${
                    isActive
                      ? 'bg-[var(--color-surface)] dark:bg-teal-600 text-teal-700 dark:text-white shadow-sm'
                      : 'text-[var(--color-muted)] hover:text-[var(--color-text-strong)]'
                  }`}
                >
                  {link.label}
                </a>
              );
            })}
          </nav>

          <div className="hidden lg:flex items-center gap-2.5">
            <button
              onClick={onToggleDarkMode}
              aria-label="Toggle dark mode"
              className="w-10 h-10 rounded-xl flex items-center justify-center text-[var(--color-muted)] hover:text-[var(--color-text-strong)] hover:bg-[var(--color-surface-muted)] border border-transparent hover:border-[var(--color-border)] transition-all"
            >
              {darkMode ? <Sun className="w-[18px] h-[18px] text-gold-400" /> : <Moon className="w-[18px] h-[18px]" />}
            </button>
            <Link
              href="/login"
              className="group inline-flex items-center gap-2 px-5 py-2.5 text-[13px] font-semibold rounded-xl bg-teal-600 hover:bg-teal-700 text-white shadow-md shadow-teal-900/20 hover:shadow-lg transition-all duration-200 hover:-translate-y-0.5"
            >
              Portal Login
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>

          <div className="flex lg:hidden items-center gap-2">
            <button
              onClick={onToggleDarkMode}
              aria-label="Toggle dark mode"
              className="w-9 h-9 rounded-xl flex items-center justify-center text-[var(--color-muted)] hover:bg-[var(--color-surface-muted)] transition-colors"
            >
              {darkMode ? <Sun className="w-[18px] h-[18px] text-gold-400" /> : <Moon className="w-[18px] h-[18px]" />}
            </button>
            <button
              className="w-9 h-9 rounded-xl flex items-center justify-center text-[var(--color-text-strong)] hover:bg-[var(--color-surface-muted)] transition-colors"
              onClick={() => setOpen(!open)}
              aria-label={open ? 'Close menu' : 'Open menu'}
              aria-expanded={open}
            >
              {open ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile menu */}
        <div
          className={`lg:hidden overflow-hidden transition-all duration-300 ease-out ${
            open ? 'max-h-[460px] opacity-100' : 'max-h-0 opacity-0'
          }`}
        >
          <div className="border-t border-[var(--color-border)] px-4 py-4 space-y-1">
            {links.map((link) => {
              const isActive = activeId === link.id;
              return (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setOpen(false)}
                  className={`block px-4 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-teal-500/12 text-teal-700 dark:text-teal-300'
                      : 'text-[var(--color-text)] hover:bg-[var(--color-surface-muted)]'
                  }`}
                >
                  {link.label}
                </a>
              );
            })}
            <div className="pt-3 mt-2 border-t border-[var(--color-border)]">
              <Link
                href="/login"
                onClick={() => setOpen(false)}
                className="flex w-full items-center justify-center gap-2 px-5 py-3 text-sm font-semibold rounded-xl bg-teal-600 text-white shadow-md shadow-teal-900/20"
              >
                Portal Login
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
