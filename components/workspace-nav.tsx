"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { navigationFor } from "@/lib/navigation";

const paths: Record<string, string> = {
  dashboard: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  checklist: "M8 5H5v16h14V5h-3 M9 3h6v4H9z M8 12l2 2 4-4 M8 17h8",
  landmark: "M3 9h18L12 3z M5 21h14 M7 12v6 M12 12v6 M17 12v6",
  layers: "M3 8l9-5 9 5-9 5z M3 12l9 5 9-5 M3 16l9 5 9-5",
  risk: "M12 3l10 18H2z M12 9v4 M12 17h.01",
  activity: "M3 12h4l3-7 4 14 3-7h4",
  user: "M5 21v-2a5 5 0 015-5h4a5 5 0 015 5v2 M12 11a4 4 0 100-8 4 4 0 000 8z",
  users:
    "M3 20v-2a4 4 0 014-4h3a4 4 0 014 4v2 M8.5 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7z M16 14h1a4 4 0 014 4v2 M16 4a3.5 3.5 0 010 7",
  book: "M3 4h5a4 4 0 014 4v13a5 5 0 00-4-2H3z M21 4h-5a4 4 0 00-4 4v13a5 5 0 014-2h5z",
  clock: "M12 22a10 10 0 100-20 10 10 0 000 20z M12 6v6l4 2",
  lock: "M5 10h14v11H5z M8 10V7a4 4 0 018 0v3 M12 14v3",
  flask: "M9 3h6 M10 3v7l-5 8a2 2 0 002 3h10a2 2 0 002-3l-5-8V3 M8 15h8",
};

export function WorkspaceNav({ role }: { role: string }) {
  const pathname = usePathname();
  const [expanded, setExpanded] = useState(false);
  return (
    <>
      <button
        className="button mobile-nav-toggle"
        type="button"
        aria-expanded={expanded}
        aria-controls="workspace-navigation"
        onClick={() => setExpanded(!expanded)}
      >
        Menú
      </button>
      <nav
        id="workspace-navigation"
        className="nav"
        aria-label="Navegación principal"
        data-expanded={expanded}
      >
        {navigationFor(role).map((group) => (
          <div className="nav-group" key={group.label}>
            {group.label && <span className="nav-label">{group.label}</span>}
            {group.links.map(({ path, name, icon }) => {
              const href = "/panel/" + path;
              const active =
                pathname === href ||
                pathname.startsWith(href + "/") ||
                (path === "inicio" && pathname.startsWith("/panel/informes/"));
              return (
                <Link
                  key={path}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  onClick={() => setExpanded(false)}
                >
                  <svg
                    aria-hidden="true"
                    width="17"
                    height="17"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d={paths[icon]} />
                  </svg>
                  <span>{name}</span>
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
    </>
  );
}
