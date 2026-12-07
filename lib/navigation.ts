const groups = [
  {
    label: "Expedientes",
    links: [
      { path: "inicio", name: "Inicio", icon: "dashboard" },
      {
        path: "evaluaciones",
        name: "Evaluaciones y checklist",
        icon: "checklist",
      },
      { path: "riesgos", name: "Análisis de riesgos", icon: "risk" },
      { path: "procesos", name: "Procesos y activos", icon: "layers" },
    ],
  },
  {
    label: "Seguridad documental",
    links: [
      { path: "laboratorio", name: "Pruebas del expediente", icon: "flask" },
      { path: "documentos", name: "Cifrado con frase", icon: "lock" },
    ],
  },
  {
    label: "Supervisión",
    links: [
      { path: "marco-normativo", name: "Marco normativo", icon: "landmark" },
      { path: "incidentes", name: "Incidentes", icon: "activity" },
      { path: "privacidad", name: "Privacidad", icon: "user" },
      { path: "administracion", name: "Administración", icon: "users" },
      { path: "controles", name: "Políticas y controles", icon: "book" },
      { path: "bitacora", name: "Bitácora", icon: "clock" },
    ],
  },
] as const;

const adminPaths = new Set([
  "inicio",
  "administracion",
  "controles",
  "bitacora",
  "marco-normativo",
  "documentos",
  "laboratorio",
]);

export function navigationFor(role: string) {
  if (role === "reader")
    return [
      {
        label: "",
        links: [
          { path: "inicio", name: "Informes compartidos", icon: "checklist" },
        ],
      },
    ];
  return groups
    .map((group) => ({
      label: group.label,
      links: group.links.filter(({ path }) =>
        role === "admin" ? adminPaths.has(path) : path !== "administracion",
      ),
    }))
    .filter((group) => group.links.length > 0);
}
