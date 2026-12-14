import type { Propuesta } from './types';

const CSV_COLUMNS = [
  'id',
  'nombre',
  'ubicacion_referencia',
  'tipo',
  'latitud',
  'longitud',
  'fecha_creacion',
  'delitos_cubiertos',
] as const;

type CsvColumn = (typeof CSV_COLUMNS)[number];

function descargar(nombre: string, contenido: string, mime: string): void {
  const blob = new Blob([contenido], { type: mime });
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  enlace.click();
  URL.revokeObjectURL(url);
}

function sanitizarCeldaCsv(valor: string | number | undefined): string {
  const texto = String(valor ?? '');
  // Evita inyección de fórmulas en hojas de cálculo.
  const seguro = texto.replace(/^([=+@-])/, "'$1").replace(/"/g, '""');
  return `"${seguro}"`;
}

function filaCsv(propuesta: Propuesta, columna: CsvColumn): string | number | undefined {
  return propuesta[columna];
}

export function aGeoJSON(propuestas: Propuesta[]): void {
  const geojson = {
    type: 'FeatureCollection' as const,
    features: propuestas.map(({ latitud, longitud, ...props }) => ({
      type: 'Feature' as const,
      properties: props,
      geometry: { type: 'Point' as const, coordinates: [longitud, latitud] },
    })),
  };
  descargar('camaras_propuestas.geojson', JSON.stringify(geojson, null, 2), 'application/geo+json');
}

export function aCSV(propuestas: Propuesta[]): void {
  const cabecera = CSV_COLUMNS.join(',');
  const filas = propuestas.map((p) => CSV_COLUMNS.map((col) => sanitizarCeldaCsv(filaCsv(p, col))).join(','));
  const contenido = '\ufeff' + [cabecera, ...filas].join('\n');
  descargar('camaras_propuestas.csv', contenido, 'text/csv;charset=utf-8;');
}
