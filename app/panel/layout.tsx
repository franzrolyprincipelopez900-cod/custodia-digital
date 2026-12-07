import type { ReactNode } from "react";
import { Brand } from "@/components/ui";
import { ActionForm } from "@/components/forms";
import { requireSession } from "@/lib/guard";
import { remoteMode } from "@/lib/server";
import { personName, titleOf } from "@/lib/view-data";
import { WorkspaceNav } from "@/components/workspace-nav";

export default async function WorkspaceLayout({
  children,
}: {
  children: ReactNode;
}) {
  const { profile } = await requireSession();
  const name = personName(profile.display_name);
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
  return (
    <div className="shell">
      <a href="#contenido" className="skip">
        Saltar al contenido
      </a>
      <aside className="sidebar">
        <Brand />
        <WorkspaceNav role={profile.role} />
        <div className="user-block">
          <div className="user-summary">
            <span className="avatar" aria-hidden="true">
              {initials}
            </span>
            <div>
              <strong>{name}</strong>
              <br />
              <small>{titleOf(profile.role)}</small>
            </div>
          </div>
          <ActionForm
            auth
            operation="logout"
            button="Salir"
            next="/"
            compact
            tone="secondary"
          />
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <span>Municipalidad · Mesa de partes digital</span>
          <span className="environment">
            <i aria-hidden="true" />
            {remoteMode() ? "Supabase" : "Base local"}
          </span>
        </header>
        <main className="content" id="contenido" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  );
}
