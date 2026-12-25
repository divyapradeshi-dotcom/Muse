import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
import "./globals.css";

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "AdMuse — AI Product Ad Studio",
  description: "AI product ad studio for creating, refining, and resizing product ads.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${spaceGrotesk.variable} ${inter.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-cream text-ink font-sans selection:bg-mint selection:text-ink">
        <ClerkProvider
          signInUrl="/sign-in"
          signUpUrl="/sign-up"
          signInFallbackRedirectUrl="/"
          signUpFallbackRedirectUrl="/"
          appearance={{
            variables: {
              colorPrimary: "var(--color-ink)",
              colorPrimaryForeground: "var(--color-cream)",
              colorBackground: "var(--color-cream)",
              colorForeground: "var(--color-ink)",
              colorMuted: "var(--color-cream-subtle)",
              colorMutedForeground: "var(--color-ink-muted)",
              colorInput: "var(--color-cream)",
              colorInputForeground: "var(--color-ink)",
              colorDanger: "var(--color-danger)",
              colorBorder: "var(--color-ink-border)",
              borderRadius: "var(--radius-input)",
              fontFamily: "var(--font-sans)",
            },
          }}
        >
          {children}
        </ClerkProvider>
      </body>
    </html>
  );
}
