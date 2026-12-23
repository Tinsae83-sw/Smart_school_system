'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Menu, X, ArrowRight, Moon, Sun } from 'lucide-react';

const links = [
  { href: '#home', label: 'Home' },
  { href: '#about', label: 'About' },
  { href: '#features', label: 'Features' },
  { href: '#how-it-works', label: 'How It Works' },
  { href: '#roles', label: 'Roles' },
  { href: '#contact', label: 'Contact' },
];

export function Brand({ light = false }: { light?: boolean }) {
  return (
    <Link href="/" className="flex items-center gap-3 group">
      <div className="relative w-10 h-10 rounded-xl bg-gradient-to-br from-teal-500 to-teal-700 flex items-center justify-center shadow-md shadow-teal-900/15 overflow-hidden ring-1 ring-white/30 sm:w-11 sm:h-11">
        <Image src="/school-logo.jpg" alt="Smart School Connect logo" width={88} height={88} className="h-full w-full object-cover" />
      </div>
      <div className="leading-tight">
        <span className={`block text-base font-bold tracking-tight sm:text-lg ${light ? 'text-white' : 'text-[var(--color-text-strong)]'}`}>
          Smart School <span className="text-teal-600 dark:text-teal-400">Connect</span>
        </span>
        <span className={`block text-[11px] font-medium tracking-wide ${light ? 'text-teal-200/80' : 'text-[var(--color-muted)]'}`}>
          Connected School Ecosystem
        </span>
      </div>
    </Link>
  );
}

export default function Navbar({ darkMode, onToggleDarkMode }: { darkMode: boolean; onToggleDarkMode: () => void }) {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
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

  const solid = scrolled || open;

  return (
    <header
      className={`fixed top-0 inset-x-0 z-[100] border-b backdrop-blur-xl transition-all duration-300 ${
        solid
          ? 'bg-[var(--color-surface)]/95 shadow-[var(--shadow-nav)] border-[var(--color-border)]'
          : 'bg-[var(--color-surface)]/85 border-[var(--color-border)]/70'
      }`}
    >
      <div className="max-w-7xl mx-auto px-5 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-[72px]">
          <Brand />

          <nav className="hidden lg:flex items-center gap-1 text-sm font-medium">
            {links.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="px-3 py-2 rounded-lg text-[var(--color-muted)] hover:text-[var(--color-text-strong)] hover:bg-teal-500/10 transition-colors xl:px-4"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="hidden lg:flex items-center gap-3">
            <button
              onClick={onToggleDarkMode}
              aria-label="Toggle dark mode"
              className="p-2.5 rounded-lg text-[var(--color-muted)] hover:text-[var(--color-text-strong)] hover:bg-[var(--color-surface-muted)] transition-colors"
            >
              {darkMode ? <Sun className="w-5 h-5 text-gold-500" /> : <Moon className="w-5 h-5" />}
            </button>
            <Link
              href="/login"
              className="px-5 py-2.5 text-sm font-semibold rounded-xl text-[var(--color-text-strong)] border border-[var(--color-border)] hover:border-teal-500/50 hover:bg-teal-500/5 transition-all"
            >
              Login
            </Link>
            <Link
              href="/registeral/register"
              className="group px-5 py-2.5 text-sm font-semibold rounded-xl bg-teal-600 text-white hover:bg-teal-700 shadow-lg shadow-teal-900/20 transition-all hover:-translate-y-0.5 flex items-center gap-2"
            >
              Get Started
              <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
            </Link>
          </div>

          <button
            className="lg:hidden p-2.5 rounded-lg text-[var(--color-text-strong)] hover:bg-[var(--color-surface-muted)] transition-colors"
            onClick={() => setOpen(!open)}
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
          >
            {open ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      <div
        className={`lg:hidden overflow-hidden transition-all duration-300 ease-out ${
          open ? 'max-h-[480px] opacity-100' : 'max-h-0 opacity-0'
        }`}
      >
        <div className="bg-[var(--color-surface)]/95 backdrop-blur-xl border-t border-[var(--color-border)] px-6 py-6 space-y-1">
          {links.map((link) => (
            <a
              key={link.href}
              href={link.href}
              onClick={() => setOpen(false)}
              className="block px-4 py-3 rounded-xl text-base font-medium text-[var(--color-text)] hover:bg-teal-500/10 hover:text-teal-700 dark:hover:text-teal-300 transition-colors"
            >
              {link.label}
            </a>
          ))}
          <div className="pt-4 flex items-center gap-3">
            <button
              onClick={onToggleDarkMode}
              aria-label="Toggle dark mode"
              className="p-2.5 rounded-lg text-[var(--color-muted)] hover:bg-[var(--color-surface-muted)]"
            >
              {darkMode ? <Sun className="w-5 h-5 text-gold-500" /> : <Moon className="w-5 h-5" />}
            </button>
            <Link
              href="/login"
              onClick={() => setOpen(false)}
              className="flex-1 text-center px-5 py-3 text-sm font-semibold rounded-xl border border-[var(--color-border)] text-[var(--color-text-strong)]"
            >
              Login
            </Link>
            <Link
              href="/registeral/register"
              onClick={() => setOpen(false)}
              className="flex-1 text-center px-5 py-3 text-sm font-semibold rounded-xl bg-teal-600 text-white"
            >
              Get Started
            </Link>
          </div>
        </div>
      </div>
    </header>
  );
}
