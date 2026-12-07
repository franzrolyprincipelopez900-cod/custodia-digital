import type { Check, Report } from "./view-data";

type Article = {
  citation: string;
  requirement: string;
  application: string;
  controls: string[];
  source?: string;
};

type Regulation = {
  id: string;
  name: string;
  reference: string;
  description: string;
  url: string;
  implementingRule?: string;
  articles: Article[];
};

const frameworks: Regulation[] = [
  {
    id: "gobierno",
    name: "Gobierno Digital",
    reference: "D. Leg. 1412 · D.S. 029-2021-PCM",
    description:
      "El caso aplica al expediente controles del marco de seguridad digital de las entidades públicas.",
    url: "https://www.gob.pe/institucion/pcm/normas-legales/289706-1412",
    implementingRule: "https://busquedas.elperuano.pe/dispositivo/NL/1929103-3",
    articles: [
      {
        citation: "Art. 31",
        requirement:
          "El marco estatal protege confidencialidad, integridad y disponibilidad mediante políticas, procesos y roles.",
        application:
          "El área identifica el activo y sus riesgos. Jefatura de Seguridad revisa la política del proceso y el acta de restauración que sustenta su continuidad.",
        controls: ["C01", "C09", "C11"],
      },
      {
        citation: "Art. 32, lit. d",
        requirement:
          "Cada entidad pública establece, mantiene y documenta su sistema de gestión de seguridad de la información.",
        application:
          "El expediente conserva la política, la evidencia de cada control y las decisiones de una persona distinta de quien aporta la evidencia.",
        controls: ["C01", "C06"],
      },
    ],
  },
  {
    id: "confianza",
    name: "Confianza Digital",
    reference: "D.U. 007-2020 · D.S. 126-2025-PCM",
    description:
      "Obligaciones de los proveedores comprendidos en el artículo 9.1, aplicadas al servicio del caso.",
    url: "https://www.gob.pe/institucion/pcm/normas-legales/395322-007-2020",
    implementingRule: "https://busquedas.elperuano.pe/dispositivo/EX/2455024-1",
    articles: [
      {
        citation: "Art. 9.1, lit. a",
        requirement:
          "Notificar los incidentes de seguridad digital al Centro Nacional de Seguridad Digital.",
        application:
          "El equipo registra el incidente, la hora de conocimiento y la decisión de aviso. En el ejercicio, la comunicación a la autoridad se simula.",
        controls: ["C10"],
      },
      {
        citation: "Art. 9.1, lit. b",
        requirement:
          "Adoptar medidas para conservar la confidencialidad de las comunicaciones.",
        application:
          "El laboratorio comprueba TLS en el dominio público y demuestra que el destinatario puede abrir el documento protegido con AES y RSA.",
        controls: ["C12", "C14"],
      },
      {
        citation: "Art. 9.1, lit. c",
        requirement:
          "Gestionar los riesgos digitales y definir controles para proteger la información.",
        application:
          "El analista vincula activo, amenaza, tratamiento y riesgo residual. C09 recoge la ficha del proceso para revisión.",
        controls: ["C09"],
      },
      {
        citation: "Art. 9.1, lit. d",
        requirement: "Verificar la identidad según el riesgo del servicio.",
        application:
          "C02 verifica que Administración del sistema y Jefatura de Seguridad completen el segundo factor y que una sesión pendiente permanezca bloqueada.",
        controls: ["C02"],
      },
      {
        citation: "Art. 9.1, lit. f",
        requirement:
          "Mantener una infraestructura segura, escalable e interoperable.",
        application:
          "C16 examina la seguridad operativa mediante el inventario de proveedores, la configuración y las dependencias. La capacidad de escalar e interoperar requiere pruebas adicionales.",
        controls: ["C16"],
      },
    ],
  },
  {
    id: "datos",
    name: "Protección de Datos Personales",
    reference: "Ley 29733 · D.S. 016-2024-JUS",
    description:
      "El ejercicio usa datos de ejemplo y documenta la finalidad, los accesos y la atención al titular.",
    url: "https://www.gob.pe/institucion/congreso-de-la-republica/normas-legales/243470",
    implementingRule:
      "https://www.gob.pe/institucion/anpd/normas-legales/6554453-16-2024-jus",
    articles: [
      {
        citation: "Art. 6",
        requirement:
          "Recoger los datos para una finalidad determinada, explícita y lícita.",
        application:
          "El analista adjunta el inventario y el aviso del proceso. Jefatura de Seguridad coteja la finalidad declarada con el uso descrito.",
        controls: ["C07"],
      },
      {
        citation: "Art. 16",
        requirement:
          "Proteger los datos frente a pérdida, cambios y accesos o tratamientos no autorizados.",
        application:
          "La aplicación restringe adjuntos por rol y área. El equipo prueba la carga privada y documenta la respuesta ante incidentes.",
        controls: ["C03", "C04", "C10"],
      },
      {
        citation: "Art. 19",
        requirement:
          "Permitir al titular conocer qué datos suyos se tratan y las circunstancias del tratamiento.",
        application:
          "En Privacidad, el analista recibe una solicitud de acceso, documenta la verificación de identidad y registra la respuesta del ejercicio.",
        controls: ["C08"],
      },
    ],
  },
  {
    id: "delitos",
    name: "Delitos Informáticos",
    reference: "Ley 30096 y modificatorias",
    description:
      "El semáforo evalúa medidas preventivas y de detección. La calificación penal corresponde a las autoridades competentes.",
    url: "https://www.gob.pe/institucion/congreso-de-la-republica/normas-legales/239569-30096",
    articles: [
      {
        citation: "Art. 2",
        requirement:
          "Tipifica el acceso ilícito a un sistema y el exceso de una autorización de acceso.",
        application:
          "El control de permisos limita las operaciones por área y rol. El caso de suplantación por correo permite ensayar el reporte de un intento de robo de credenciales.",
        controls: ["C03", "C17"],
        source: "https://busquedas.elperuano.pe/dispositivo/EX/2572858-2",
      },
      {
        citation: "Art. 3",
        requirement:
          "Tipifica el atentado deliberado e ilegítimo contra la integridad de datos informáticos.",
        application:
          "El equipo compara el archivo con su huella SHA-256 y conserva la evidencia y el historial de correcciones para reconstruir qué ocurrió.",
        controls: ["C05", "C15"],
        source:
          "https://www.leyes.congreso.gob.pe/Documentos/Leyes/Textos/30171.pdf",
      },
    ],
  },
];

export const regulations = frameworks.map((norm) => ({
  ...norm,
  controls: [
    ...new Set(norm.articles.flatMap((article) => article.controls)),
  ].sort(),
}));

export function regulationStatus(verdicts: string[]) {
  if (verdicts.includes("fail")) return "fail";
  if (verdicts.includes("pending")) return "pending";
  if (verdicts.includes("pass")) return "pass";
  return "na";
}

export function regulationResults(report?: Report) {
  const byCode = new Map(report?.checks.map((check) => [check.code, check]));
  function results(codes: string[]) {
    const checks = codes.map((code) => ({ code, check: byCode.get(code) }));
    return {
      checks,
      status: regulationStatus(
        checks.map(({ check }) => check?.verdict ?? "pending"),
      ),
    };
  }
  return regulations.map((norm) => ({
    ...norm,
    ...results(norm.controls),
    articles: norm.articles.map((article) => ({
      ...article,
      source: article.source ?? norm.url,
      ...results(article.controls),
    })),
  }));
}

export function controlEvidence(check: Check) {
  const review = check.reviews.at(-1);
  const cited = check.evidence.find((file) => file.id === review?.evidence_id);
  return {
    review,
    file: cited ?? check.evidence.at(-1),
    cited: Boolean(cited),
  };
}
