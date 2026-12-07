export const dimensions = {
  confidentiality: "Confidencialidad",
  integrity: "Integridad",
  availability: "Disponibilidad",
  authenticity: "Autenticidad",
  traceability: "Trazabilidad",
} as const;

// The order reflects the priorities adopted for the document custody process.
export const octaveAreas = [
  { field: "oct_privacy", label: "Privacidad de los titulares", weight: 5 },
  { field: "oct_service", label: "Continuidad del servicio", weight: 4 },
  { field: "oct_legal", label: "Obligaciones legales", weight: 3 },
  { field: "oct_cost", label: "Costo de recuperación", weight: 2 },
  { field: "oct_image", label: "Reputación institucional", weight: 1 },
] as const;

export type MethodInputs = {
  dependency: string;
  dimension: keyof typeof dimensions;
  asset_value: number;
  degradation: number;
  frequency: number;
  safeguard: string;
  efficacy: number;
  oct_concern: string;
  pcm_likelihood: number;
  pcm_impact: number;
  pcm_action: string;
} & Record<(typeof octaveAreas)[number]["field"], number>;

export const accessExample: MethodInputs = {
  dependency: "Servicio de identidad y membresías del expediente",
  dimension: "confidentiality",
  asset_value: 8,
  degradation: 75,
  frequency: 2,
  efficacy: 75,
  safeguard:
    "Revocar la membresía al reasignar personal y repetir la prueba de lectura del expediente.",
  oct_concern:
    "Una persona reasignada podría seguir descargando expedientes porque conserva la membresía anterior.",
  oct_privacy: 3,
  oct_service: 1,
  oct_legal: 3,
  oct_cost: 2,
  oct_image: 2,
  pcm_likelihood: 4,
  pcm_impact: 4,
  pcm_action:
    "Priorizar la baja de accesos. Verificar con una cuenta reasignada y conservar la evidencia en el checklist.",
};

export function isAccessExample(title: string) {
  return /^(?:ACC-021\s*·\s*)?Acceso residual tras reasignación$/iu.test(
    title.trim(),
  );
}

/** PCM, Guía de Gestión de Riesgos de Seguridad de la Información, tabla 8. */
export function pcmTolerance(score: number) {
  if (score >= 17)
    return {
      name: "Inaceptable",
      tone: "high",
      action: "Cesar la actividad expuesta y aprobar una acción inmediata.",
    };
  if (score >= 10)
    return {
      name: "Tolerable",
      tone: "medium",
      action: "Revisar el riesgo y programar mejoras oportunas.",
    };
  if (score >= 5)
    return {
      name: "Adecuado",
      tone: "low",
      action: "Considerar un análisis posterior y mantener el seguimiento.",
    };
  return {
    name: "Aceptable",
    tone: "low",
    action: "Mantener los controles vigentes.",
  };
}

export function evaluateMethods(input: MethodInputs) {
  const impact = (input.asset_value * input.degradation) / 100;
  const inherent = impact * input.frequency;
  const residual = inherent * (1 - input.efficacy / 100);
  const areas = octaveAreas.map((area) => ({
    ...area,
    rating: input[area.field],
    points: area.weight * input[area.field],
  }));
  const octaveScore = areas.reduce((sum, area) => sum + area.points, 0);
  const mainAreas = areas
    .filter((area) => area.points === Math.max(...areas.map((a) => a.points)))
    .map((area) => area.label);
  const exposure = input.pcm_likelihood * input.pcm_impact;
  return {
    impact,
    inherent,
    residual,
    areas,
    octaveScore,
    mainAreas,
    exposure,
    tolerance: pcmTolerance(exposure),
  };
}
