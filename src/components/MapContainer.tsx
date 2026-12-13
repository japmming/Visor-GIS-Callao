import { useEffect, useMemo, useState, type ReactNode, type Ref } from 'react';
import { MapContainer, TileLayer, GeoJSON, CircleMarker, Circle, Marker, Popup, Polygon, Tooltip, Pane, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet.heat';
import { renderToStaticMarkup } from 'react-dom/server';
import { Cctv, Shield, Eye } from 'lucide-react';
import { DelitoPopup, Tarjeta } from './Popups';
import { hexagonos, masCercano, metros, RADIO_COBERTURA } from '../services/spatialEngine';
import type { Activo, Claves, Delito, LL, Modo, Propuesta, Rec } from '../types';

const pin = (color: string, icono: ReactNode, etiqueta = '') => L.divIcon({ className: '', iconSize: [24, 24], iconAnchor: [12, 12],
  html: `<div class="pin" style="background:${color}">${renderToStaticMarkup(<>{icono}</>)}</div>${etiqueta && `<b class="etq">${etiqueta}</b>`}` });
const ICONO = { camara: pin('#1d4ed8', <Cctv size={14} />), puesto: pin('#0f766e', <Eye size={14} />), comisaria: pin('#0b1f4d', <Shield size={14} />), propuesta: pin('#059669', <Cctv size={14} />, 'PROPUESTA') };

function Calor({ datos }: { datos: Delito[] }) {
  const map = useMap();
  useEffect(() => { const c = (L as any).heatLayer(datos.map(d => [...d.pos, 0.5]), { radius: 20, blur: 16, gradient: { 0.3: '#fde047', 0.6: '#f97316', 1: '#b91c1c' } }).addTo(map); return () => { c.remove(); }; }, [map, datos]);
  return null;
}
function Eventos({ onZoom, onClic }: { onZoom: (z: number) => void; onClic?: (p: LL) => void }) {
  const map = useMapEvents({ zoomend: () => onZoom(map.getZoom()), click: e => onClic?.([e.latlng.lat, e.latlng.lng]) });
  return null;
}
function Grupos({ delitos, zoom, claves, cobertura }: { delitos: Delito[]; zoom: number; claves: Claves; cobertura: (p: LL) => ReactNode }) {
  const map = useMap();
  const grupos = useMemo(() => {
    const paso = zoom >= 15 ? 0 : 60 * 360 / (256 * 2 ** zoom), m = new Map<string, Delito[]>();
    for (const d of delitos) { const k = paso ? `${Math.floor(d.pos[0] / paso)},${Math.floor(d.pos[1] / paso)}` : `${d.pos}`; (m.get(k) ?? m.set(k, []).get(k)!).push(d); }
    return [...m.values()];
  }, [delitos, zoom]);
  return <>{grupos.map(g => {
    const unico = g.every(d => d.pos[0] === g[0].pos[0] && d.pos[1] === g[0].pos[1]), t = String(g[0].props[claves.tipo]);
    const color = /VIOLENCIA/i.test(t) ? '#7c3aed' : /PATRIMONIO/i.test(t) ? '#c2410c' : '#334155';
    const s = g.length > 1 ? Math.min(44, 20 + Math.sqrt(g.length) * 2) : 14;
    return <Marker key={`${g[0].pos}-${g.length}`} position={g[0].pos} icon={L.divIcon({ className: '', iconSize: [s, s], html: `<div class="grupo" style="background:${color};height:${s}px">${g.length > 1 ? g.length : ''}</div>` })}
      eventHandlers={unico ? {} : { click: () => map.flyTo(g[0].pos, Math.min(17, zoom + 2)) }}>
      {unico && <Popup maxWidth={310}><DelitoPopup grupo={g} claves={claves} cobertura={cobertura} /></Popup>}
    </Marker>;
  })}</>;
}
interface P {
  mapa: Ref<L.Map>; capas: any; ver: Record<string, boolean>; modo: Modo; delitos: Delito[]; claves: Claves; activos: Activo[]; recs: Rec[]; propuestas: Propuesta[];
  agregando: boolean; agregar: (p: LL, ref?: string) => void; mover: (id: string, p: LL) => void; borrar: (id: string) => void;
}
export default function Mapa({ mapa, capas, ver, modo, delitos, claves, activos, recs, propuestas, agregando, agregar, mover, borrar }: P) {
  const [zoom, setZoom] = useState(13);
  const hex = useMemo(() => modo === 'Hexágonos' ? hexagonos(delitos, capas.distritos) : [], [modo, delitos, capas]);
  const todos = useMemo(() => [...activos, ...propuestas.map(p => ({ pos: [p.latitud, p.longitud] as LL, clase: 'Cámara' as const, nombre: p.nombre, ubicacion: p.ubicacion_referencia, estado: 'Propuesta', distrito: '' }))], [activos, propuestas]);
  const cobertura = (p: LL) => { const { d } = masCercano(p, todos); return d <= RADIO_COBERTURA ? <span className="ok">Cubierto a {Math.round(d)} m</span> : <span className="mal">Punto ciego</span>; };
  const calor = modo === 'Híbrido' && zoom < 15;
  return <MapContainer ref={mapa} center={[-12.035, -77.115]} zoom={13} maxZoom={18}>
    <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="© OpenStreetMap" />
    {ver.departamental && <GeoJSON data={capas.departamento} interactive={false} style={{ color: '#000', weight: 4, fill: false }} />}
    {ver.distritos && <GeoJSON data={capas.distritos} interactive={false} style={{ color: '#475569', weight: 2, dashArray: '8 6', fill: false }} />}
    {ver.comisarias && <GeoJSON data={capas.comisarias} style={{ color: '#0b1f4d', weight: 1.5, fillOpacity: 0.04 }} onEachFeature={(f, c) => c.bindTooltip(f.properties.comisaria, { sticky: true })} />}
    {ver.comisarias && capas.comisarias.features.map((f: any) => { const c = L.geoJSON(f).getBounds().getCenter(), pos: LL = [c.lat, c.lng];
      return <Marker key={f.properties.comisaria} position={pos} icon={ICONO.comisaria}><Popup maxWidth={310}><Tarjeta badge="Jurisdicción PNP" color="#0b1f4d" titulo={f.properties.comisaria} pos={pos} datos={[['Área', `${Number(f.properties.area_km2).toFixed(2)} km²`], ['Nota', 'Ícono en el centro de la zona, no en la sede']]} /></Popup></Marker>; })}
    {ver.delitos && calor && <Calor datos={delitos} />}
    {ver.delitos && modo === 'Hexágonos' && hex.map(h => <Polygon key={h.id} positions={h.anillo} pathOptions={{ stroke: false, fillColor: h.total > 30 ? '#991b1b' : h.total > 10 ? '#ea580c' : '#facc15', fillOpacity: 0.65 }}><Tooltip>{h.total} delitos</Tooltip></Polygon>)}
    {ver.delitos && (modo === 'Clústeres' || (modo === 'Híbrido' && !calor)) && <Grupos delitos={delitos} zoom={zoom} claves={claves} cobertura={cobertura} />}
    <Pane name="radios" style={{ zIndex: 420, pointerEvents: 'none' }}>{ver.radios && todos.map((a, i) => <Circle key={i} center={a.pos} radius={RADIO_COBERTURA} interactive={false} pathOptions={{ stroke: false, fillColor: a.estado === 'Propuesta' ? '#059669' : '#1d4ed8', fillOpacity: 0.14 }} />)}</Pane>
    <Pane name="burbujas" style={{ zIndex: 620 }}>{ver.recomendaciones && recs.map((r, i) => <CircleMarker key={`${r.pos}${i < 10}`} center={r.pos} radius={6 + r.indice / 7} bubblingMouseEvents={false}
      pathOptions={{ className: i < 10 ? 'pulso' : '', color: '#7f1d1d', weight: 3, fillColor: r.indice > 70 ? '#be123c' : '#f59e0b', fillOpacity: 0.55 }}>
      <Popup pane="popupPane" maxWidth={310}><Tarjeta badge={`Prioridad ${i + 1}`} color="#be123c" titulo={`Score ${r.indice.toFixed(0)} de 100`} pos={r.pos} datos={[['Delitos en 250 m', r.n], ['Sin cobertura', r.libres], ['Activo más cercano', `${Math.round(r.dist)} m`], ['Ubicación', r.referencia]]}>
        <div className="barra"><i style={{ width: `${r.indice}%` }} /></div><button className="primario" onClick={() => agregar(r.pos, r.referencia)}>Aprobar como cámara propuesta</button>
        <small>Priorización técnica para planificación territorial; no constituye una predicción de delitos.</small></Tarjeta></Popup>
    </CircleMarker>)}</Pane>
    {activos.filter(a => a.clase === 'Cámara' ? ver.camaras : ver.puestos).map((a, i) => {
      const popup = <Popup maxWidth={310}><Tarjeta badge={a.clase} color={a.clase === 'Cámara' ? '#1d4ed8' : '#0f766e'} titulo={a.nombre} pos={a.pos} datos={[['Distrito', a.distrito], ['Estado', a.estado], ['Ubicación', a.ubicacion], ['Cobertura', `${delitos.filter(d => metros(d.pos, a.pos) <= RADIO_COBERTURA).length} delitos a 100 m`]]} /></Popup>;
      return a.clase === 'Puesto' ? <Marker key={`p${i}`} position={a.pos} icon={ICONO.puesto}>{popup}</Marker>
        : zoom >= 15 ? <Marker key={`c${i}`} position={a.pos} icon={ICONO.camara}>{popup}</Marker>
        : <CircleMarker key={`d${i}`} center={a.pos} radius={4} pathOptions={{ color: '#fff', weight: 1, fillColor: '#1d4ed8', fillOpacity: 1 }}>{popup}</CircleMarker>;
    })}
    {ver.propuestas && propuestas.map(p => { const pos: LL = [p.latitud, p.longitud]; return <Marker key={p.id} position={pos} draggable icon={ICONO.propuesta} zIndexOffset={1000}
      eventHandlers={{ dragend: e => { const c = e.target.getLatLng(); mover(p.id, [c.lat, c.lng]); } }}>
      <Popup maxWidth={310}><Tarjeta badge="Propuesta" color="#059669" titulo={p.nombre} pos={pos} datos={[['Ubicación', p.ubicacion_referencia], ['Tipo', p.tipo], ['Delitos a 100 m', p.delitos_cubiertos]]}>
        <button className="peligro" onClick={() => borrar(p.id)}>Eliminar</button></Tarjeta></Popup></Marker>; })}
    <Eventos onZoom={setZoom} onClic={agregando ? agregar : undefined} />
  </MapContainer>;
}
