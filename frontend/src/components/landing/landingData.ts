export type Lang = 'en' | 'am';

export interface Statistics {
  total_students?: number;
  total_teachers?: number;
  total_classes?: number;
  total_departments?: number;
}

export interface DepartmentItem {
  department_id: number;
  name: string;
  code?: string | null;
  description?: string | null;
}

export interface SchoolInfo {
  school_name?: string;
  school_name_amharic?: string;
  tagline?: string;
  mission?: string;
  vision?: string;
  established_date?: string;
  principal_name?: string;
  school_type?: string;
  grades_offered?: string[] | string;
  student_capacity?: number;
  current_term?: string;
  statistics?: Statistics;
  departments?: DepartmentItem[];
  grade_levels?: number[];
}

export interface ProgramSubject {
  subject_id: number;
  subject_name: string;
  subject_code?: string | null;
  credit_hour?: number | null;
  department?: string | null;
}

export interface AcademicProgram {
  grade: string;
  description: string;
  subjects?: ProgramSubject[];
}

export interface ContactInfo {
  school_name?: string;
  tagline?: string;
  address?: string;
  phone?: string;
  email?: string;
  school_code?: string;
  woreda?: string;
  zone?: string;
  region?: string;
}

export interface AcademicPolicy {
  policy_id: number;
  policy_name: string;
  policy_type: string;
  content: string;
  effective_date: string;
}

export interface GradeCard {
  grade: string;
  track: { en: string; am: string };
  description: string;
  image: string;
  subjects: ProgramSubject[];
}

export const DEFAULT_SCHOOL_FALLBACKS = {
  schoolName: 'Yekatit 25/67 Secondary School',
  schoolNameAmharic: 'የካቲት 25/67 ሁለተኛ ደረጃ ትምህርት ቤት',
  tagline: 'Building Knowledge. Inspiring Character. Shaping the Future.',
  mission:
    'To provide quality secondary education through effective teaching, modern learning approaches, strong ethical values, and meaningful collaboration between students, teachers, parents, and the wider community.',
  vision:
    'To be a leading center of academic excellence and holistic youth development, empowering every student with the knowledge, character, and digital readiness to thrive in university and society.',
  address: 'Addis Ababa, Ethiopia',
  phone: '+251 11 000 0000',
  email: 'info@yekatit25-67.edu.et',
};

export function cleanText(value?: string | null, fallback = ''): string {
  if (!value) return fallback;
  const trimmed = value.trim();
  if (!trimmed || /^\[.*\]$/.test(trimmed)) return fallback;
  return trimmed;
}

export const defaultGrades: GradeCard[] = [
  {
    grade: 'Grade 9',
    track: { en: 'Foundation Years', am: 'መሰረታዊ ደረጃ' },
    description:
      'Strong foundation for secondary education, with emphasis on core sciences, mathematics, languages, and effective study skills.',
    image: '/school-group-1.png',
    subjects: [],
  },
  {
    grade: 'Grade 10',
    track: { en: 'Core Mastery', am: 'ጥልቅ እውቀት' },
    description:
      'Development of deeper subject mastery, analytical thinking, and readiness for upper-secondary academic tracks.',
    image: '/school-group-2.png',
    subjects: [],
  },
  {
    grade: 'Grade 11',
    track: { en: 'Specialized Streams', am: 'የተለየ ዘርፍ' },
    description:
      'Advanced Natural and Social Science preparation paired with laboratory research and career pathway guidance.',
    image: '/school-group-3.png',
    subjects: [],
  },
  {
    grade: 'Grade 12',
    track: { en: 'University Readiness', am: 'የዩኒቨርሲቲ ዝግጅት' },
    description:
      'Focused preparation for national university entrance examinations and confident transition into higher education.',
    image: '/school-group-1.png',
    subjects: [],
  },
];

export const defaultPolicies: AcademicPolicy[] = [
  {
    policy_id: 1,
    policy_name: 'Student Attendance & Punctuality',
    policy_type: 'ATTENDANCE',
    content:
      'Regular, punctual attendance is essential for academic achievement. Daily attendance is tracked digitally, and parents are notified promptly of unexcused absences.',
    effective_date: '2025-09-01',
  },
  {
    policy_id: 2,
    policy_name: 'Academic Integrity & Assessment',
    policy_type: 'ACADEMIC',
    content:
      'Students are expected to uphold honesty in all coursework, continuous assessments, and examinations. Academic progress is shared transparently through term report cards.',
    effective_date: '2025-09-01',
  },
  {
    policy_id: 3,
    policy_name: 'Code of Conduct & Respectful Campus',
    policy_type: 'DISCIPLINE',
    content:
      'We foster a safe, disciplined, and inclusive campus built on mutual respect among students, educators, staff, and families.',
    effective_date: '2025-09-01',
  },
];

export const copy = {
  en: {
    nav: [
      { href: '#about', label: 'About' },
      { href: '#academics', label: 'Academics' },
      { href: '#campus', label: 'Campus' },
      { href: '#policies', label: 'Policies' },
      { href: '#contact', label: 'Contact' },
    ],
    login: 'Portal Login',
    heroBadgeDefault: 'Excellence in Secondary Education · Grades 9–12',
    heroApply: 'Admissions & Contact',
    heroPortal: 'Access Portal',
    heroExplore: 'Explore Programs',
    heroCardTag: 'Smart School Campus',
    heroCardTitle: 'Connected Learning Ecosystem',
    heroCardSubtitle: 'Real-time attendance, digital gradebooks, and parent-teacher collaboration.',
    heroStudentCardLabel: 'Vibrant Student Community',
    heroFloatingStatTitle: 'Unified Digital Campus',
    heroFloatingStatSub: 'Grades 9–12 · STEM & Humanities',
    portalsLabel: 'Unified Portals for',
    portalRoles: ['Students', 'Parents', 'Teachers', 'Administration'],
    statsEyebrow: 'By the Numbers',
    statsTitle: 'Our School at a Glance',
    statsSubtitle: 'A thriving academic community dedicated to student growth and measurable progress.',
    statLabels: {
      students: 'Enrolled Students',
      teachers: 'Dedicated Teachers',
      classes: 'Active Sections',
      departments: 'Academic Departments',
    },
    fallbackHighlights: [
      { label: 'Grade Levels', value: '9 – 12' },
      { label: 'Learning Tracks', value: 'STEM & Humanities' },
      { label: 'Digital Portal', value: '24/7 Access' },
      { label: 'Community Focus', value: 'Student-Centered' },
    ],
    whyEyebrow: 'Why Yekatit 25/67',
    whyTitle: 'Designed for Academic & Personal Growth',
    whySubtitle: 'We combine rigorous instruction, modern facilities, and strong community partnership.',
    features: [
      {
        title: 'Expert Educators',
        description: 'Experienced, dedicated teachers who mentor every student toward their full potential.',
      },
      {
        title: 'Modern Laboratories',
        description: 'Equipped science and ICT laboratories supporting hands-on, inquiry-based learning.',
      },
      {
        title: 'Rich Library & Resources',
        description: 'A growing collection of textbooks, reference materials, and quiet study spaces.',
      },
      {
        title: 'Safe & Disciplined Campus',
        description: 'A secure, supportive environment where students learn and collaborate with confidence.',
      },
      {
        title: 'Parent Partnership',
        description: 'Direct communication between school and families on attendance, conduct, and progress.',
      },
      {
        title: 'Holistic Development',
        description: 'Clubs, sports, civic values, and leadership opportunities beyond the classroom.',
      },
    ],
    aboutEyebrow: 'Our Identity',
    aboutTitlePrefix: 'About',
    aboutSubtitle: 'Providing quality education in a safe, inclusive, and student-centered environment.',
    missionTitle: 'Our Mission',
    visionTitle: 'Our Vision',
    campusCaption: 'Nurturing curious minds and responsible citizens',
    details: {
      established: 'Established',
      schoolType: 'School Type',
      gradesOffered: 'Grades Offered',
      principal: 'Principal',
      currentTerm: 'Current Term',
      capacity: 'Student Capacity',
    },
    academicsEyebrow: 'Curriculum',
    academicsTitle: 'Academic Programs & Departments',
    academicsSubtitle:
      'Structured secondary education from Grade 9 through Grade 12 with specialized departmental support.',
    departmentsTitle: 'Academic Departments',
    subjectsLabel: 'Curriculum Subjects',
    noSubjectsFallback: 'Core national secondary curriculum subjects including Sciences, Mathematics, and Languages.',
    creditHours: 'hrs/wk',
    campusEyebrow: 'Campus Life',
    campusTitle: 'A Modern Environment Built for Success',
    campusSubtitle: 'Purposeful spaces and digital tools that support teaching, safety, and student wellbeing.',
    campusHighlights: [
      {
        title: 'Modern Classrooms & Labs',
        text: 'Well-equipped classrooms, science laboratories, library, and computer labs supporting comprehensive learning.',
      },
      {
        title: 'Smart School Management',
        text: 'Integrated portals for attendance tracking, assignments, continuous assessments, and fee transparency.',
      },
      {
        title: 'Green & Recreational Spaces',
        text: 'Welcoming outdoor courtyards and activity spaces where students collaborate, stay active, and grow.',
      },
    ],
    policiesEyebrow: 'Standards & Governance',
    policiesTitle: 'School Policies & Guidelines',
    policiesSubtitle: 'Clear expectations that keep our school community fair, safe, and academically focused.',
    effectiveFrom: 'Effective',
    ctaTitle: 'Ready to Join Our School Community?',
    ctaSubtitle:
      'Connect with our admissions office for enrollment requirements, campus visits, or access your existing school portal account.',
    ctaPrimary: 'Send an Inquiry',
    ctaSecondary: 'Staff & Student Login',
    contactEyebrow: 'Reach Out',
    contactTitle: 'Admissions & Contact',
    contactSubtitle: 'Have questions about admissions, academics, or campus visits? Reach out or prepare an inquiry below.',
    officeHoursLabel: 'Office Hours',
    officeHoursValue: 'Monday – Friday, 8:00 AM – 4:30 PM',
    inquiryTitle: 'Quick Admissions & General Inquiry',
    inquirySubtitle: 'Fill out the details below to compose a structured inquiry for our school office.',
    form: {
      name: 'Full Name',
      namePlaceholder: 'Parent or student full name',
      contact: 'Email or Phone Number',
      contactPlaceholder: 'name@example.com or +251...',
      topic: 'Inquiry Topic',
      topics: ['New Student Admissions', 'Campus Visit Request', 'Academic Programs', 'General Question'],
      grade: 'Grade Level',
      grades: ['Grade 9', 'Grade 10', 'Grade 11', 'Grade 12', 'Other / General'],
      message: 'Message',
      messagePlaceholder: 'Tell us how our admissions or administrative team can help...',
      submit: 'Prepare Inquiry',
      successTitle: 'Inquiry Ready to Send',
      successDesc:
        'Your inquiry summary has been prepared. Send it directly via your email app or copy the message to share with the school office.',
      sendEmail: 'Open in Email App',
      copyText: 'Copy Summary',
      copied: 'Copied!',
      reset: 'Write Another Inquiry',
      validationError: 'Please enter your name, contact details, and a short message.',
    },
    footerQuickLinks: 'Quick Links',
    footerContact: 'School Office',
    footerPortals: 'Digital Portal',
    footerPortalDesc: 'Students, parents, teachers, and administrators can sign in anytime.',
    terms: 'Terms of Use',
    privacy: 'Privacy Policy',
    close: 'Close',
  },
  am: {
    nav: [
      { href: '#about', label: 'ስለ እኛ' },
      { href: '#academics', label: 'ትምህርት' },
      { href: '#campus', label: 'ግቢ' },
      { href: '#policies', label: 'መመሪያዎች' },
      { href: '#contact', label: 'አግኙን' },
    ],
    login: 'ወደ ፖርታል ይግቡ',
    heroBadgeDefault: 'በሁለተኛ ደረጃ ትምህርት የላቀ ውጤት · ከ9ኛ–12ኛ ክፍል',
    heroApply: 'ምዝገባ እና መረጃ',
    heroPortal: 'ፖርታል ይክፈቱ',
    heroExplore: 'ፕሮግራሞችን ይመልከቱ',
    heroCardTag: 'ዘመናዊ የትምህርት ግቢ',
    heroCardTitle: 'የተቀናጀ የመማሪያ ስርዓት',
    heroCardSubtitle: 'የቀጥታ መገኘት ክትትል፣ ዲጂታል ውጤት እና የወላጅ-መምህር ግንኙነት።',
    heroStudentCardLabel: 'ንቁ የተማሪዎች ማህበረሰብ',
    heroFloatingStatTitle: 'የተቀናጀ ዲጂታል ግቢ',
    heroFloatingStatSub: 'ከ9ኛ–12ኛ ክፍል · ሳይንስ እና ማህበራዊ',
    portalsLabel: 'የተዋሃዱ ፖርታሎች ለ',
    portalRoles: ['ተማሪዎች', 'ወላጆች', 'መምህራን', 'አስተዳደር'],
    statsEyebrow: 'በቁጥር',
    statsTitle: 'ትምህርት ቤታችን በአጭሩ',
    statsSubtitle: 'ለተማሪዎች እድገትና ለተጨባጭ ውጤት የሚተጋ የትምህርት ማህበረሰብ።',
    statLabels: {
      students: 'ተማሪዎች',
      teachers: 'መምህራን',
      classes: 'ክፍሎች',
      departments: 'የትምህርት ክፍሎች',
    },
    fallbackHighlights: [
      { label: 'የክፍል ደረጃዎች', value: '9 – 12' },
      { label: 'የትምህርት ዘርፎች', value: 'ሳይንስ እና ማህበራዊ' },
      { label: 'ዲጂታል ፖርታል', value: '24/7 አገልግሎት' },
      { label: 'ትኩረታችን', value: 'ተማሪ-ተኮር' },
    ],
    whyEyebrow: 'ለምን የካቲት 25/67',
    whyTitle: 'ለአካዳሚክ እና ለስብዕና እድገት የተዘጋጀ',
    whySubtitle: 'ጥራት ያለው ትምህርት፣ ዘመናዊ ግብአቶች እና ጠንካራ የማህበረሰብ ትብብርን እናጣምራለን።',
    features: [
      {
        title: 'ብቁ መምህራን',
        description: 'እያንዳንዱ ተማሪ ወደ ሙሉ አቅሙ እንዲደርስ የሚያበረታቱ ልምድ ያላቸው መምህራን።',
      },
      {
        title: 'ዘመናዊ ላቦራቶሪዎች',
        description: 'በተግባር የተደገፈ ትምህርት የሚሰጥባቸው የሳይንስ እና የኮምፒውተር ላቦራቶሪዎች።',
      },
      {
        title: 'የበለጸገ ቤተ-መጻሕፍት',
        description: 'መጻሕፍት፣ ማጣቀሻዎች እና ምቹ የጥናት ቦታዎች የተሟሉበት ቤተ-መጻሕፍት።',
      },
      {
        title: 'ደህንነቱ የተጠበቀ ግቢ',
        description: 'ተማሪዎች በራስ መተማመን የሚማሩበት ስነ-ስርዓት ያለው እና አስተማማኝ አካባቢ።',
      },
      {
        title: 'የወላጅ አጋርነት',
        description: 'በመገኘት፣ በስነ-ምግባር እና በውጤት ዙሪያ ከወላጆች ጋር ቀጥተኛ ትብብር።',
      },
      {
        title: 'ሁለንተናዊ እድገት',
        description: 'ከክፍል ውጭ ክበባት፣ ስፖርት፣ ስነ-ጥበብ እና የመሪነት ልምምዶች።',
      },
    ],
    aboutEyebrow: 'ማንነታችን',
    aboutTitlePrefix: 'ስለ',
    aboutSubtitle: 'ደህንነቱ በተጠበቀ፣ አካታች እና ተማሪ-ተኮር አካባቢ ጥራት ያለው ትምህርት መስጠት።',
    missionTitle: 'ተልዕኳችን',
    visionTitle: 'ራዕያችን',
    campusCaption: 'ብሩህ አእምሮዎችን እና ኃላፊነት የሚሰማቸው ዜጎችን ማፍራት',
    details: {
      established: 'የተመሰረተበት',
      schoolType: 'የትምህርት ቤት ዓይነት',
      gradesOffered: 'የሚሰጡ ክፍሎች',
      principal: 'ርዕሰ መምህር',
      currentTerm: 'የአሁኑ ሴሚስተር',
      capacity: 'የተማሪ አቅም',
    },
    academicsEyebrow: 'ስርዓተ ትምህርት',
    academicsTitle: 'የትምህርት ፕሮግራሞች እና ክፍሎች',
    academicsSubtitle: 'ከ9ኛ እስከ 12ኛ ክፍል በተደራጁ የትምህርት ክፍሎች የሚሰጥ ሁለተኛ ደረጃ ትምህርት።',
    departmentsTitle: 'የትምህርት ክፍሎች',
    subjectsLabel: 'የሚሰጡ ትምህርቶች',
    noSubjectsFallback: 'ሳይንስ፣ ሂሳብ፣ ቋንቋዎች እና ማህበራዊ ሳይንስን ጨምሮ መደበኛ የሁለተኛ ደረጃ ትምህርቶች።',
    creditHours: 'ሰዓት/ሳምንት',
    campusEyebrow: 'የግቢ ሕይወት',
    campusTitle: 'ለስኬት የተገነባ ዘመናዊ አካባቢ',
    campusSubtitle: 'መማር ማስተማርን፣ ደህንነትን እና የተማሪዎችን ደህንነት የሚደግፉ ምቹ ቦታዎች።',
    campusHighlights: [
      {
        title: 'ዘመናዊ ክፍሎች እና ላቦራቶሪዎች',
        text: 'በቂ መሳሪያ የተሟላላቸው የመማሪያ ክፍሎች፣ የሳይንስ ላቦራቶሪዎች እና የኮምፒውተር ማዕከላት።',
      },
      {
        title: 'ብልህ የትምህርት ቤት አስተዳደር',
        text: 'መገኘት፣ የቤት ስራ፣ ውጤት እና ክፍያን በግልጽ የሚያሳይ የተቀናጀ ዲጂታል ፖርታል።',
      },
      {
        title: 'አረንጓዴ እና መዝናኛ ቦታዎች',
        text: 'ተማሪዎች የሚዝናኑባቸው፣ የሚወያዩባቸው እና አካላዊ እንቅስቃሴ የሚያደርጉባቸው ምቹ ቦታዎች።',
      },
    ],
    policiesEyebrow: 'መመሪያዎች እና ስነ-ስርዓት',
    policiesTitle: 'የትምህርት ቤት መመሪያዎች',
    policiesSubtitle: 'ፍትሃዊ፣ ደህንነቱ የተጠበቀ እና በትምህርት ላይ ያተኮረ ማህበረሰብን የሚገነቡ መመሪያዎች።',
    effectiveFrom: 'ተግባራዊ የሆነበት',
    ctaTitle: 'የትምህርት ቤታችን ማህበረሰብ አካል ለመሆን ዝግጁ ነዎት?',
    ctaSubtitle: 'ለምዝገባ መረጃ ወይም ግቢውን ለመጎብኘት ያግኙን፣ ወይም ወደ ፖርታልዎ ይግቡ።',
    ctaPrimary: 'መልእክት ይላኩ',
    ctaSecondary: 'የሰራተኞች እና ተማሪዎች መግቢያ',
    contactEyebrow: 'ያግኙን',
    contactTitle: 'ምዝገባ እና አድራሻ',
    contactSubtitle: 'ስለ ምዝገባ ወይም ስለ ትምህርት ቤቱ ጥያቄ አለዎት? ከዚህ በታች ባሉት አማራጮች ያግኙን።',
    officeHoursLabel: 'የስራ ሰዓት',
    officeHoursValue: 'ሰኞ – ዓርብ፣ 2:00 – 10:30 (የሀገር ሰዓት)',
    inquiryTitle: 'ፈጣን የምዝገባ እና የመረጃ መጠየቂያ',
    inquirySubtitle: 'ለትምህርት ቤቱ ጽ/ቤት መልእክት ለማዘጋጀት ከታች ያለውን ቅጽ ይሙሉ።',
    form: {
      name: 'ሙሉ ስም',
      namePlaceholder: 'የወላጅ ወይም የተማሪ ሙሉ ስም',
      contact: 'ኢሜይል ወይም ስልክ ቁጥር',
      contactPlaceholder: 'name@example.com ወይም +251...',
      topic: 'የጥያቄው ርዕስ',
      topics: ['የአዲስ ተማሪ ምዝገባ', 'የግቢ ጉብኝት ጥያቄ', 'የትምህርት ፕሮግራሞች', 'አጠቃላይ ጥያቄ'],
      grade: 'የክፍል ደረጃ',
      grades: ['9ኛ ክፍል', '10ኛ ክፍል', '11ኛ ክፍል', '12ኛ ክፍል', 'ሌላ / አጠቃላይ'],
      message: 'መልእክት',
      messagePlaceholder: 'እንዴት ልንረዳዎ እንችላለን?...',
      submit: 'መልእክት አዘጋጅ',
      successTitle: 'መልእክቱ ለመላክ ዝግጁ ነው',
      successDesc: 'የጥያቄዎ ማጠቃለያ ተዘጋጅቷል። በኢሜይል መተግበሪያዎ መላክ ወይም ጽሑፉን ቀድተው መጠቀም ይችላሉ።',
      sendEmail: 'በኢሜይል ክፈት',
      copyText: 'ጽሑፉን ቅዳ',
      copied: 'ተቀድቷል!',
      reset: 'ሌላ መልእክት ጻፍ',
      validationError: 'እባክዎ ስምዎን፣ የመገኛ አድራሻዎን እና አጭር መልእክት ያስገቡ።',
    },
    footerQuickLinks: 'ፈጣን ማስፈንጠሪያዎች',
    footerContact: 'የትምህርት ቤት ጽ/ቤት',
    footerPortals: 'ዲጂታል ፖርታል',
    footerPortalDesc: 'ተማሪዎች፣ ወላጆች፣ መምህራን እና አስተዳዳሪዎች በማንኛውም ጊዜ መግባት ይችላሉ።',
    terms: 'የአጠቃቀም ደንብ',
    privacy: 'የግላዊነት ፖሊሲ',
    close: 'ዝጋ',
  },
} as const;
