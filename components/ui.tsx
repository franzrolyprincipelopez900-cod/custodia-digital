import Link from "next/link";
import type { ReactNode } from "react";
import { titleOf, type Counts } from "@/lib/view-data";

export function Mark() {
  return (
    <span className="mark" aria-hidden="true">
      <svg
        viewBox="0 0 24 24"
        width="20"
        height="20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M12 3l7 3v5c0 4.8-3 8.9-7 10-4-1.1-7-5.2-7-10V6l7-3z" />
        <path d="M9 12.2l2 2 4-4.2" />
      </svg>
    </span>
  );
}
export function Intro({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <header className="intro">
      <div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action}
    </header>
  );
}
export function Panel({
  title,
  children,
  className = "",
}: {
  title?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={"panel " + className}>
      {title && <h2>{title}</h2>}
      {children}
    </section>
  );
}
export function Accordion({
  title,
  children,
  open = false,
}: {
  title: string;
  children: ReactNode;
  open?: boolean;
}) {
  return (
    <details className="panel accordion" open={open || undefined}>
      <summary>{title}</summary>
      <div className="accordion-content">{children}</div>
    </details>
  );
}
export function Badge({ value }: { value: string }) {
  return <span className={"badge " + value}>{titleOf(value)}</span>;
}
export function Empty({ children }: { children: ReactNode }) {
  return <p className="empty">{children}</p>;
}
export function UpdateFields({ id, version }: { id: string; version: number }) {
  return (
    <>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="version" value={version} />
    </>
  );
}
export function Options({
  items,
}: {
  items: readonly { id: string; name: string }[];
}) {
  return (
    <>
      {items.map((item) => (
        <option key={item.id} value={item.id}>
          {item.name}
        </option>
      ))}
    </>
  );
}
export function KeyValues({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="key-values">
      {items.map(([key, value]) => (
        <div key={key}>
          <dt>{key}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
export function CountsLine({ counts }: { counts: Counts }) {
  const applicable = counts.pass + counts.fail + counts.pending;
  const reviewed = counts.pass + counts.fail;
  return (
    <div className="counts">
      {(["pass", "fail", "pending", "na"] as const).map((status) => (
        <div key={status}>
          <strong>{counts[status]}</strong>
          <Badge value={status} />
        </div>
      ))}
      {applicable > 0 ? (
        <>
          <div>
            <strong>
              {Math.round((counts.pass / applicable) * 100) + "%"}
            </strong>
            <span>Cumplimiento</span>
          </div>
          <div>
            <strong>{Math.round((reviewed / applicable) * 100) + "%"}</strong>
            <span>Cobertura revisada</span>
          </div>
        </>
      ) : (
        <div>
          <span>Sin controles aplicables</span>
        </div>
      )}
    </div>
  );
}
export function Brand() {
  return (
    <Link href="/panel" className="brand">
      <Mark />
      <span>Custodia Digital</span>
    </Link>
  );
}
