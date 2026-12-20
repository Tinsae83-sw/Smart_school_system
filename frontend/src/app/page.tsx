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
import type { SchoolInfo } from '@/components/landing/landingData';

type ContactInfo = {
  school_name?: string;
  tagline?: string;
  address?: string;
  phone?: string;
  email?: string;
};

const defaultStats = [
  { label: 'Students', value: '1,200+' },
  { label: 'Teachers', value: '85+' },
  { label: 'Classes', value: '32' },
  { label: 'Departments', value: '10' },
];

const fallbackContact = {
  school_name: 'Yekatit 25/67 Secondary School',
  tagline: 'Building Knowledge. Inspiring Character. Shaping the Future.',
  mission:
    'To provide quality education through effective teaching, modern learning approaches, strong ethical values, and meaningful collaboration between students, teachers, parents, and the wider community.',
  vision: undefined as string | undefined,
  address: '[Official School Address]',
  phone: '[Official Phone Number]',
  email: undefined as string | undefined,
};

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

  const schoolName = schoolInfo?.school_name || fallbackContact.school_name;
  const schoolNameAmharic = schoolInfo?.school_name_amharic || 'የካቲት 25/67 ትምህርት ቤት';
  const tagline = schoolInfo?.tagline || fallbackContact.tagline;
  const mission = schoolInfo?.mission || fallbackContact.mission;
  const vision = schoolInfo?.vision;

  const stats = schoolInfo?.statistics
    ? [
        { label: 'Students', value: schoolInfo.statistics.total_students?.toLocaleString?.() ?? String(schoolInfo.statistics.total_students ?? defaultStats[0].value) },
        { label: 'Teachers', value: String(schoolInfo.statistics.total_teachers ?? defaultStats[1].value) },
        { label: 'Classes', value: String(schoolInfo.statistics.total_classes ?? defaultStats[2].value) },
        { label: 'Departments', value: String(schoolInfo.statistics.total_departments ?? defaultStats[3].value) },
      ]
    : defaultStats;

  const contactRows: { icon: LucideIcon; label: string; value: string }[] = contactInfo
    ? [
        { icon: School, label: contactInfo.school_name || schoolName, value: contactInfo.tagline || tagline },
        { icon: MapPin, label: 'Address', value: contactInfo.address || fallbackContact.address },
        { icon: Phone, label: 'Phone', value: contactInfo.phone || fallbackContact.phone },
        ...(contactInfo.email ? [{ icon: Mail, label: 'Email', value: contactInfo.email }] : []),
      ]
    : [
        { icon: School, label: fallbackContact.school_name, value: fallbackContact.tagline },
        { icon: MapPin, label: 'Address', value: fallbackContact.address },
        { icon: Phone, label: 'Phone', value: fallbackContact.phone },
      ];

  return (
    <div className="min-h-screen bg-[var(--color-bg)] text-[var(--color-text)] font-sans">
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
          address: contactInfo?.address,
          phone: contactInfo?.phone,
          email: contactInfo?.email,
        }}
      />
    </div>
  );
}
