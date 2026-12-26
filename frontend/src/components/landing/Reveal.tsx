'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';

export function Reveal({
  children,
  delay = 0,
  className = '',
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.1, rootMargin: '0px 0px -32px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delay}ms` }}
      className={`transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        visible ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 translate-y-7 scale-[0.985]'
      } ${className}`}
    >
      {children}
    </div>
  );
}

export function Eyebrow({ children, light = false }: { children: ReactNode; light?: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-[11px] font-semibold tracking-[0.14em] uppercase border ${
        light
          ? 'bg-white/10 text-teal-100 border-white/20 backdrop-blur-md'
          : 'bg-teal-500/10 text-teal-700 dark:text-teal-300 border-teal-500/20'
      }`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${light ? 'bg-gold-400' : 'bg-teal-500'} animate-pulse`} />
      {children}
    </span>
  );
}

export function SectionHeader({
  eyebrow,
  title,
  subtitle,
  align = 'center',
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  align?: 'center' | 'left';
}) {
  const isLeft = align === 'left';
  return (
    <Reveal className={`${isLeft ? 'text-left max-w-2xl' : 'text-center max-w-3xl mx-auto'} mb-12 md:mb-16`}>
      {eyebrow && (
        <div className="mb-4">
          <Eyebrow>{eyebrow}</Eyebrow>
        </div>
      )}
      <h2 className="text-3xl sm:text-4xl lg:text-[2.9rem] font-bold tracking-[-0.03em] leading-[1.12] text-[var(--color-text-strong)]">
        {title}
      </h2>
      {subtitle && (
        <p className={`mt-4 text-base sm:text-lg text-[var(--color-muted)] leading-relaxed ${isLeft ? '' : 'max-w-2xl mx-auto'}`}>
          {subtitle}
        </p>
      )}
    </Reveal>
  );
}
