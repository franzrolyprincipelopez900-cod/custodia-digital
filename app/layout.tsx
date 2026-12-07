import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./styles.css";
import type { ReactNode } from "react";

const sans = Inter({ subsets: ["latin"], variable: "--font-sans" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono" });

export const metadata: Metadata = {
  title: { default: "Custodia Digital", template: "%s · Custodia Digital" },
  description:
    "Auditoría de controles, riesgos y evidencias de seguridad informática.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es-PE" className={`${sans.variable} ${mono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
