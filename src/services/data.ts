import type { CapaGeoJSON } from '../types';
import { CAPA_ARCHIVOS } from '../config';

async function cargarCapa(nombre: string): Promise<CapaGeoJSON> {
  const url = encodeURI(`/capas callao/${nombre}_CALLAO.geojson`);
  const respuesta = await fetch(url);
  if (!respuesta.ok) {
    throw new Error(`No se pudo cargar la capa "${nombre}" (HTTP ${respuesta.status}).`);
  }
  return (await respuesta.json()) as CapaGeoJSON;
}

export async function cargarCapasBase(): Promise<CapaGeoJSON[]> {
  return Promise.all(CAPA_ARCHIVOS.map((nombre) => cargarCapa(nombre)));
}
