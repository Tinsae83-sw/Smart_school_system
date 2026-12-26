'use client';

import { useState, useEffect } from 'react';
import { API_BASE } from '@/lib/api';
import { useTheme } from '@/contexts/ThemeContext';
import Navbar from '@/components/landing/Navbar';
import Hero from '@/components/landing/Hero';
import { StatsBand, About, Features, HowItWorks, Roles, Contact } from '@/components/landing/Sections';
import { CTA, Footer } from '@/components/landing/Closing';
import type { LucideIcon } from 'lucide-react';
import { School, MapPin, Phone, Mail } from 'lucide-react';
import { cleanText, DEFAULT_SCHOOL_FALLBACKS, type SchoolInfo, type ContactInfo } from '@/components/landing/landingData';

const defaultStats = [
  { label: 'Students', value: '1,200+' },
  { label: 'Teachers', value: '85+' },
  { label: 'Classes', value: '32' },
  { label: 'Departments', value: '10' },
];

export default function LandingPage() {
  const { resolvedTheme, setTheme } = useTheme();
  const darkMode = resolvedTheme === 'dark';
  const [schoolInfo, setSchoolInfo] = useState<SchoolInfo | null>(null);
  const [contactInfo, setContactInfo] = useState<ContactInfo | null>(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [schoolRes, contactRes] = await Promise.all([
          fetch(`${API_BASE}/public/school-info`),
          fetch(`${API_BASE}/public/contact-info`),
        ]);

        if (schoolRes.ok) {
          const schoolData = await schoolRes.json();
          setSchoolInfo(schoolData.data);
        }
        if (contactRes.ok) {
          const contactData = await contactRes.json();
          setContactInfo(contactData.data);
        }
      } catch (error) {
        console.error('Error fetching landing page data:', error);
      }
    };

    fetchData();
  }, []);

  const schoolName = cleanText(schoolInfo?.school_name, DEFAULT_SCHOOL_FALLBACKS.schoolName);
  const schoolNameAmharic = cleanText(schoolInfo?.school_name_amharic, DEFAULT_SCHOOL_FALLBACKS.schoolNameAmharic);
  const tagline = cleanText(schoolInfo?.tagline, DEFAULT_SCHOOL_FALLBACKS.tagline);
  const mission = cleanText(schoolInfo?.mission, DEFAULT_SCHOOL_FALLBACKS.mission);
  const vision = cleanText(schoolInfo?.vision, DEFAULT_SCHOOL_FALLBACKS.vision);

  const address = cleanText(contactInfo?.address, DEFAULT_SCHOOL_FALLBACKS.address);
  const phone = cleanText(contactInfo?.phone, DEFAULT_SCHOOL_FALLBACKS.phone);
  const email = cleanText(contactInfo?.email, DEFAULT_SCHOOL_FALLBACKS.email);

  const stats = schoolInfo?.statistics
    ? [
        {
          label: 'Students',
          value:
            schoolInfo.statistics.total_students?.toLocaleString?.() ??
            String(schoolInfo.statistics.total_students ?? defaultStats[0].value),
        },
        { label: 'Teachers', value: String(schoolInfo.statistics.total_teachers ?? defaultStats[1].value) },
        { label: 'Classes', value: String(schoolInfo.statistics.total_classes ?? defaultStats[2].value) },
        { label: 'Departments', value: String(schoolInfo.statistics.total_departments ?? defaultStats[3].value) },
      ]
    : defaultStats;

  const contactRows: { icon: LucideIcon; label: string; value: string }[] = [
    { icon: School, label: cleanText(contactInfo?.school_name, schoolName), value: cleanText(contactInfo?.tagline, tagline) },
    { icon: MapPin, label: 'Address', value: address },
    { icon: Phone, label: 'Phone', value: phone },
    ...(email ? [{ icon: Mail, label: 'Email', value: email }] : []),
  ];

  return (
    <div className="landing-theme min-h-screen bg-[var(--color-bg)] text-[var(--color-text)] font-sans overflow-x-clip">
      <Navbar darkMode={darkMode} onToggleDarkMode={() => setTheme(darkMode ? 'light' : 'dark')} />
      <main>
        <Hero schoolName={schoolName} schoolNameAmharic={schoolNameAmharic} tagline={tagline} />
        <StatsBand stats={stats} />
        <About schoolName={schoolName} mission={mission} vision={vision} />
        <Features />
        <HowItWorks />
        <Roles />
        <Contact schoolName={schoolName} contactRows={contactRows} />
        <CTA schoolName={schoolName} />
      </main>
      <Footer
        schoolName={schoolName}
        tagline={tagline}
        contact={{
          address,
          phone,
          email,
        }}
      />
    </div>
  );
}
