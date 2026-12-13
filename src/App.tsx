import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import Mapa from './components/MapContainer';
import Sidebar, { type Filtro } from './components/Sidebar';
import { activosDe, cargarDelitos, claves, indice, masCercano, metros, recomendar, RADIO_COBERTURA } from './services/spatialEngine';
import type { LL, Modo, Propuesta } from './types';
const ARCHIVOS = ['Limite_Departamental', 'Limite_Distrital', 'Camaras_de_seguridad', 'Puestos_de_vigilancia', 'Comisarias_Basicas', 'delitos_priorizados'];
const leer = (): Propuesta[] => { try { return JSON.parse(localStorage.getItem('propuestas') || '[]'); } catch { return []; } };
export default function App() {
  const [raw, setRaw] = useState<any[]>(), [error, setError] = useState('');
  const [ver, setVer] = useState<Record<string, boolean>>({ delitos: true, camaras: true, puestos: true, recomendaciones: true, propuestas: true, distritos: true, departamental: true });
  const [modo, setModo] = useState<Modo>('Híbrido');
  const [f, setF] = useState({ distrito: '', tipo: '', modalidad: '', turno: '' });
  const [props, setProps] = useState<Propuesta[]>(leer);
  const [agregando, setAgregando] = useState(false), [panel, setPanel] = useState(window.innerWidth > 700);
  const mapa = useRef<L.Map>(null);
  useEffect(() => { Promise.all(ARCHIVOS.map(a => fetch(encodeURI(`/capas callao/${a}_CALLAO.geojson`)).then(r => { if (!r.ok) throw new Error(a); return r.json(); }))).then(setRaw).catch(e => setError(`No se pudo cargar ${e.message}`)); }, []);
  const base = useMemo(() => {
    if (!raw) return null;
    const [departamento, distritos, camaras, puestos, comisarias, delitos] = raw;
    return { capas: { departamento, distritos, comisarias }, activos: activosDe(camaras, puestos), claves: claves(delitos), delitos: cargarDelitos(delitos, distritos, comisarias), brutos: delitos.features.length as number };
  }, [raw]);
  const delitos = useMemo(() => base ? base.delitos.filter(d => (!f.distrito || d.distrito === f.distrito) && (['tipo', 'modalidad', 'turno'] as const).every(k => !f[k] || d.props[base.claves[k]] === f[k])) : [], [base, f]);
  const puntos = useMemo(() => props.map(p => [p.latitud, p.longitud] as LL), [props]);
  const recs = useMemo(() => base ? recomendar(delitos, base.activos, puntos, base.capas.distritos) : [], [base, delitos, puntos]);
  const ciegos = useMemo(() => { if (!base) return []; const cubre = indice(base.activos); return delitos.filter(d => !cubre(d.pos, RADIO_COBERTURA).length); }, [base, delitos]);
  const conDatos = useMemo(() => props.map(p => ({ ...p, delitos_cubiertos: delitos.filter(d => metros(d.pos, [p.latitud, p.longitud]) <= RADIO_COBERTURA).length })), [props, delitos]);
  useEffect(() => { try { localStorage.setItem('propuestas', JSON.stringify(props)); } catch { /* sin almacenamiento */ } }, [props]);
  if (error || !base) return <p className="aviso">{error || 'Procesando capas…'}</p>;

  const ganados = ciegos.filter(d => puntos.some(p => metros(p, d.pos) <= RADIO_COBERTURA)).length, total = delitos.length;
  const pct = (n: number) => `${total ? (100 * n / total).toFixed(1) : 0}%`;
  const agregar = (pos: LL, ref?: string) => {
    const id = `PROP-${String(props.reduce((m, p) => Math.max(m, Number(p.id.split('-')[1]) || 0), 0) + 1).padStart(3, '0')}`;
    const { d, a } = masCercano(pos, base.activos);
    setProps([...props, { id, nombre: id, tipo: 'Domo 360°', latitud: pos[0], longitud: pos[1], fecha_creacion: new Date().toISOString(), ubicacion_referencia: ref ?? `A ${Math.round(d)} m de ${a?.ubicacion}` }]);
    setAgregando(false); setVer(v => ({ ...v, propuestas: true })); mapa.current?.closePopup();
  };
  const filtros: Filtro[] = ([['distrito', 'Distrito'], ['tipo', 'Tipo de delito'], ['modalidad', 'Modalidad'], ['turno', 'Turno']] as const).map(([k, etiqueta]) => ({
    etiqueta, valor: f[k], opciones: [...new Set(base.delitos.map(d => k === 'distrito' ? d.distrito : String(d.props[base.claves[k]])))].sort(),
    cambiar: (v: string) => { setF({ ...f, [k]: v }); if (k === 'distrito' && v) { const z = base.capas.distritos.features.find((x: any) => x.properties.nombdist === v); mapa.current?.flyToBounds(L.geoJSON(z).getBounds()); } } }));
  const n = (c: string) => base.activos.filter(a => a.clase === c).length;
  return <div className={agregando ? 'app agregando' : 'app'}>
    <header><button onClick={() => setPanel(!panel)}>☰</button><h1>Seguridad ciudadana del Callao</h1><button className="primario" onClick={() => setAgregando(!agregando)}>{agregando ? 'Cancelar' : '+ Agregar cámara'}</button></header>
    <main>
      <Sidebar abierto={panel} modo={modo} setModo={setModo} filtros={filtros} ver={ver} alternar={k => setVer({ ...ver, [k]: !ver[k] })} recs={recs} propuestas={conDatos}
        ir={r => { mapa.current?.flyTo(r.pos, 17); setVer({ ...ver, recomendaciones: true }); }} limpiar={() => confirm('¿Eliminar todas las propuestas?') && setProps([])}
        kpis={[['delitos en vista', total], ['cubiertos a 100 m', pct(total - ciegos.length)], ['en punto ciego', pct(ciegos.length - ganados)], ['puntos ciegos que reducen las propuestas', ganados], ['cámaras existentes', n('Cámara')], ['cámaras propuestas', props.length]]}
        capas={[['delitos', 'Delitos priorizados', total], ['camaras', 'Cámaras', n('Cámara')], ['puestos', 'Puestos', n('Puesto')], ['comisarias', 'Comisarías (zonas)', base.capas.comisarias.features.length], ['recomendaciones', 'Recomendaciones', recs.length], ['propuestas', 'Propuestas', props.length], ['radios', 'Radios de 100 m', ''], ['distritos', 'Distritos', base.capas.distritos.features.length], ['departamental', 'Departamento', 1]]} />
      <div className="mapa">
        {agregando && <div className="banner">Haz clic en el mapa para ubicar una cámara propuesta</div>}
        <Mapa mapa={mapa} capas={base.capas} ver={ver} modo={modo} delitos={delitos} claves={base.claves} activos={base.activos} recs={recs} propuestas={conDatos} agregando={agregando} agregar={agregar}
          mover={(id, p) => setProps(l => l.map(x => x.id === id ? { ...x, latitud: p[0], longitud: p[1], ubicacion_referencia: `A ${Math.round(masCercano(p, base.activos).d)} m de ${masCercano(p, base.activos).a?.ubicacion}` } : x))}
          borrar={id => setProps(l => l.filter(x => x.id !== id))} />
        <div className="leyenda">Burbuja: prioridad 0 a 100<br />Morado: violencia · Naranja: patrimonio · Gris: otros<br />{base.brutos - base.delitos.length} registros fuera de los distritos</div>
      </div>
    </main>
  </div>;
}
