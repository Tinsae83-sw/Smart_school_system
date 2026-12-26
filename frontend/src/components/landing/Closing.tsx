import Link from 'next/link';
import { ArrowUpRight, Mail, MapPin, Phone } from 'lucide-react';
import { Reveal } from './Reveal';
import { Brand } from './Navbar';

const footerLinks = {
  Platform: [
    { label: 'Features', href: '#features' },
    { label: 'How It Works', href: '#how-it-works' },
    { label: 'User Roles', href: '#roles' },
    { label: 'About', href: '#about' },
  ],
  Access: [
    { label: 'Portal Login', href: '/login' },
    { label: 'Contact Office', href: '#contact' },
  ],
};

export function CTA({ schoolName }: { schoolName: string }) {
  return (
    <section className="px-4 sm:px-6 lg:px-8 pb-16 sm:pb-24">
      <Reveal>
        <div className="max-w-7xl mx-auto">
          <div className="relative overflow-hidden rounded-[1.5rem] sm:rounded-[2rem] bg-gradient-to-br from-navy-800 via-navy-700 to-teal-900 px-6 py-10 sm:px-12 sm:py-16 lg:px-16 lg:py-20 shadow-[0_24px_70px_rgb(7_12_22/30%)] border border-white/10">
            {/* Ambient decorations */}
            <div className="pointer-events-none absolute inset-0 overflow-hidden">
              <div className="absolute -top-24 -right-24 w-96 h-96 rounded-full bg-teal-400/20 blur-3xl animate-float" />
              <div className="absolute -bottom-32 -left-16 w-80 h-80 rounded-full bg-gold-400/15 blur-3xl animate-float-slow" />
              <div
                className="absolute inset-0 opacity-20"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.08) 1px, transparent 1px)',
                  backgroundSize: '42px 42px',
                  maskImage: 'radial-gradient(ellipse at center, black 30%, transparent 78%)',
                  WebkitMaskImage: 'radial-gradient(ellipse at center, black 30%, transparent 78%)',
                }}
              />
            </div>

            <div className="relative z-10 flex flex-col lg:flex-row items-center justify-between gap-9 text-center lg:text-left">
              <div className="max-w-2xl">
                <p className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-gold-300 backdrop-blur-sm mb-5">
                  Start Connecting Today
                </p>
                <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-white tracking-tight leading-[1.1] mb-4">
                  Ready to step into a smarter school?
                </h2>
                <p className="text-teal-100/90 text-base sm:text-lg leading-relaxed">
                  Join {schoolName} on Smart School Connect and give every student, teacher, and parent one modern place to thrive.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row items-center gap-3.5 shrink-0 w-full sm:w-auto">
                <Link
                  href="/login"
                  className="group w-full sm:w-auto justify-center px-8 py-4 bg-[#B8860B] hover:bg-[#9A7209] text-white font-bold rounded-xl transition-all duration-200 shadow-lg hover:shadow-xl hover:-translate-y-0.5 flex items-center gap-2"
                >
                  Portal Login
                  <ArrowUpRight className="w-5 h-5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                </Link>
                <a
                  href="#contact"
                  className="w-full sm:w-auto text-center px-7 py-4 bg-white/10 text-white border border-white/25 font-semibold rounded-xl hover:bg-white/20 transition-all duration-200 backdrop-blur-sm"
                >
                  Contact Office
                </a>
              </div>
            </div>
          </div>
        </div>
      </Reveal>
    </section>
  );
}

export function Footer({
  schoolName,
  tagline,
  contact,
}: {
  schoolName: string;
  tagline: string;
  contact: { address?: string; phone?: string; email?: string };
}) {
  const year = new Date().getFullYear();
  return (
    <footer className="bg-navy-900 text-navy-200 border-t border-white/10">
      <div className="max-w-7xl mx-auto px-5 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="grid gap-8 sm:gap-10 grid-cols-2 lg:grid-cols-4">
          {/* Brand */}
          <div className="col-span-2 lg:col-span-1">
            <Brand light />
            <p className="mt-5 text-sm leading-relaxed text-navy-300/80 max-w-xs">
              {tagline} Powered by Smart School Connect — the unified platform for modern school management.
            </p>
          </div>

          {/* Links */}
          {Object.entries(footerLinks).map(([heading, items]) => (
            <div key={heading}>
              <h4 className="text-white font-bold text-xs uppercase tracking-[0.14em] mb-5">{heading}</h4>
              <ul className="space-y-3">
                {items.map((item) => (
                  <li key={item.label}>
                    <Link
                      href={item.href}
                      className="text-sm text-navy-300/80 hover:text-teal-300 transition-colors inline-flex items-center gap-2 group"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-teal-500/60 group-hover:bg-gold-400 transition-colors" />
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}

          {/* Contact */}
          <div className="col-span-2 lg:col-span-1">
            <h4 className="text-white font-bold text-xs uppercase tracking-[0.14em] mb-5">School Office</h4>
            <ul className="space-y-3 text-sm text-navy-300/80">
              <li className="flex items-start gap-3">
                <MapPin className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" />
                <span>{contact.address || 'Addis Ababa, Ethiopia'}</span>
              </li>
              {contact.phone && (
                <li className="flex items-start gap-3">
                  <Phone className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" />
                  <span>{contact.phone}</span>
                </li>
              )}
              {contact.email && (
                <li className="flex items-start gap-3">
                  <Mail className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" />
                  <span className="break-all">{contact.email}</span>
                </li>
              )}
            </ul>
          </div>
        </div>

        <div className="mt-12 pt-7 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-xs sm:text-sm text-navy-300/65">
            &copy; {year} {schoolName}. All rights reserved.
          </p>
          <div className="flex items-center gap-6 text-xs sm:text-sm text-navy-300/65">
            <a href="#features" className="hover:text-teal-300 transition-colors">Platform</a>
            <a href="#roles" className="hover:text-teal-300 transition-colors">Roles</a>
            <a href="#contact" className="hover:text-teal-300 transition-colors">Contact</a>
          </div>
        </div>
      </div>
    </footer>
  );
}
