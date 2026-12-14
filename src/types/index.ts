export type LL = [number, number];
export type Props = Record<string, unknown>;

export type ClaseActivo = 'Cámara' | 'Puesto';
export type ModoVisualizacion = 'Híbrido' | 'Hexágonos' | 'Clústeres';

export interface GeoFeature {
  type: 'Feature';
  geometry: { type: string; coordinates: unknown };
  properties: Record<string, unknown>;
}

export interface CapaGeoJSON {
  type: 'FeatureCollection';
  features: GeoFeature[];
}

export interface Delito {
  pos: LL;
  props: Props;
  distrito: string;
  comisaria: string;
}

export interface Activo {
  pos: LL;
  clase: ClaseActivo;
  nombre: string;
  ubicacion: string;
  estado: string;
  distrito: string;
}

export interface Rec {
  pos: LL;
  indice: number;
  n: number;
  libres: number;
  dist: number;
  referencia: string;
}

export interface Propuesta {
  id: string;
  nombre: string;
  ubicacion_referencia: string;
  tipo: string;
  latitud: number;
  longitud: number;
  fecha_creacion: string;
  delitos_cubiertos?: number;
}

export interface Claves {
  tipo: string;
  modalidad: string;
  turno: string;
  fecha: string;
}

export type CapaKey =
  | 'delitos'
  | 'camaras'
  | 'puestos'
  | 'comisarias'
  | 'recomendaciones'
  | 'propuestas'
  | 'radios'
  | 'distritos'
  | 'departamental';

export type VisibilidadCapas = Record<CapaKey, boolean>;

export interface FiltrosDelito {
  distrito: string;
  tipo: string;
  modalidad: string;
  turno: string;
}

export interface CapasBase {
  departamento: CapaGeoJSON;
  distritos: CapaGeoJSON;
  comisarias: CapaGeoJSON;
}

/** Alias de compatibilidad interna. */
export type Modo = ModoVisualizacion;
