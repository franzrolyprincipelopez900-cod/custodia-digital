const groups = [
  {label:"Auditoría", links:[
    {path:"inicio",name:"Inicio",icon:"dashboard"},
    {path:"evaluaciones",name:"Evaluaciones",icon:"checklist"},
    {path:"marco-normativo",name:"Marco normativo",icon:"landmark"},
    {path:"procesos",name:"Procesos y activos",icon:"layers"},
  ]},
  {label:"Gestión", links:[
    {path:"riesgos",name:"Riesgos",icon:"risk"},
    {path:"incidentes",name:"Incidentes",icon:"activity"},
    {path:"privacidad",name:"Privacidad",icon:"user"},
    {path:"administracion",name:"Administración",icon:"users"},
    {path:"controles",name:"Políticas y controles",icon:"book"},
    {path:"bitacora",name:"Bitácora",icon:"clock"},
  ]},
  {label:"Herramientas", links:[
    {path:"documentos",name:"Cifrado de documentos",icon:"lock"},
    {path:"laboratorio",name:"Laboratorio",icon:"flask"},
  ]},
] as const;

const adminPaths = new Set(["inicio","administracion","controles","bitacora","marco-normativo","documentos","laboratorio"]);

export function navigationFor(role:string) {
  if (role==="reader") return [{label:"",links:[{path:"inicio",name:"Informes compartidos",icon:"checklist"}]}];
  return groups.map((group)=>({
    label:group.label,
    links:group.links.filter(({path})=>role==="admin"?adminPaths.has(path):path!=="administracion"),
  }));
}
