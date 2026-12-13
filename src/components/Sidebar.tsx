import { Download, Trash2 } from 'lucide-react';
import { aCSV, aGeoJSON } from '../exportar';
import type { Modo, Propuesta, Rec } from '../types';
export interface Filtro { etiqueta: string; valor: string; opciones: string[]; cambiar: (v: string) => void }
interface P {
  abierto: boolean; kpis: [string, string | number][]; filtros: Filtro[]; capas: [string, string, number | string][]; ver: Record<string, boolean>; alternar: (k: string) => void;
  modo: Modo; setModo: (m: Modo) => void; recs: Rec[]; ir: (r: Rec) => void; propuestas: Propuesta[]; limpiar: () => void;
}
export default function Sidebar(p: P) {
  return <aside className={p.abierto ? '' : 'cerrado'}>
    <section className="kpis">{p.kpis.map(([k, v]) => <div key={k}><b>{v}</b>{k}</div>)}</section>
    <h2>Visualización de delitos</h2>
    <nav>{(['Híbrido', 'Hexágonos', 'Clústeres'] as Modo[]).map(m => <button key={m} className={p.modo === m ? 'activo' : ''} onClick={() => p.setModo(m)}>{m}</button>)}</nav>
    <h2>Filtros</h2>
    {p.filtros.map(f => <label key={f.etiqueta}>{f.etiqueta}<select value={f.valor} onChange={e => f.cambiar(e.target.value)}><option value="">Todos</option>{f.opciones.map(o => <option key={o}>{o}</option>)}</select></label>)}
    <h2>Capas</h2>
    {p.capas.map(([k, n, c]) => <label key={k} className="capa">{n}<b>{c}</b><input type="checkbox" checked={!!p.ver[k]} onChange={() => p.alternar(k)} /></label>)}
    <h2>Top 10 prioridades</h2>
    {p.recs.slice(0, 10).map(r => <button key={`${r.pos}`} className="fila" onClick={() => p.ir(r)}><b>{r.indice.toFixed(0)}</b>{r.referencia}</button>)}
    <h2>Propuestas</h2>
    <button disabled={!p.propuestas.length} onClick={() => aCSV(p.propuestas)}><Download size={14} /> Exportar CSV</button>
    <button disabled={!p.propuestas.length} onClick={() => aGeoJSON(p.propuestas)}><Download size={14} /> Exportar GeoJSON</button>
    <button className="peligro" disabled={!p.propuestas.length} onClick={p.limpiar}><Trash2 size={14} /> Eliminar todas</button>
  </aside>;
}
