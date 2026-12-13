import type { Propuesta } from './types';
function bajar(nombre: string, texto: string, mime: string) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([texto], { type: mime }));
  a.download = nombre; a.click(); URL.revokeObjectURL(a.href);
}
export const aGeoJSON = (p: Propuesta[]) => bajar('camaras_propuestas.geojson', JSON.stringify({ type: 'FeatureCollection',
  features: p.map(({ latitud, longitud, ...props }) => ({ type: 'Feature', properties: props, geometry: { type: 'Point', coordinates: [longitud, latitud] } })) }, null, 2), 'application/geo+json');
export function aCSV(p: Propuesta[]) {
  const cols = ['id', 'nombre', 'ubicacion_referencia', 'tipo', 'latitud', 'longitud', 'fecha_creacion', 'delitos_cubiertos'] as const;
  const celda = (v: string | number | undefined) => `"${String(v).replace(/^([=+@])/, "'$1").replace(/"/g, '""')}"`;
  bajar('camaras_propuestas.csv', '\ufeff' + [cols.join(','), ...p.map(x => cols.map(c => celda(x[c])).join(','))].join('\n'), 'text/csv');
}
