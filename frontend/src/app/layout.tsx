import type { Metadata } from "next";
import { Outfit, Noto_Sans_Ethiopic } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { LanguageProvider } from "@/contexts/LanguageContext";
import ApiAuthInterceptor from "@/components/ApiAuthInterceptor";
import SessionGuard from "@/components/SessionGuard";

const outfit = Outfit({
  subsets: ["latin"],
  variable: "--font-outfit",
});

const ethiopic = Noto_Sans_Ethiopic({
  subsets: ["ethiopic"],
  variable: "--font-ethiopic",
});

export const metadata: Metadata = {
  title: "Yekatit 25/67 Secondary School | School Management System",
  description:
    "Building Knowledge. Inspiring Character. Shaping the Future. Official school management portal for Yekatit 25/67 Secondary School — academics, attendance, grades, and parent-teacher communication.",
  keywords: [
    "Yekatit 25/67",
    "Secondary School",
    "School Management System",
    "Ethiopia",
    "Education Portal",
  ],
  icons: {
    icon: "/school-logo.jpg",
    apple: "/school-logo.jpg",
  },
  openGraph: {
    title: "Yekatit 25/67 Secondary School",
    description:
      "Building Knowledge. Inspiring Character. Shaping the Future.",
    siteName: "Yekatit 25/67 Secondary School",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="scroll-smooth antialiased" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                const savedTheme = localStorage.getItem('theme');
                if (savedTheme === 'dark' || (!savedTheme && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
                  document.documentElement.classList.add('dark');
                } else {
                  document.documentElement.classList.remove('dark');
                }
              })();
            `,
          }}
        />
      </head>
      <body className={`${outfit.variable} ${ethiopic.variable} font-sans bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-200 selection:bg-teal-200 selection:text-teal-900 overflow-x-hidden`}>
        <ThemeProvider>
          <LanguageProvider>
            <ApiAuthInterceptor />
            <SessionGuard />
            {children}
          </LanguageProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
