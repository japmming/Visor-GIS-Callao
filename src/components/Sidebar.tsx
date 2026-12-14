import { Download, Trash2 } from 'lucide-react';
import { aCSV, aGeoJSON } from '../exportar';
import { etiquetaCapa } from '../constants/labels';
import type { CapaKey, ModoVisualizacion, Propuesta, Rec, VisibilidadCapas } from '../types';

export interface FiltroUI {
  etiqueta: string;
  valor: string;
  opciones: string[];
  cambiar: (v: string) => void;
}

interface SidebarProps {
  abierto: boolean;
  kpis: [string, string | number][];
  filtros: FiltroUI[];
  ver: VisibilidadCapas;
  alternar: (k: CapaKey) => void;
  modo: ModoVisualizacion;
  modos: ModoVisualizacion[];
  setModo: (m: ModoVisualizacion) => void;
  recs: Rec[];
  ir: (r: Rec) => void;
  propuestas: Propuesta[];
  limpiar: () => void;
  conteosCapas: Record<CapaKey, number | string>;
}

const CAPAS_ORDEN: CapaKey[] = [
  'delitos',
  'camaras',
  'puestos',
  'comisarias',
  'recomendaciones',
  'propuestas',
  'radios',
  'distritos',
  'departamental',
];

export default function Sidebar({
  abierto,
  kpis,
  filtros,
  ver,
  alternar,
  modo,
  modos,
  setModo,
  recs,
  ir,
  propuestas,
  limpiar,
  conteosCapas,
}: SidebarProps) {
  const top = recs.slice(0, 10);

  return (
    <aside id="panel-lateral" className={abierto ? 'sidebar' : 'sidebar cerrado'} aria-label="Panel de control">
      <section className="panel-seccion">
        <div className="seccion-header">
          <h2>Indicadores</h2>
          <p className="seccion-ayuda">Resumen según los filtros activos.</p>
        </div>
        <div className="kpis">
          {kpis.map(([label, value]) => (
            <div key={label} className="kpi">
              <span className="kpi-valor">{typeof value === 'number' ? value.toLocaleString('es-PE') : value}</span>
              <span className="kpi-label">{label}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="panel-seccion">
        <div className="seccion-header">
          <h2>Visualización de delitos</h2>
          <p className="seccion-ayuda">Cambia cómo se representan los incidentes.</p>
        </div>
        <div className="segmentado" role="radiogroup" aria-label="Modo de visualización">
          {modos.map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={modo === m}
              className={modo === m ? 'btn seg activo' : 'btn seg'}
              onClick={() => setModo(m)}
            >
              {m}
            </button>
          ))}
        </div>
      </section>

      <section className="panel-seccion">
        <div className="seccion-header">
          <h2>Filtros</h2>
          <p className="seccion-ayuda">Acota el análisis por territorio y tipo de incidente.</p>
        </div>
        <div className="filtros">
          {filtros.map((f) => (
            <label key={f.etiqueta} className="campo">
              <span className="campo-label">{f.etiqueta}</span>
              <select className="input" value={f.valor} onChange={(e) => f.cambiar(e.target.value)}>
                <option value="">Todos</option>
                {f.opciones.map((opcion) => (
                  <option key={opcion} value={opcion}>
                    {opcion}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      </section>

      <section className="panel-seccion">
        <div className="seccion-header">
          <h2>Capas</h2>
          <p className="seccion-ayuda">Muestra u oculta información en el mapa.</p>
        </div>
        <div className="capas-lista">
          {CAPAS_ORDEN.map((key) => (
            <label key={key} className="capa-item">
              <span className="capa-check">
                <input type="checkbox" checked={!!ver[key]} onChange={() => alternar(key)} />
                <span className="capa-nombre">{etiquetaCapa(key)}</span>
              </span>
              <span className="capa-conteo">{conteosCapas[key] === '' ? '—' : conteosCapas[key]}</span>
            </label>
          ))}
        </div>
      </section>

      <section className="panel-seccion">
        <div className="seccion-header">
          <h2>Prioridades sugeridas</h2>
          <p className="seccion-ayuda">Top 10 ubicaciones con mayor potencial de cobertura.</p>
        </div>
        {top.length === 0 ? (
          <p className="vacio">No hay recomendaciones con los filtros actuales.</p>
        ) : (
          <ol className="ranking">
            {top.map((r, i) => (
              <li key={`${r.pos[0]}-${r.pos[1]}-${i}`}>
                <button type="button" className="ranking-item" onClick={() => ir(r)} title="Ver en el mapa">
                  <span className="ranking-score">{r.indice.toFixed(0)}</span>
                  <span className="ranking-texto">
                    <span className="ranking-ref">{r.referencia}</span>
                    <span className="ranking-meta">{r.n} delitos en 250 m · {r.libres} sin cobertura</span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="panel-seccion">
        <div className="seccion-header">
          <h2>Propuestas</h2>
          <p className="seccion-ayuda">Cámaras planteadas por el usuario. Se guardan en este navegador.</p>
        </div>
        <div className="acciones-propuestas">
          <button type="button" className="btn" disabled={!propuestas.length} onClick={() => aCSV(propuestas)}>
            <Download size={14} aria-hidden="true" /> Exportar CSV
          </button>
          <button type="button" className="btn" disabled={!propuestas.length} onClick={() => aGeoJSON(propuestas)}>
            <Download size={14} aria-hidden="true" /> Exportar GeoJSON
          </button>
          <button type="button" className="btn peligro" disabled={!propuestas.length} onClick={limpiar}>
            <Trash2 size={14} aria-hidden="true" /> Eliminar todas
          </button>
        </div>
        {!propuestas.length && <p className="vacio">Aún no hay propuestas. Usa “Agregar cámara” en el mapa.</p>}
      </section>
    </aside>
  );
}
