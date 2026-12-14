import { booleanPointInPolygon, hexGrid, pointGrid, bbox, point } from '@turf/turf';
import type { Activo, CapaGeoJSON, Claves, Delito, GeoFeature, LL, Rec } from '../types';
import {
  RADIO_COBERTURA_M,
  RADIO_ANALISIS_M,
  DISTANCIA_MIN_RECOMENDACION_M,
  DISTANCIA_MAX_REFERENCIA_M,
  DISTANCIA_EXCLUSION_RESTRINGIDA_M,
  MAX_RECOMENDACIONES,
} from '../config';

export const RADIO_COBERTURA = RADIO_COBERTURA_M;

type Punto = { pos: LL };

const ZONAS_RESTRINGIDAS =
  /AEROPUERTO|AEROPORTU|AEROESPACIAL|BASE\s+(AERE|NAVAL)|BASE\s+MILIT|NAVAL|FUERZA\s+AERE|REAL\s+FELIPE|INSTALACION\s+MILIT|TERMINAL\s+PORTU/i;

export const metros = (a: LL, b: LL): number =>
  Math.hypot((a[0] - b[0]) * 110574, (a[1] - b[1]) * 108900);

/** Índice por celdas de ~280 m: cada consulta revisa solo las 9 celdas vecinas. */
export function indice<T extends Punto>(items: T[]) {
  const celdas = new Map<string, T[]>();
  const k = (v: number) => Math.floor(v / 0.0026);
  for (const item of items) {
    const clave = `${k(item.pos[0])},${k(item.pos[1])}`;
    const bucket = celdas.get(clave);
    if (bucket) bucket.push(item);
    else celdas.set(clave, [item]);
  }
  return (p: LL, radio: number): T[] => {
    const out: T[] = [];
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        const bucket = celdas.get(`${k(p[0]) + i},${k(p[1]) + j}`);
        if (!bucket) continue;
        for (const item of bucket) {
          if (metros(p, item.pos) <= radio) out.push(item);
        }
      }
    }
    return out;
  };
}

function asPoint(pos: LL) {
  return point([pos[1], pos[0]]);
}

const zona = (p: LL, fc: CapaGeoJSON, campo: string): string => {
  const feature = fc.features.find((f) =>
    booleanPointInPolygon(asPoint(p), f as unknown as Parameters<typeof booleanPointInPolygon>[1]),
  );
  const valor = feature?.properties[campo];
  return typeof valor === 'string' ? valor : '';
};

export function claves(fc: CapaGeoJSON): Claves {
  const primera = fc.features[0];
  const keys = primera ? Object.keys(primera.properties) : [];
  const buscar = (r: RegExp) => keys.find((x) => r.test(x)) ?? '';
  return { tipo: buscar(/^tipo/i), modalidad: buscar(/^modalidad/i), turno: buscar(/turno/i), fecha: buscar(/fecha.*hecho/i) };
}

function coordsPunto(feature: GeoFeature): [number, number] | null {
  const coords = feature.geometry.coordinates;
  if (!Array.isArray(coords) || coords.length < 2) return null;
  const [lng, lat] = coords;
  return typeof lng === 'number' && typeof lat === 'number' ? [lng, lat] : null;
}

export function cargarDelitos(fc: CapaGeoJSON, distritos: CapaGeoJSON, comisarias: CapaGeoJSON): Delito[] {
  const cache = new Map<string, [string, string]>();
  return fc.features.flatMap((f) => {
    const coords = coordsPunto(f);
    if (!coords) return [];
    const [lng, lat] = coords;
    const pos: LL = [lat, lng];
    const clave = `${lat},${lng}`;
    if (!cache.has(clave)) {
      cache.set(clave, [zona(pos, distritos, 'nombdist'), zona(pos, comisarias, 'comisaria')]);
    }
    const [distrito, comisaria] = cache.get(clave) ?? ['', ''];
    return distrito ? [{ pos, props: f.properties, distrito, comisaria }] : [];
  });
}

function textoProp(props: Record<string, unknown>, key: string): string {
  const valor = props[key];
  return typeof valor === 'string' ? valor : String(valor ?? '');
}

export function activosDe(camaras: CapaGeoJSON, puestos: CapaGeoJSON): Activo[] {
  const leer = (fc: CapaGeoJSON, clase: Activo['clase'], nombreKey: string, estadoKey: string): Activo[] =>
    fc.features.flatMap((f) => {
      const coords = coordsPunto(f);
      if (!coords) return [];
      return [
        {
          pos: [coords[1], coords[0]] as LL,
          clase,
          nombre: textoProp(f.properties, nombreKey),
          ubicacion: textoProp(f.properties, 'UBICACION'),
          estado: textoProp(f.properties, estadoKey),
          distrito: textoProp(f.properties, 'NOM_DIST'),
        },
      ];
    });
  return [...leer(camaras, 'Cámara', 'N_CAMARA', 'ESTADO_CA'), ...leer(puestos, 'Puesto', 'P_VIGILAN', 'ESTADO_PV')];
}

export const masCercano = (p: LL, activos: Activo[]): { d: number; a?: Activo } =>
  activos.reduce<{ d: number; a?: Activo }>((mejor, activo) => {
    const d = metros(p, activo.pos);
    return d < mejor.d ? { d, a: activo } : mejor;
  }, { d: Infinity });

function esCamaraActiva(activo: Activo): boolean {
  if (activo.clase !== 'Cámara') return false;
  const estado = activo.estado;
  return /OPERATIV|ACTIV|EN\s+SERVICIO/i.test(estado) && !/INACTIV|SUSPEND|DESACTIV|MANTENIMIENTO/i.test(estado);
}

function esZonaRestringida(activo: Activo): boolean {
  return ZONAS_RESTRINGIDAS.test(`${activo.nombre} ${activo.ubicacion}`);
}

export function recomendar(delitos: Delito[], activos: Activo[], extra: LL[], distritos: CapaGeoJSON): Rec[] {
  if (!delitos.length) return [];

  const camarasActivas = activos.filter(esCamaraActiva);
  if (!camarasActivas.length) return [];

  const referencias = camarasActivas.filter((a) => !esZonaRestringida(a));
  if (!referencias.length) return [];

  const restringidas = camarasActivas.filter(esZonaRestringida);
  const coberturaPuntos = [...referencias.map((a) => a.pos), ...extra];
  const cubre = indice(coberturaPuntos.map((pos) => ({ pos })));
  const cerca = indice(delitos.map((d) => ({ pos: d.pos, libre: !cubre(d.pos, RADIO_COBERTURA).length })));

  const lats = delitos.map((d) => d.pos[0]);
  const lngs = delitos.map((d) => d.pos[1]);
  const caja: [number, number, number, number] = [Math.min(...lngs), Math.min(...lats), Math.max(...lngs), Math.max(...lats)];

  const base = pointGrid(caja, 0.1, { units: 'kilometers' }).features.flatMap((f) => {
    const coords = f.geometry.coordinates as [number, number];
    const pos: LL = [coords[1], coords[0]];
    const vecinos = cerca(pos, RADIO_ANALISIS_M);
    if (vecinos.length < 3 || cubre(pos, DISTANCIA_MIN_RECOMENDACION_M).length) return [];

    const cercana = masCercano(pos, referencias);
    if (cercana.d > DISTANCIA_MAX_REFERENCIA_M) return [];
    if (restringidas.some((a) => metros(pos, a.pos) <= DISTANCIA_EXCLUSION_RESTRINGIDA_M)) return [];

    return [{ pos, n: vecinos.length, libres: vecinos.filter((x) => x.libre).length }];
  });

  const maxN = Math.max(1, ...base.map((b) => b.n));
  const orden = base
    .map((b) => {
      const dist = referencias.reduce((m, a) => Math.min(m, metros(b.pos, a.pos)), Infinity);
      return { ...b, dist, indice: 55 * (b.n / maxN) + 30 * (b.libres / b.n) + 15 * (Math.min(dist, 1000) / 1000) };
    })
    .sort((a, b) => b.indice - a.indice);

  const out: Rec[] = [];
  for (const candidato of orden) {
    if (out.length >= MAX_RECOMENDACIONES) break;
    if (out.some((o) => metros(o.pos, candidato.pos) < DISTANCIA_MIN_RECOMENDACION_M)) continue;
    if (!zona(candidato.pos, distritos, 'nombdist')) continue;
    const { d, a } = masCercano(candidato.pos, referencias);
    out.push({
      ...candidato,
      referencia: a ? `A ${Math.round(d)} m de ${a.ubicacion || a.nombre}` : 'Sin referencia',
    });
  }
  return out;
}

export function hexagonos(delitos: Delito[], distritos: CapaGeoJSON) {
  const celdas = hexGrid(bbox(distritos as never) as [number, number, number, number], 0.1, { units: 'kilometers' }).features;
  const centros = celdas.map((f, i) => {
    const coords = (f.geometry.coordinates[0] as [number, number][]).slice(0, 6);
    return {
      i,
      pos: [
        coords.reduce((s, p) => s + p[1], 0) / 6,
        coords.reduce((s, p) => s + p[0], 0) / 6,
      ] as LL,
    };
  });
  const buscar = indice(centros);
  const conteo = new Map<number, number>();
  for (const delito of delitos) {
    const cercano = buscar(delito.pos, 120).sort((a, b) => metros(a.pos, delito.pos) - metros(b.pos, delito.pos))[0];
    if (cercano) conteo.set(cercano.i, (conteo.get(cercano.i) ?? 0) + 1);
  }
  return [...conteo].map(([i, total]) => ({
    id: i,
    total,
    anillo: (celdas[i].geometry.coordinates[0] as [number, number][]).map((p) => [p[1], p[0]] as LL),
  }));
}
