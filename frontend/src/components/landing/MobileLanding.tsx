'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Building2,
  GraduationCap,
  Info,
  Mail,
  Menu,
  MessageCircle,
  Moon,
  Phone,
  ShieldCheck,
  Sparkles,
  Sun,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';

type Stat = { label: string; value: string };
type MetaItem = { label: string; value: string };
type Program = { grade: string; description: string };
type ContactRow = { icon: LucideIcon; label: string; value: string };

type Props = {
  schoolName: string;
  schoolNameAmharic: string;
  tagline: string;
  mission: string;
  vision?: string;
  stats: Stat[];
  metaItems: MetaItem[];
  programs: Program[];
  contactRows: ContactRow[];
  phone?: string;
  email?: string;
  address?: string;
  darkMode: boolean;
  onToggleDarkMode: () => void;
};

type View = 'home' | 'about' | 'academics' | 'campus' | 'contact';

const menuItems: { id: View; label: string; am: string; icon: LucideIcon }[] = [
  { id: 'home', label: 'Home', am: 'መነሻ', icon: Sparkles },
  { id: 'about', label: 'About', am: 'ስለ ትምህርት ቤቱ', icon: Info },
  { id: 'academics', label: 'Academics', am: 'ትምህርት', icon: GraduationCap },
  { id: 'campus', label: 'Campus', am: 'ግቢ', icon: Building2 },
  { id: 'contact', label: 'Contact', am: 'አግኙን', icon: MessageCircle },
];

const campusFeatures = [
  { icon: BookOpen, title: 'Modern Facilities', text: 'Well-equipped classrooms, labs, library and computer labs.' },
  { icon: ShieldCheck, title: 'Safe Environment', text: 'A secure, disciplined and supportive campus.' },
  { icon: Users, title: 'Green Spaces', text: 'Outdoor areas for sport, play and social activities.' },
];

export default function MobileLanding({
  schoolName,
  schoolNameAmharic,
  tagline,
  mission,
  vision,
  stats,
  metaItems,
  programs,
  contactRows,
  phone,
  email,
  darkMode,
  onToggleDarkMode,
}: Props) {
  const [view, setView] = useState<View>('home');
  const [menuOpen, setMenuOpen] = useState(false);

  const go = (v: View) => {
    setView(v);
    setMenuOpen(false);
  };

  const panel = darkMode ? 'bg-slate-800/70 border-slate-700' : 'bg-white/80 border-slate-200';
  const subText = darkMode ? 'text-slate-300' : 'text-slate-600';

  const renderView = () => {
    switch (view) {
      case 'about':
        return (
          <div className="space-y-3">
            <div
              className={`grid grid-cols-4 gap-1.5 rounded-2xl p-2.5 backdrop-blur-md border ${
                darkMode ? 'bg-slate-800/60 border-slate-700' : 'bg-white/15 border-white/20'
              }`}
            >
              {stats.map((s) => (
                <div key={s.label} className="text-center">
                  <div className="text-base font-bold text-teal-300 leading-tight">{s.value}</div>
                  <div className="text-[9px] text-teal-200/70 mt-0.5">{s.label}</div>
                </div>
              ))}
            </div>
            <Panel icon={Info} title="Our Mission" darkMode={darkMode}>
              <p className={`text-xs leading-snug line-clamp-4 ${subText}`}>{mission}</p>
            </Panel>
            {vision && (
              <Panel icon={Award} title="Our Vision" darkMode={darkMode}>
                <p className={`text-xs leading-snug line-clamp-3 ${subText}`}>{vision}</p>
              </Panel>
            )}
            {metaItems.length > 0 && (
              <div className={`rounded-2xl border p-3 grid grid-cols-2 gap-2 ${panel}`}>
                {metaItems.map((m) => (
                  <div key={m.label}>
                    <div className={`text-[10px] uppercase tracking-wide ${subText}`}>{m.label}</div>
                    <div className="text-sm font-bold text-teal-600 dark:text-teal-300">{m.value}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );

      case 'academics':
        return (
          <div className="grid grid-cols-2 gap-2">
            {programs.map((p) => (
              <div key={p.grade} className={`rounded-2xl border p-2.5 ${panel}`}>
                <div className="flex items-center gap-2 mb-1">
                  <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-teal-500 to-teal-700 flex items-center justify-center flex-shrink-0">
                    <GraduationCap className="w-4 h-4 text-white" />
                  </div>
                  <div className="text-xs font-bold text-teal-600 dark:text-teal-300 leading-tight">{p.grade}</div>
                </div>
                <p className={`text-[11px] leading-snug line-clamp-3 ${subText}`}>{p.description}</p>
              </div>
            ))}
          </div>
        );

      case 'campus':
        return (
          <div className="space-y-3">
            <div className="rounded-2xl overflow-hidden h-24 shadow-lg">
              <img src="/school-building.png" alt="School building" className="w-full h-full object-cover" />
            </div>
            <div className="grid grid-cols-1 gap-2">
            {campusFeatures.map((f) => (
              <div key={f.title} className={`rounded-2xl border p-2.5 flex items-center gap-2.5 ${panel}`}>
                <div className="w-9 h-9 rounded-xl bg-teal-600 flex items-center justify-center flex-shrink-0">
                  <f.icon className="w-4 h-4 text-white" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold leading-tight">{f.title}</div>
                  <p className={`text-[11px] leading-snug line-clamp-1 ${subText}`}>{f.text}</p>
                </div>
              </div>
            ))}
            </div>
          </div>
        );

      case 'contact':
        return (
          <div className="space-y-2.5">
            {contactRows.map(({ icon: Icon, label, value }) => (
              <div key={label} className={`rounded-2xl border p-2.5 flex items-center gap-2.5 ${panel}`}>
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-teal-500 to-cyan-500 flex items-center justify-center flex-shrink-0">
                  <Icon className="w-4 h-4 text-white" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold leading-tight">{label}</div>
                  <p className={`text-[11px] leading-snug line-clamp-1 ${subText}`}>{value}</p>
                </div>
              </div>
            ))}
            <div className="flex gap-3 pt-1">
              {phone && (
                <a href={`tel:${phone}`} className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-teal-600 text-white text-sm font-bold">
                  <Phone className="w-4 h-4" /> Call
                </a>
              )}
              {email && (
                <a href={`mailto:${email}`} className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-teal-600 text-white text-sm font-bold">
                  <Mail className="w-4 h-4" /> Email
                </a>
              )}
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  const activeItem = menuItems.find((m) => m.id === view);

  return (
    <div
      className={`h-screen supports-[height:100dvh]:h-[100dvh] overflow-hidden flex flex-col relative ${
        darkMode ? 'bg-slate-900 text-slate-100' : 'bg-slate-50 text-slate-900'
      }`}
    >
      {/* Background image */}
      <div className="absolute inset-0 z-0">
        <img src="/hero-campus.jpg" alt="School campus" className="w-full h-full object-cover" />
        <div
          className={`absolute inset-0 ${
            darkMode
              ? 'bg-gradient-to-b from-slate-900/70 via-slate-900/80 to-slate-900/95'
              : 'bg-gradient-to-b from-teal-950/60 via-teal-950/75 to-teal-950/90'
          }`}
        />
      </div>

      {/* Sidebar overlay */}
      {menuOpen && (
        <div className="absolute inset-0 z-30 bg-black/50" onClick={() => setMenuOpen(false)} />
      )}

      {/* Sidebar drawer */}
      <aside
        className={`absolute top-0 left-0 bottom-0 z-40 w-64 flex flex-col p-5 transform transition-transform duration-300 ${
          menuOpen ? 'translate-x-0' : '-translate-x-full'
        } ${darkMode ? 'bg-slate-900 border-r border-slate-700' : 'bg-white border-r border-slate-200'}`}
      >
        <div className="flex items-center gap-3 mb-6">
          <div className="w-11 h-11 rounded-xl overflow-hidden shadow">
            <img src="/school-logo.jpg" alt="School Logo" className="w-full h-full object-cover" />
          </div>
          <div>
            <span className="block text-sm font-bold text-teal-700 dark:text-teal-300 leading-tight">የካቲት 25/67</span>
            <span className="block text-[10px] opacity-70 leading-tight">{schoolName}</span>
          </div>
        </div>

        <nav className="flex-1 space-y-1.5">
          {menuItems.map((item) => (
            <button
              key={item.id}
              onClick={() => go(item.id)}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-left text-sm font-semibold transition-colors ${
                view === item.id
                  ? 'bg-teal-600 text-white'
                  : darkMode
                    ? 'text-slate-200 hover:bg-slate-800'
                    : 'text-slate-700 hover:bg-teal-50'
              }`}
            >
              <item.icon className="w-5 h-5" />
              <span className="flex-1">{item.label}</span>
              <span className="text-xs opacity-60">{item.am}</span>
            </button>
          ))}
        </nav>

        <div className="space-y-2 pt-4 border-t border-slate-200 dark:border-slate-700">
          <Link
            href="/login"
            onClick={() => setMenuOpen(false)}
            className="flex items-center justify-center gap-2 w-full px-4 py-3 rounded-xl bg-teal-600 text-white text-sm font-bold"
          >
            Login <ArrowRight className="w-4 h-4" />
          </Link>
          <button
            onClick={onToggleDarkMode}
            className={`flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-xl text-sm font-semibold border ${
              darkMode ? 'border-slate-700 text-slate-200' : 'border-slate-200 text-slate-700'
            }`}
          >
            {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            {darkMode ? 'Light Mode' : 'Dark Mode'}
          </button>
        </div>
      </aside>

      {/* Top bar */}
      <header className="relative z-10 flex items-center justify-between px-4 pt-4">
        {view === 'home' ? (
          <button
            onClick={() => setMenuOpen(true)}
            aria-label="Open menu"
            className="p-2.5 rounded-xl bg-white/10 backdrop-blur-md border border-white/15 text-white hover:bg-white/20 transition-colors"
          >
            <Menu className="w-5 h-5" />
          </button>
        ) : (
          <button
            onClick={() => go('home')}
            aria-label="Back to home"
            className={`p-2.5 rounded-xl backdrop-blur-md border transition-colors ${
              darkMode
                ? 'bg-slate-800/70 border-slate-700 text-slate-100'
                : 'bg-white/80 border-slate-200 text-slate-800'
            }`}
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
        )}

        <div className="flex items-center gap-2">
          <div className="w-10 h-10 rounded-xl overflow-hidden shadow-lg ring-2 ring-white/20">
            <img src="/school-logo.jpg" alt="School Logo" className="w-full h-full object-cover" />
          </div>
          <Link
            href="/login"
            className="px-4 py-2 rounded-xl bg-white text-teal-800 text-sm font-bold shadow hover:bg-teal-50 transition-colors"
          >
            Login
          </Link>
        </div>
      </header>

      {/* Content — single screen, never scrolls the page */}
      {view === 'home' ? (
        <main className="relative z-10 flex-1 flex flex-col justify-center px-5 min-h-0">
          <div className="inline-flex items-center gap-1.5 self-start px-3 py-1.5 rounded-full bg-teal-400/20 border border-teal-300/30 text-teal-100 text-xs font-semibold mb-4 backdrop-blur-sm">
            <Sparkles className="w-3.5 h-3.5 text-teal-300" />
            Admissions Open
          </div>

          <h1 className="text-white font-bold leading-tight drop-shadow-lg">
            <span className="block text-2xl">{schoolNameAmharic}</span>
            <span className="block text-xl mt-1 bg-gradient-to-r from-teal-300 to-teal-200 bg-clip-text text-transparent">
              {schoolName}
            </span>
          </h1>

          <p className="text-teal-50/90 text-sm mt-3 leading-relaxed line-clamp-2 max-w-sm font-medium drop-shadow">
            {tagline}
          </p>
        </main>
      ) : (
        <main className="relative z-10 flex-1 min-h-0 overflow-y-auto px-4 py-3">
          <div className="flex items-center gap-2 mb-3">
            {activeItem && <activeItem.icon className="w-5 h-5 text-teal-600 dark:text-teal-300" />}
            <h2 className="text-lg font-bold">{activeItem?.label}</h2>
            {activeItem && view !== 'home' && (
              <span className="text-xs opacity-60 ml-auto">{activeItem.am}</span>
            )}
          </div>
          {renderView()}
        </main>
      )}

      {/* Bottom actions — home only */}
      {view === 'home' && (
        <footer className="relative z-10 px-5 pb-6 pt-2">
          <div className="flex gap-3">
            {phone ? (
              <a
                href={`tel:${phone}`}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-3.5 rounded-2xl bg-gradient-to-r from-orange-500 to-orange-600 text-white font-bold text-sm shadow-lg hover:from-orange-600 hover:to-orange-700 transition-all"
              >
                Apply Now <ArrowRight className="w-4 h-4" />
              </a>
            ) : email ? (
              <a
                href={`mailto:${email}`}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-3.5 rounded-2xl bg-gradient-to-r from-orange-500 to-orange-600 text-white font-bold text-sm shadow-lg hover:from-orange-600 hover:to-orange-700 transition-all"
              >
                Apply Now <ArrowRight className="w-4 h-4" />
              </a>
            ) : (
              <Link
                href="/login"
                className="flex-1 flex items-center justify-center gap-2 px-4 py-3.5 rounded-2xl bg-gradient-to-r from-orange-500 to-orange-600 text-white font-bold text-sm shadow-lg hover:from-orange-600 hover:to-orange-700 transition-all"
              >
                Apply Now <ArrowRight className="w-4 h-4" />
              </Link>
            )}
            <Link
              href="/login"
              className="flex-1 flex items-center justify-center px-4 py-3.5 rounded-2xl bg-white/15 border border-white/25 text-white font-bold text-sm backdrop-blur-md hover:bg-white/25 transition-all"
            >
              Login
            </Link>
          </div>

          {(phone || email) && (
            <div className="flex items-center justify-center gap-4 mt-3 text-[11px] text-teal-100/80">
              {phone && (
                <a href={`tel:${phone}`} className="flex items-center gap-1 hover:text-white transition-colors">
                  <Phone className="w-3 h-3" /> {phone}
                </a>
              )}
              {email && (
                <a href={`mailto:${email}`} className="flex items-center gap-1 hover:text-white transition-colors">
                  <Mail className="w-3 h-3" /> Email
                </a>
              )}
            </div>
          )}
        </footer>
      )}

      {/* Close button inside drawer area on small screens */}
      {menuOpen && (
        <button
          onClick={() => setMenuOpen(false)}
          aria-label="Close menu"
          className="absolute top-4 right-4 z-50 p-2 rounded-xl bg-white/10 backdrop-blur-md border border-white/15 text-white"
        >
          <X className="w-5 h-5" />
        </button>
      )}
    </div>
  );
}

function Panel({
  icon: Icon,
  title,
  children,
  darkMode,
}: {
  icon: LucideIcon;
  title: string;
  children: React.ReactNode;
  darkMode: boolean;
}) {
  return (
    <div className={`rounded-2xl border p-3 ${darkMode ? 'bg-slate-800/70 border-slate-700' : 'bg-white/80 border-slate-200'}`}>
      <div className="flex items-center gap-2 mb-1.5">
        <div className="w-8 h-8 rounded-lg bg-teal-600 flex items-center justify-center">
          <Icon className="w-4 h-4 text-white" />
        </div>
        <h3 className="text-sm font-bold">{title}</h3>
      </div>
      {children}
    </div>
  );
}
