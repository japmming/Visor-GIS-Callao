import type { CapaKey, ClaseActivo, ModoVisualizacion } from '../types';

export const ETIQUETAS_CAPA: Record<CapaKey, string> = {
  delitos: 'Delitos priorizados',
  camaras: 'Cámaras',
  puestos: 'Puestos',
  comisarias: 'Comisarías (zonas)',
  recomendaciones: 'Recomendaciones',
  propuestas: 'Propuestas',
  radios: 'Radios de 100 m',
  distritos: 'Distritos',
  departamental: 'Departamento',
};

export const ETIQUETAS_CLASE: Record<ClaseActivo, string> = {
  'Cámara': 'Cámara',
  'Puesto': 'Puesto',
};

export const MODOS_VISUALIZACION: ModoVisualizacion[] = ['Híbrido', 'Hexágonos', 'Clústeres'];

export const VISIBILIDAD_INICIAL: Record<CapaKey, boolean> = {
  delitos: true,
  camaras: true,
  puestos: true,
  recomendaciones: true,
  propuestas: true,
  radios: false,
  comisarias: false,
  distritos: true,
  departamental: true,
};

export function etiquetaCapa(key: CapaKey): string {
  return ETIQUETAS_CAPA[key];
}
