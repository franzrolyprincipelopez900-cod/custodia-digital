import type { Metadata } from "next";
import "./styles.css";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: { default: "Custodia Digital", template: "%s · Custodia Digital" },
  description:
    "Auditoría de controles, riesgos y evidencias de seguridad informática.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es-PE">
      <body>{children}</body>
    </html>
  );
}
