import type { Metadata } from "next";
import { Outfit } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { LanguageProvider } from "@/contexts/LanguageContext";
import { ToastContainer } from "@/components/Toast";
import ApiAuthInterceptor from "@/components/ApiAuthInterceptor";
import SessionGuard from "@/components/SessionGuard";
import ResetPasswordOption from "@/components/ResetPasswordOption";

const outfit = Outfit({
  subsets: ["latin"],
  variable: "--font-outfit",
});

export const metadata: Metadata = {
  title: "Smart School Connect | Connected School Management Platform",
  description: "Smart School Connect unifies students, parents, teachers, and administrators in one intelligent school management ecosystem.",
  icons: {
    icon: "/school-logo.jpg",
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
      <body suppressHydrationWarning className={`${outfit.variable} font-sans bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-200 selection:bg-teal-200 selection:text-teal-900 overflow-x-hidden`}>
        <ThemeProvider>
          <LanguageProvider>
            <ApiAuthInterceptor />
            <SessionGuard />
            {children}
            <ResetPasswordOption />
            <ToastContainer />
          </LanguageProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}