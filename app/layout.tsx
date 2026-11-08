import type { Metadata } from "next";
import { Fraunces, Inter, Inter_Tight, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/toast";
import { TooltipProvider } from "@/components/ui/tooltip";
import { appUrl, getBusinessSettings } from "@/lib/business";
import { cn } from "@/lib/utils";

const inter = Inter({ subsets: ["latin"], variable: "--font-sans" });

const interTight = Inter_Tight({
  subsets: ["latin"],
  variable: "--font-display",
});

const fraunces = Fraunces({
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["SOFT", "WONK", "opsz"],
  variable: "--font-nouveau",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
});

export async function generateMetadata(): Promise<Metadata> {
  const business = await getBusinessSettings().catch(() => ({
    name: "Northstar Client Services",
  }));
  const description = `Book online, request a quote, or manage your projects with ${business.name}.`;
  return {
    metadataBase: new URL(appUrl()),
    title: {
      default: business.name,
      template: `%s — ${business.name}`,
    },
    description,
    openGraph: {
      title: business.name,
      description,
      url: appUrl(),
      siteName: business.name,
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: business.name,
      description,
    },
  };
}

const htmlClassName = cn(
  "h-full",
  "antialiased",
  inter.variable,
  interTight.variable,
  fraunces.variable,
  jetbrainsMono.variable,
  "font-sans",
);

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning className={htmlClassName}>
      <body className="flex min-h-full flex-col">
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <TooltipProvider delay={200}>
            <Toaster>{children}</Toaster>
          </TooltipProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
