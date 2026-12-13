export type LL = [number, number];
export type Props = Record<string, unknown>;
export interface Delito { pos: LL; props: Props; distrito: string; comisaria: string }
export interface Activo { pos: LL; clase: 'Cámara' | 'Puesto'; nombre: string; ubicacion: string; estado: string; distrito: string }
export interface Rec { pos: LL; indice: number; n: number; libres: number; dist: number; referencia: string }
export interface Propuesta { id: string; nombre: string; ubicacion_referencia: string; tipo: string; latitud: number; longitud: number; fecha_creacion: string; delitos_cubiertos?: number }
export interface Claves { tipo: string; modalidad: string; turno: string; fecha: string }
export type Modo = 'Híbrido' | 'Hexágonos' | 'Clústeres';
