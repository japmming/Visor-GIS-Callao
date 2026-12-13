import { useState, type ReactNode } from 'react';
import { useMap } from 'react-leaflet';
import { Copy, Crosshair } from 'lucide-react';
import type { Claves, Delito, LL } from '../types';
export function Tarjeta({ badge, color, titulo, datos, pos, children }: { badge: string; color: string; titulo: string; datos: [string, ReactNode][]; pos: LL; children?: ReactNode }) {
  const map = useMap(), txt = `${pos[0].toFixed(6)}, ${pos[1].toFixed(6)}`;
  return <div className="tarjeta">
    <span className="badge" style={{ background: color }}>{badge}</span><h3>{titulo}</h3>
    <dl>{[...datos, ['Coordenadas', txt] as [string, ReactNode]].map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v || 'Sin dato'}</dd></div>)}</dl>
    {children}
    <div className="acciones"><button onClick={() => navigator.clipboard?.writeText(txt)}><Copy size={13} /> Copiar</button>
      <button onClick={() => map.flyTo(pos, 17)}><Crosshair size={13} /> Centrar mapa aquí</button></div>
  </div>;
}
export function DelitoPopup({ grupo, claves, cobertura }: { grupo: Delito[]; claves: Claves; cobertura: (p: LL) => ReactNode }) {
  const [i, setI] = useState(0), d = grupo[Math.min(i, grupo.length - 1)], v = (k: string) => String(d.props[k] ?? '');
  return <Tarjeta badge={v(claves.tipo)} color="#b91c1c" titulo={v(claves.modalidad) || 'Delito'} pos={d.pos} datos={[
    ['Fecha y hora', v(claves.fecha).replace('T', ' ').slice(0, 16)], ['Turno', v(claves.turno)], ['Distrito', d.distrito], ['Comisaría', d.comisaria], ['Cobertura', cobertura(d.pos)]]}>
    {grupo.length > 1 && <div className="acciones"><button onClick={() => setI((i - 1 + grupo.length) % grupo.length)}>Anterior</button><span>{i + 1} de {grupo.length} aquí</span><button onClick={() => setI((i + 1) % grupo.length)}>Siguiente</button></div>}
    <details><summary>Todos los campos</summary><dl>{Object.keys(d.props).map(k => <div key={k}><dt>{k}</dt><dd>{v(k)}</dd></div>)}</dl></details>
  </Tarjeta>;
}
