import type { Propuesta } from '../types';
import { STORAGE_KEY_PROPUESTAS } from '../config';

function esPropuesta(valor: unknown): valor is Propuesta {
  if (!valor || typeof valor !== 'object') return false;
  const p = valor as Record<string, unknown>;
  return (
    typeof p.id === 'string' &&
    typeof p.nombre === 'string' &&
    typeof p.ubicacion_referencia === 'string' &&
    typeof p.tipo === 'string' &&
    typeof p.latitud === 'number' &&
    typeof p.longitud === 'number' &&
    typeof p.fecha_creacion === 'string'
  );
}

export function leerPropuestas(): Propuesta[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PROPUESTAS);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(esPropuesta);
  } catch {
    return [];
  }
}

export function guardarPropuestas(propuestas: Propuesta[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_PROPUESTAS, JSON.stringify(propuestas));
  } catch {
    // Sin almacenamiento disponible: la app sigue funcionando en memoria.
  }
}
