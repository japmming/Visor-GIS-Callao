import { booleanPointInPolygon, hexGrid, pointGrid, bbox, point } from '@turf/turf';
import type { Activo, Claves, Delito, LL, Rec } from '../types';
export const RADIO_COBERTURA = 100;
export const metros = (a: LL, b: LL) => Math.hypot((a[0] - b[0]) * 110574, (a[1] - b[1]) * 108900);
/** Índice por celdas de ~280 m: cada consulta revisa solo las 9 celdas vecinas (radio máx. 250 m) */
export function indice<T extends { pos: LL }>(items: T[]) {
  const celdas = new Map<string, T[]>(), k = (v: number) => Math.floor(v / 0.0026);
  for (const it of items) { const c = `${k(it.pos[0])},${k(it.pos[1])}`; (celdas.get(c) ?? celdas.set(c, []).get(c)!).push(it); }
  return (p: LL, radio: number) => {
    const out: T[] = [];
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const it of celdas.get(`${k(p[0]) + i},${k(p[1]) + j}`) ?? []) if (metros(p, it.pos) <= radio) out.push(it);
    return out;
  };
}
const zona = (p: LL, fc: any, campo: string): string => fc.features.find((f: any) => booleanPointInPolygon(point([p[1], p[0]]), f))?.properties[campo] ?? '';
export function claves(fc: any): Claves {
  const k = Object.keys(fc.features[0].properties);
  const buscar = (r: RegExp) => k.find(x => r.test(x)) ?? '';
  return { tipo: buscar(/^tipo/i), modalidad: buscar(/^modalidad/i), turno: buscar(/turno/i), fecha: buscar(/fecha.*hecho/i) };
}
export function cargarDelitos(fc: any, distritos: any, comisarias: any): Delito[] {
  const cache = new Map<string, [string, string]>();
  return fc.features.flatMap((f: any) => {
    const [lng, lat] = f.geometry.coordinates, pos: LL = [lat, lng], c = `${lat},${lng}`;
    if (!cache.has(c)) cache.set(c, [zona(pos, distritos, 'nombdist'), zona(pos, comisarias, 'comisaria')]);
    const [distrito, comisaria] = cache.get(c)!;
    return distrito ? [{ pos, props: f.properties, distrito, comisaria }] : [];
  });
}
export function activosDe(camaras: any, puestos: any): Activo[] {
  const leer = (fc: any, clase: Activo['clase'], n: string, e: string): Activo[] => fc.features.map((f: any) => ({
    pos: [f.geometry.coordinates[1], f.geometry.coordinates[0]] as LL, clase, nombre: String(f.properties[n] ?? ''),
    ubicacion: String(f.properties.UBICACION ?? ''), estado: String(f.properties[e] ?? ''), distrito: String(f.properties.NOM_DIST ?? '') }));
  return [...leer(camaras, 'Cámara', 'N_CAMARA', 'ESTADO_CA'), ...leer(puestos, 'Puesto', 'P_VIGILAN', 'ESTADO_PV')];
}
export const masCercano = (p: LL, activos: Activo[]) => activos.reduce<{ d: number; a?: Activo }>((m, a) => { const d = metros(p, a.pos); return d < m.d ? { d, a } : m; }, { d: Infinity });
export function recomendar(delitos: Delito[], activos: Activo[], extra: LL[], distritos: any): Rec[] {
  if (!delitos.length) return [];
  const camarasActivas = activos.filter(a =>
    a.clase === 'Cámara'
    && /OPERATIV|ACTIV|EN\s+SERVICIO/i.test(a.estado)
    && !/INACTIV|SUSPEND|DESACTIV|MANTENIMIENTO/i.test(a.estado)
  );
  if (!camarasActivas.length) return [];

  const zonasRestringidas = /AEROPUERTO|AEROPORTU|AEROESPACIAL|BASE\s+(AERE|NAVAL)|BASE\s+MILIT|NAVAL|FUERZA\s+AERE|REAL\s+FELIPE|INSTALACION\s+MILIT|TERMINAL\s+PORTU/i;
  const referencias = camarasActivas.filter(a => !zonasRestringidas.test(`${a.nombre} ${a.ubicacion}`));
  if (!referencias.length) return [];

  const restringidas = camarasActivas.filter(a => zonasRestringidas.test(`${a.nombre} ${a.ubicacion}`));
  const todos = [...referencias.map(a => a.pos), ...extra];
  const cubre = indice(todos.map(pos => ({ pos })));
  const cerca = indice(delitos.map(d => ({ pos: d.pos, libre: !cubre(d.pos, RADIO_COBERTURA).length })));
  const lats = delitos.map(d => d.pos[0]), lngs = delitos.map(d => d.pos[1]);
  const caja: [number, number, number, number] = [Math.min(...lngs), Math.min(...lats), Math.max(...lngs), Math.max(...lats)];
  const base = pointGrid(caja, 0.1, { units: 'kilometers' }).features.flatMap(f => {
    const pos: LL = [f.geometry.coordinates[1], f.geometry.coordinates[0]], r = cerca(pos, 250);
    if (r.length < 3 || cubre(pos, 130).length) return [];
    const cercana = masCercano(pos, referencias);
    if (cercana.d > 500) return [];
    if (restringidas.some(a => metros(pos, a.pos) <= 300)) return [];
    return [{ pos, n: r.length, libres: r.filter(x => x.libre).length }];
  });
  const maxN = Math.max(1, ...base.map(b => b.n));
  const orden = base.map(b => {
    const dist = referencias.reduce((m, a) => Math.min(m, metros(b.pos, a.pos)), Infinity);
    return { ...b, dist, indice: 55 * b.n / maxN + 30 * b.libres / b.n + 15 * Math.min(dist, 1000) / 1000 };
  }).sort((a, b) => b.indice - a.indice);
  const out: Rec[] = [];
  for (const c of orden) {
    if (out.length >= 40) break;
    if (out.some(o => metros(o.pos, c.pos) < 130) || !zona(c.pos, distritos, 'nombdist')) continue;
    const { d, a } = masCercano(c.pos, referencias);
    out.push({ ...c, referencia: a ? `A ${Math.round(d)} m de ${a.ubicacion}` : 'Sin referencia' });
  }
  return out;
}
export function hexagonos(delitos: Delito[], distritos: any) {
  const celdas = hexGrid(bbox(distritos) as [number, number, number, number], 0.1, { units: 'kilometers' }).features;
  const centros = celdas.map((f, i) => { const c = f.geometry.coordinates[0].slice(0, 6); return { i, pos: [c.reduce((s, p) => s + p[1], 0) / 6, c.reduce((s, p) => s + p[0], 0) / 6] as LL }; });
  const buscar = indice(centros), n = new Map<number, number>();
  for (const d of delitos) { const h = buscar(d.pos, 120).sort((a, b) => metros(a.pos, d.pos) - metros(b.pos, d.pos))[0]; if (h) n.set(h.i, (n.get(h.i) ?? 0) + 1); }
  return [...n].map(([i, total]) => ({ id: i, total, anillo: celdas[i].geometry.coordinates[0].map(p => [p[1], p[0]] as LL) }));
}
