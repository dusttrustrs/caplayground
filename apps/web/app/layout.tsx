import type React from "react";
import type { Metadata } from "next";
import "./globals.css";
import { DesktopExperience } from "@/components/desktop-experience";

export const metadata: Metadata = {
  title: "TendiesViewer",
  description: "Minimal Core Animation .tendies wallpaper previewer",
  icons: {
    icon: "/icon.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body className="m-0 p-0 w-screen h-screen overflow-hidden bg-black text-white antialiased font-sans">
        <DesktopExperience />
        {children}
      </body>
    </html>
  );
}
