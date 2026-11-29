import Form from "next/form";
import Link from "next/link";
import { Badge, Intro, Options, Panel } from "./ui";
import { regulations, regulationResults } from "@/lib/regulations";
import { periodOf, type Evaluation, type Report } from "@/lib/view-data";

export function RegulationResults({report, compact=false}: {report:Report;compact?:boolean}) {
  return <div className="regulation-grid">
    {regulationResults(report).map((norm)=>{
      const {checks} = norm;
      const evaluated = checks.filter(({check})=>check && check.verdict!=="pending").length;
      return <details className="panel regulation" key={norm.id}>
        <summary>
          <div className="regulation-heading"><strong>{norm.name}</strong><small>{norm.reference}</small></div>
          <Badge value={norm.status}/>
        </summary>
        <div className="regulation-detail">
          <p>{norm.description}</p>
          <p className="muted">{evaluated} de {checks.length} controles revisados</p>
          <ul>{checks.map(({code,check})=><li key={code}>
            {compact || !check ? <span>{code}{check ? " · "+check.title : ""}</span>
              : <Link href={"/panel/evaluaciones/"+report.id+"?control="+code+"#control-"+code}>{code} · {check.title}</Link>}
            <Badge value={check?.verdict ?? "pending"}/>
          </li>)}</ul>
          <a href={norm.url} rel="noreferrer" target="_blank">Fuente oficial <span aria-hidden="true">↗</span></a>
        </div>
      </details>;
    })}
  </div>;
}

export function Regulations({evaluations,report}: {evaluations:Evaluation[];report?:Report}) {
  return <div className="stack">
    <Intro title="Marco normativo" description="Resultados de los controles vinculados a las cuatro referencias del proyecto."/>
    {evaluations.length>0 && <Panel className="no-print">
      <Form action="/panel/marco-normativo" className="form-grid" key={report?.id}>
        <label>Evaluación<select name="evaluacion" defaultValue={report?.id}>
          <Options items={evaluations.map((item)=>({id:item.id,name:item.title+" · "+periodOf(item.period)}))}/>
        </select></label>
        <div className="form-action"><button type="submit" className="button primary">Ver resultados</button></div>
      </Form>
    </Panel>}
    <p className="muted norm-note">El semáforo resume los controles del proceso y período seleccionados. El resultado sirve para la auditoría académica.</p>
    {report ? <RegulationResults report={report}/> : <div className="regulation-grid">
      {regulations.map((norm)=><Panel title={norm.name} key={norm.id}>
        <p className="muted">{norm.reference}</p><p>{norm.description}</p>
        <p className="muted">Controles {norm.controls.join(", ")}</p>
        <a href={norm.url} rel="noreferrer" target="_blank">Fuente oficial <span aria-hidden="true">↗</span></a>
      </Panel>)}
    </div>}
  </div>;
}
