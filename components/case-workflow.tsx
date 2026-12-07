import Link from "next/link";
import type { Check, Evaluation } from "@/lib/view-data";
import { evaluationControlHref } from "@/lib/technical-checklist";
import { Badge } from "./ui";

export function riskCaseHref(record: Evaluation) {
  const query = new URLSearchParams({ evaluacion: record.id });
  if (record.process_id) query.set("proceso", record.process_id);
  return "/panel/riesgos?" + query + "#metodos";
}

export function CaseWorkflow({
  record,
  checks,
}: {
  record: Evaluation;
  checks?: Check[];
}) {
  const lab = (control: string) =>
    `/panel/laboratorio?evaluacion=${record.id}&control=${control}`;
  const steps = [
    {
      code: "C09",
      title: "Analizar el riesgo",
      description:
        "Valora el mismo activo con MAGERIT, OCTAVE y la guía del Estado.",
      href: riskCaseHref(record),
    },
    {
      code: "C14",
      title: "Cifrar y recuperar un PDF",
      description:
        "Aplica César, cifra con AES y abre el sobre con la llave privada RSA.",
      href: lab("C14"),
    },
    {
      code: "C13",
      title: "Firmar y validar",
      description:
        "Firma un PDF y comprueba qué ocurre al revocar el certificado X.509.",
      href: lab("C13"),
    },
    {
      code: "C05",
      title: "Verificar la integridad",
      description:
        "Compara la huella SHA-256 de una copia con la del adjunto guardado.",
      href: evaluationControlHref(record.id, "C05"),
    },
    {
      code: "C12",
      title: "Comprobar el canal",
      description:
        "Consulta el protocolo TLS y el certificado que presenta el sitio publicado.",
      href: lab("C12"),
    },
  ];
  const visible = checks
    ? steps.filter((step) =>
        checks.some((check) => check.control.code === step.code),
      )
    : steps;
  if (!visible.length) return null;
  return (
    <section className="case-workflow" aria-label="Recorrido del expediente">
      <h2>Recorrido del expediente</h2>
      <div className="case-steps">
        {visible.map((step) => {
          const check = checks?.find((item) => item.control.code === step.code);
          return (
            <Link key={step.code} className="case-step" href={step.href}>
              <span className="step-meta">
                <code>{step.code}</code>
                {check && <Badge value={check.verdict} />}
              </span>
              <strong>
                {step.title}
                <span aria-hidden="true"> ↗</span>
              </strong>
              <span>{step.description}</span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
