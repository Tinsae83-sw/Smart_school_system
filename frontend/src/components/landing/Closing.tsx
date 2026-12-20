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
    { label: 'Login', href: '/login' },
    { label: 'Get Started', href: '/registeral/register' },
    { label: 'Contact', href: '#contact' },
  ],
};

export function CTA({ schoolName }: { schoolName: string }) {
  return (
    <section className="px-5 sm:px-6 lg:px-8 pb-24">
      <Reveal>
        <div className="section-inner">
          <div className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-navy-800 via-navy-700 to-teal-900 px-8 py-14 md:px-16 md:py-20 shadow-2xl">
            {/* decorations */}
            <div className="absolute inset-0 pointer-events-none overflow-hidden">
              <div className="absolute -top-24 -right-24 w-96 h-96 rounded-full bg-teal-400/20 blur-3xl animate-float" />
              <div className="absolute -bottom-32 -left-16 w-80 h-80 rounded-full bg-gold-400/10 blur-3xl animate-float-slow" />
              <div
                className="absolute inset-0 opacity-20"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.08) 1px, transparent 1px)',
                  backgroundSize: '40px 40px',
                  maskImage: 'radial-gradient(ellipse at center, black 30%, transparent 75%)',
                  WebkitMaskImage: 'radial-gradient(ellipse at center, black 30%, transparent 75%)',
                }}
              />
            </div>

            <div className="relative z-10 flex flex-col lg:flex-row items-center justify-between gap-10 text-center lg:text-left">
              <div className="max-w-2xl">
                <h2 className="text-3xl md:text-5xl font-bold text-white tracking-tight mb-4">
                  Ready to connect your entire school?
                </h2>
                <p className="text-teal-100/90 text-lg leading-relaxed">
                  Join {schoolName} on Smart School Connect and give every student, teacher, and parent a seat at the table — starting today.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row items-center gap-4 flex-shrink-0">
                <Link
                  href="/registeral/register"
                  className="group px-8 py-4 bg-white text-navy-800 font-bold rounded-2xl hover:bg-teal-50 transition-all duration-300 shadow-lg hover:shadow-xl hover:-translate-y-0.5 flex items-center gap-2"
                >
                  Get Started
                  <ArrowUpRight className="w-5 h-5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                </Link>
                <Link
                  href="/login"
                  className="px-8 py-4 bg-white/10 text-white border border-white/25 font-semibold rounded-2xl hover:bg-white/20 transition-all duration-300 backdrop-blur-sm"
                >
                  Sign In
                </Link>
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
    <footer className="bg-navy-900 text-navy-200">
      <div className="max-w-7xl mx-auto px-5 sm:px-6 lg:px-8 py-16">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4">
          {/* Brand */}
          <div className="lg:col-span-1">
            <Brand light />
            <p className="mt-5 text-sm leading-relaxed text-navy-300/80 max-w-xs">
              {tagline} Powered by Smart School Connect — the connected platform for modern school management.
            </p>
          </div>

          {/* Links */}
          {Object.entries(footerLinks).map(([heading, items]) => (
            <div key={heading}>
              <h4 className="text-white font-bold text-sm uppercase tracking-wider mb-5">{heading}</h4>
              <ul className="space-y-3">
                {items.map((item) => (
                  <li key={item.label}>
                    <Link
                      href={item.href}
                      className="text-sm text-navy-300/80 hover:text-teal-300 transition-colors inline-flex items-center gap-2 group"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-teal-500/60 group-hover:bg-teal-300 transition-colors" />
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}

          {/* Contact */}
          <div>
            <h4 className="text-white font-bold text-sm uppercase tracking-wider mb-5">Contact</h4>
            <ul className="space-y-3 text-sm text-navy-300/80">
              <li className="flex items-start gap-3">
                <MapPin className="w-4 h-4 text-teal-400 flex-shrink-0 mt-0.5" />
                <span>{contact.address || 'Addis Ababa, Ethiopia'}</span>
              </li>
              {contact.phone && (
                <li className="flex items-start gap-3">
                  <Phone className="w-4 h-4 text-teal-400 flex-shrink-0 mt-0.5" />
                  <span>{contact.phone}</span>
                </li>
              )}
              {contact.email && (
                <li className="flex items-start gap-3">
                  <Mail className="w-4 h-4 text-teal-400 flex-shrink-0 mt-0.5" />
                  <span className="break-all">{contact.email}</span>
                </li>
              )}
            </ul>
          </div>
        </div>

        <div className="mt-14 pt-8 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-sm text-navy-300/60">
            &copy; {year} {schoolName}. All rights reserved.
          </p>
          <div className="flex items-center gap-6 text-sm text-navy-300/60">
            <Link href="#" className="hover:text-teal-300 transition-colors">Terms</Link>
            <Link href="#" className="hover:text-teal-300 transition-colors">Privacy</Link>
            <Link href="#contact" className="hover:text-teal-300 transition-colors">Contact</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
