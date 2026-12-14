import { useEffect, useMemo, useState, type ReactNode, type Ref } from 'react';
import { MapContainer, TileLayer, GeoJSON, CircleMarker, Circle, Marker, Popup, Polygon, Tooltip, Pane, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet.heat';
import { renderToStaticMarkup } from 'react-dom/server';
import { Cctv, Shield, Eye } from 'lucide-react';
import { DelitoPopup, Tarjeta } from './Popups';
import { hexagonos, masCercano, metros, RADIO_COBERTURA } from '../services/spatialEngine';
import { MAPA_CENTRO, MAPA_ZOOM_INICIAL, MAPA_ZOOM_MAX, MAPA_ZOOM_DETALLE } from '../config';
import type { Activo, CapasBase, CapaGeoJSON, Claves, Delito, LL, ModoVisualizacion, Propuesta, Rec, VisibilidadCapas } from '../types';

type IconoKey = 'camara' | 'puesto' | 'comisaria' | 'propuesta';

function crearPin(color: string, icono: ReactNode, etiqueta = ''): L.DivIcon {
  const iconoHtml = renderToStaticMarkup(<>{icono}</>);
  const etiquetaHtml = etiqueta ? `<b class="etq">${etiqueta}</b>` : '';
  return L.divIcon({
    className: '',
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    html: `<div class="pin" style="background:${color}">${iconoHtml}</div>${etiquetaHtml}`,
  });
}

const ICONOS: Record<IconoKey, L.DivIcon> = {
  camara: crearPin('#1d4ed8', <Cctv size={14} />),
  puesto: crearPin('#0f766e', <Eye size={14} />),
  comisaria: crearPin('#0b1f4d', <Shield size={14} />),
  propuesta: crearPin('#059669', <Cctv size={14} />, 'PROPUESTA'),
};

interface HeatLayerOptions {
  radius: number;
  blur: number;
  gradient: Record<number, string>;
}
type HeatFactory = (pts: Array<[number, number, number]>, opts: HeatLayerOptions) => L.Layer;
type LeafletWithHeat = typeof L & { heatLayer?: HeatFactory };

function CapaCalor({ datos }: { datos: Delito[] }) {
  const map = useMap();
  useEffect(() => {
    const leaflet = L as LeafletWithHeat;
    if (typeof leaflet.heatLayer !== 'function') return;
    const capa = leaflet.heatLayer(
      datos.map((d) => [d.pos[0], d.pos[1], 0.5] as [number, number, number]),
      { radius: 20, blur: 16, gradient: { 0.3: '#fde047', 0.6: '#f97316', 1: '#b91c1c' } },
    );
    capa.addTo(map);
    return () => {
      capa.remove();
    };
  }, [map, datos]);
  return null;
}

function EventosMapa({ onZoom, onClic }: { onZoom: (z: number) => void; onClic?: (p: LL) => void }) {
  const map = useMapEvents({
    zoomend: () => onZoom(map.getZoom()),
    click: (e) => onClic?.([e.latlng.lat, e.latlng.lng]),
  });
  return null;
}

function colorPorTipo(tipo: string): string {
  if (/VIOLENCIA/i.test(tipo)) return '#7c3aed';
  if (/PATRIMONIO/i.test(tipo)) return '#c2410c';
  return '#334155';
}

function GruposDelitos({
  delitos,
  zoom,
  claves,
  cobertura,
}: {
  delitos: Delito[];
  zoom: number;
  claves: Claves;
  cobertura: (p: LL) => ReactNode;
}) {
  const map = useMap();
  const grupos = useMemo(() => {
    const paso = zoom >= MAPA_ZOOM_DETALLE ? 0 : (60 * 360) / (256 * 2 ** zoom);
    const mapa = new Map<string, Delito[]>();
    for (const delito of delitos) {
      const key = paso
        ? `${Math.floor(delito.pos[0] / paso)},${Math.floor(delito.pos[1] / paso)}`
        : `${delito.pos[0]},${delito.pos[1]}`;
      const bucket = mapa.get(key);
      if (bucket) bucket.push(delito);
      else mapa.set(key, [delito]);
    }
    return [...mapa.values()];
  }, [delitos, zoom]);

  return (
    <>
      {grupos.map((grupo) => {
        const primero = grupo[0];
        const unico = grupo.every((d) => d.pos[0] === primero.pos[0] && d.pos[1] === primero.pos[1]);
        const tipo = String(primero.props[claves.tipo] ?? '');
        const color = colorPorTipo(tipo);
        const size = grupo.length > 1 ? Math.min(44, 20 + Math.sqrt(grupo.length) * 2) : 14;
        const icono = L.divIcon({
          className: '',
          iconSize: [size, size],
          html: `<div class="grupo" style="background:${color};height:${size}px">${grupo.length > 1 ? grupo.length : ''}</div>`,
        });

        return (
          <Marker
            key={`${primero.pos[0]}-${primero.pos[1]}-${grupo.length}`}
            position={primero.pos}
            icon={icono}
            eventHandlers={unico ? undefined : { click: () => map.flyTo(primero.pos, Math.min(17, zoom + 2)) }}
          >
            {unico && (
              <Popup maxWidth={320}>
                <DelitoPopup grupo={grupo} claves={claves} cobertura={cobertura} />
              </Popup>
            )}
          </Marker>
        );
      })}
    </>
  );
}

interface MapaProps {
  mapa: Ref<L.Map>;
  capas: CapasBase;
  ver: VisibilidadCapas;
  modo: ModoVisualizacion;
  delitos: Delito[];
  claves: Claves;
  activos: Activo[];
  recs: Rec[];
  propuestas: Propuesta[];
  agregando: boolean;
  agregar: (p: LL, ref?: string) => void;
  mover: (id: string, p: LL) => void;
  borrar: (id: string) => void;
}

function puntoCentro(feature: CapaGeoJSON['features'][number]): LL {
  const centro = L.geoJSON(feature as unknown as GeoJSON.GeoJsonObject).getBounds().getCenter();
  return [centro.lat, centro.lng];
}

function nombreComisaria(feature: CapaGeoJSON['features'][number]): string {
  const valor = feature.properties.comisaria;
  return typeof valor === 'string' ? valor : 'Comisaría';
}

function areaKm2(feature: CapaGeoJSON['features'][number]): string {
  const valor = feature.properties.area_km2;
  const n = typeof valor === 'number' ? valor : Number(valor);
  return Number.isFinite(n) ? `${n.toFixed(2)} km²` : 'Sin dato';
}

export default function Mapa({
  mapa,
  capas,
  ver,
  modo,
  delitos,
  claves,
  activos,
  recs,
  propuestas,
  agregando,
  agregar,
  mover,
  borrar,
}: MapaProps) {
  const [zoom, setZoom] = useState<number>(MAPA_ZOOM_INICIAL);

  const hex = useMemo(() => (modo === 'Hexágonos' ? hexagonos(delitos, capas.distritos as CapaGeoJSON) : []), [modo, delitos, capas.distritos]);

  const puntosCobertura = useMemo(
    () => [
      ...activos,
      ...propuestas.map((p) => ({
        pos: [p.latitud, p.longitud] as LL,
        clase: 'Cámara' as const,
        nombre: p.nombre,
        ubicacion: p.ubicacion_referencia,
        estado: 'Propuesta',
        distrito: '',
      })),
    ],
    [activos, propuestas],
  );

  const cobertura = (p: LL): ReactNode => {
    const { d } = masCercano(p, puntosCobertura);
    return d <= RADIO_COBERTURA ? (
      <span className="ok">Cubierto a {Math.round(d)} m</span>
    ) : (
      <span className="mal">Punto ciego</span>
    );
  };

  const mostrarCalor = modo === 'Híbrido' && zoom < MAPA_ZOOM_DETALLE;
  const mostrarGrupos = modo === 'Clústeres' || (modo === 'Híbrido' && !mostrarCalor);
  const comisarias = (capas.comisarias as CapaGeoJSON).features;

  return (
    <MapContainer ref={mapa} center={MAPA_CENTRO} zoom={MAPA_ZOOM_INICIAL} maxZoom={MAPA_ZOOM_MAX}>
      <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="© OpenStreetMap" />

      {ver.departamental && (
        <GeoJSON data={capas.departamento as never} interactive={false} style={{ color: '#000', weight: 4, fill: false }} />
      )}
      {ver.distritos && (
        <GeoJSON data={capas.distritos as never} interactive={false} style={{ color: '#475569', weight: 2, dashArray: '8 6', fill: false }} />
      )}
      {ver.comisarias && (
        <GeoJSON
          data={capas.comisarias as never}
          style={{ color: '#0b1f4d', weight: 1.5, fillOpacity: 0.04 }}
          onEachFeature={(feature, layer) => {
            const nombre = (feature.properties as Record<string, unknown> | undefined)?.comisaria;
            if (typeof nombre === 'string') layer.bindTooltip(nombre, { sticky: true });
          }}
        />
      )}
      {ver.comisarias &&
        comisarias.map((feature) => {
          const pos = puntoCentro(feature);
          const nombre = nombreComisaria(feature);
          return (
            <Marker key={`com-${nombre}-${pos[0]}-${pos[1]}`} position={pos} icon={ICONOS.comisaria}>
              <Popup maxWidth={320}>
                <Tarjeta
                  badge="Jurisdicción PNP"
                  color="#0b1f4d"
                  titulo={nombre}
                  pos={pos}
                  datos={[
                    ['Área', areaKm2(feature)],
                    ['Nota', 'Ícono ubicado en el centro de la zona, no en la sede física.'],
                  ]}
                />
              </Popup>
            </Marker>
          );
        })}

      {ver.delitos && mostrarCalor && <CapaCalor datos={delitos} />}

      {ver.delitos && modo === 'Hexágonos' &&
        hex.map((h) => (
          <Polygon
            key={h.id}
            positions={h.anillo}
            pathOptions={{ stroke: false, fillColor: h.total > 30 ? '#991b1b' : h.total > 10 ? '#ea580c' : '#facc15', fillOpacity: 0.65 }}
          >
            <Tooltip>{h.total} delitos</Tooltip>
          </Polygon>
        ))}

      {ver.delitos && mostrarGrupos && <GruposDelitos delitos={delitos} zoom={zoom} claves={claves} cobertura={cobertura} />}

      <Pane name="radios" style={{ zIndex: 420, pointerEvents: 'none' }}>
        {ver.radios &&
          puntosCobertura.map((a, i) => (
            <Circle
              key={`r-${i}-${a.pos[0]}-${a.pos[1]}`}
              center={a.pos}
              radius={RADIO_COBERTURA}
              interactive={false}
              pathOptions={{ stroke: false, fillColor: a.estado === 'Propuesta' ? '#059669' : '#1d4ed8', fillOpacity: 0.14 }}
            />
          ))}
      </Pane>

      <Pane name="burbujas" style={{ zIndex: 620 }}>
        {ver.recomendaciones &&
          recs.map((r, i) => (
            <CircleMarker
              key={`rec-${r.pos[0]}-${r.pos[1]}`}
              center={r.pos}
              radius={6 + r.indice / 7}
              bubblingMouseEvents={false}
              pathOptions={{
                className: i < 10 ? 'pulso' : '',
                color: '#7f1d1d',
                weight: 3,
                fillColor: r.indice > 70 ? '#be123c' : '#f59e0b',
                fillOpacity: 0.55,
              }}
            >
              <Popup pane="popupPane" maxWidth={320}>
                <Tarjeta
                  badge={`Prioridad ${i + 1}`}
                  color="#be123c"
                  titulo={`Score ${r.indice.toFixed(0)} de 100`}
                  pos={r.pos}
                  datos={[
                    ['Delitos en 250 m', r.n],
                    ['Sin cobertura', r.libres],
                    ['Activo más cercano', `${Math.round(r.dist)} m`],
                    ['Ubicación', r.referencia],
                  ]}
                >
                  <div className="barra" aria-label={`Prioridad ${r.indice.toFixed(0)} de 100`}>
                    <i style={{ width: `${Math.max(0, Math.min(100, r.indice))}%` }} />
                  </div>
                  <button type="button" className="btn primario btn-block" onClick={() => agregar(r.pos, r.referencia)}>
                    Aprobar como cámara propuesta
                  </button>
                  <p className="tarjeta-nota">
                    Priorización técnica para planificación territorial; no constituye una predicción de delitos.
                  </p>
                </Tarjeta>
              </Popup>
            </CircleMarker>
          ))}
      </Pane>

      {activos
        .filter((a) => (a.clase === 'Cámara' ? ver.camaras : ver.puestos))
        .map((a, i) => {
          const popup = (
            <Popup maxWidth={320}>
              <Tarjeta
                badge={a.clase}
                color={a.clase === 'Cámara' ? '#1d4ed8' : '#0f766e'}
                titulo={a.nombre || `${a.clase} sin nombre`}
                pos={a.pos}
                datos={[
                  ['Distrito', a.distrito],
                  ['Estado', a.estado],
                  ['Ubicación', a.ubicacion],
                  ['Cobertura', `${delitos.filter((d) => metros(d.pos, a.pos) <= RADIO_COBERTURA).length} delitos a 100 m`],
                ]}
              />
            </Popup>
          );

          if (a.clase === 'Puesto') {
            return (
              <Marker key={`puesto-${i}-${a.nombre}`} position={a.pos} icon={ICONOS.puesto}>
                {popup}
              </Marker>
            );
          }

          if (zoom >= MAPA_ZOOM_DETALLE) {
            return (
              <Marker key={`cam-${i}-${a.nombre}`} position={a.pos} icon={ICONOS.camara}>
                {popup}
              </Marker>
            );
          }

          return (
            <CircleMarker
              key={`cam-dot-${i}-${a.nombre}`}
              center={a.pos}
              radius={4}
              pathOptions={{ color: '#fff', weight: 1, fillColor: '#1d4ed8', fillOpacity: 1 }}
            >
              {popup}
            </CircleMarker>
          );
        })}

      {ver.propuestas &&
        propuestas.map((p) => {
          const pos: LL = [p.latitud, p.longitud];
          return (
            <Marker
              key={p.id}
              position={pos}
              draggable
              icon={ICONOS.propuesta}
              zIndexOffset={1000}
              eventHandlers={{
                dragend: (e) => {
                  const marker = e.target as L.Marker;
                  const c = marker.getLatLng();
                  mover(p.id, [c.lat, c.lng]);
                },
              }}
            >
              <Popup maxWidth={320}>
                <Tarjeta
                  badge="Propuesta"
                  color="#059669"
                  titulo={p.nombre}
                  pos={pos}
                  datos={[
                    ['Ubicación', p.ubicacion_referencia],
                    ['Tipo', p.tipo],
                    ['Delitos a 100 m', p.delitos_cubiertos ?? 0],
                  ]}
                >
                  <button type="button" className="btn peligro btn-block" onClick={() => borrar(p.id)}>
                    Eliminar propuesta
                  </button>
                </Tarjeta>
              </Popup>
            </Marker>
          );
        })}

      <EventosMapa onZoom={setZoom} onClic={agregando ? (p) => agregar(p) : undefined} />
    </MapContainer>
  );
}
