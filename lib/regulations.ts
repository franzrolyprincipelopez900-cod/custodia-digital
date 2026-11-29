import type { Report } from "./view-data";

export const regulations = [
  {
    id:"gobierno", name:"Gobierno Digital", reference:"D. Leg. 1412 · D.S. 029-2021-PCM",
    description:"Responsables, políticas, riesgos y continuidad del servicio digital.",
    url:"https://www.gob.pe/institucion/pcm/normas-legales/289706-1412",
    controls:["C01","C06","C09","C11"],
  },
  {
    id:"confianza", name:"Confianza Digital", reference:"D.U. 007-2020 · D.S. 126-2025-PCM",
    description:"Respuesta a incidentes, transporte seguro y operación de proveedores.",
    url:"https://www.gob.pe/institucion/pcm/normas-legales/7370829-126",
    controls:["C10","C12","C16"],
  },
  {
    id:"datos", name:"Protección de Datos Personales", reference:"Ley 29733 · D.S. 016-2024-JUS",
    description:"Accesos, custodia de archivos, finalidad del tratamiento y solicitudes ARCO.",
    url:"https://www.gob.pe/institucion/anpd/normas-legales/6554453-16-2024-jus",
    controls:["C03","C04","C07","C08","C10"],
  },
  {
    id:"delitos", name:"Delitos Informáticos", reference:"Ley 30096 y modificatorias",
    description:"Prevención de accesos ilícitos, integridad, trazabilidad y sensibilización.",
    url:"https://www.gob.pe/institucion/congreso-de-la-republica/normas-legales/239569-30096",
    controls:["C03","C05","C15","C17"],
  },
];

export function regulationStatus(verdicts: string[]) {
  if (verdicts.includes("fail")) return "fail";
  if (verdicts.includes("pending")) return "pending";
  if (verdicts.includes("pass")) return "pass";
  return "na";
}
export function regulationResults(report:Report) {
  return regulations.map((norm)=>{
    const checks = norm.controls.map((code)=>({
      code,
      check:report.checks.find((item)=>item.code===code),
    }));
    return {...norm,checks,status:regulationStatus(checks.map(({check})=>check?.verdict ?? "pending"))};
  });
}
