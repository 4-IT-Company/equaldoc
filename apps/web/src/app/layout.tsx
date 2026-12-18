import type { Metadata } from "next";
import { Plus_Jakarta_Sans, IBM_Plex_Mono } from "next/font/google";
import { MotionPreferences } from "@/components/ui/motion-preferences";
import { SidebarProvider } from "@/components/ui/sidebar";
import { WorkspaceGuideProvider } from "@/components/ui/workspace-guide";
import "temml/dist/Temml-Local.css";
import "./globals.css";

const fontJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-jakarta",
  display: "swap",
});

const fontPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-plex-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Equadoc — Accessible STEM Courseware Remediation",
  description:
    "Collaborative STEM courseware remediation into WCAG 2.2 AA-compliant HTML5 and navigable MathML for visually impaired university students.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${fontJakarta.variable} ${fontPlexMono.variable}`}
    >
      <body className="min-h-screen bg-canvas text-ink font-sans antialiased">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded focus:bg-accent focus:px-4 focus:py-2 focus:text-white"
        >
          Skip to main content
        </a>
        <MotionPreferences>
          <SidebarProvider>
            <WorkspaceGuideProvider>{children}</WorkspaceGuideProvider>
          </SidebarProvider>
        </MotionPreferences>
      </body>
    </html>
  );
}
