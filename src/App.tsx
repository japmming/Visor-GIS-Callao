import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import Mapa from './components/MapContainer';
import Sidebar, { type FiltroUI } from './components/Sidebar';
import { activosDe, cargarDelitos, claves, indice, masCercano, metros, recomendar, RADIO_COBERTURA } from './services/spatialEngine';
import { cargarCapasBase } from './services/data';
import { leerPropuestas, guardarPropuestas } from './services/storage';
import { MAPA_ZOOM_ENFOQUE, RADIO_COBERTURA_M } from './config';
import { MODOS_VISUALIZACION, VISIBILIDAD_INICIAL } from './constants/labels';
import type { Activo, CapasBase, CapaGeoJSON, CapaKey, Delito, FiltrosDelito, LL, ModoVisualizacion, Propuesta, Rec, VisibilidadCapas } from './types';

const FILTROS_INICIALES: FiltrosDelito = { distrito: '', tipo: '', modalidad: '', turno: '' };

function crearIdPropuesta(propuestas: Propuesta[]): string {
  const max = propuestas.reduce((acc, p) => {
    const n = Number(p.id.split('-')[1]);
    return Number.isFinite(n) ? Math.max(acc, n) : acc;
  }, 0);
  return `PROP-${String(max + 1).padStart(3, '0')}`;
}

function porcentaje(parte: number, total: number): string {
  if (!total) return '0%';
  return `${((100 * parte) / total).toFixed(1)}%`;
}

function contarPorClase(activos: Activo[], clase: Activo['clase']): number {
  return activos.filter((a) => a.clase === clase).length;
}

function formatRefPropuesta(pos: LL, activos: Activo[]): string {
  const { d, a } = masCercano(pos, activos);
  if (!a) return 'Sin referencia cercana';
  return `A ${Math.round(d)} m de ${a.ubicacion || a.nombre || 'activo existente'}`;
}

function dentroDeDistrito(feature: CapaGeoJSON['features'][number]): L.LatLngBoundsExpression {
  return L.geoJSON(feature as unknown as GeoJSON.GeoJsonObject).getBounds();
}

export default function App() {
  const [capasRaw, setCapasRaw] = useState<CapaGeoJSON[] | null>(null);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(true);
  const [visibilidad, setVisibilidad] = useState<VisibilidadCapas>(VISIBILIDAD_INICIAL);
  const [modo, setModo] = useState<ModoVisualizacion>('Híbrido');
  const [filtros, setFiltros] = useState<FiltrosDelito>(FILTROS_INICIALES);
  const [propuestas, setPropuestas] = useState<Propuesta[]>(leerPropuestas);
  const [agregando, setAgregando] = useState(false);
  const [panelAbierto, setPanelAbierto] = useState(() => window.innerWidth > 700);
  const mapaRef = useRef<L.Map>(null);

  useEffect(() => {
    let activo = true;
    setCargando(true);
    cargarCapasBase()
      .then((data) => {
        if (!activo) return;
        setCapasRaw(data);
        setError('');
      })
      .catch((e: unknown) => {
        if (!activo) return;
        const mensaje = e instanceof Error ? e.message : 'No se pudieron cargar las capas.';
        setError(mensaje);
      })
      .finally(() => {
        if (activo) setCargando(false);
      });
    return () => {
      activo = false;
    };
  }, []);

  const base = useMemo(() => {
    if (!capasRaw) return null;
    const [departamento, distritos, camaras, puestos, comisarias, delitos] = capasRaw;
    const activos = activosDe(camaras, puestos);
    const clavesDelito = claves(delitos);
    const delitosCargados = cargarDelitos(delitos, distritos, comisarias);
    return {
      capas: { departamento, distritos, comisarias } as CapasBase,
      activos,
      claves: clavesDelito,
      delitos: delitosCargados,
      totalBruto: delitos.features.length,
      distritosGeo: distritos,
    };
  }, [capasRaw]);

  const delitosFiltrados = useMemo(() => {
    if (!base) return [] as Delito[];
    return base.delitos.filter((d) => {
      if (filtros.distrito && d.distrito !== filtros.distrito) return false;
      if (filtros.tipo && String(d.props[base.claves.tipo]) !== filtros.tipo) return false;
      if (filtros.modalidad && String(d.props[base.claves.modalidad]) !== filtros.modalidad) return false;
      if (filtros.turno && String(d.props[base.claves.turno]) !== filtros.turno) return false;
      return true;
    });
  }, [base, filtros]);

  const puntosPropuestos = useMemo(() => propuestas.map((p) => [p.latitud, p.longitud] as LL), [propuestas]);

  const recomendaciones = useMemo(() => {
    if (!base) return [] as Rec[];
    return recomendar(delitosFiltrados, base.activos, puntosPropuestos, base.distritosGeo);
  }, [base, delitosFiltrados, puntosPropuestos]);

  const ciegos = useMemo(() => {
    if (!base) return [] as Delito[];
    const cubre = indice(base.activos);
    return delitosFiltrados.filter((d) => !cubre(d.pos, RADIO_COBERTURA).length);
  }, [base, delitosFiltrados]);

  const propuestasConCobertura = useMemo(() => {
    return propuestas.map((p) => ({
      ...p,
      delitos_cubiertos: delitosFiltrados.filter((d) => metros(d.pos, [p.latitud, p.longitud]) <= RADIO_COBERTURA_M).length,
    }));
  }, [propuestas, delitosFiltrados]);

  useEffect(() => {
    guardarPropuestas(propuestas);
  }, [propuestas]);

  if (cargando || !base) {
    return (
      <div className="estado-app" role="status" aria-live="polite">
        <div className="estado-card">
          <div className="estado-spinner" aria-hidden="true" />
          <p className="estado-titulo">Cargando visor GIS</p>
          <p className="estado-texto">Procesando capas del Callao…</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="estado-app">
        <div className="estado-card estado-card-error">
          <p className="estado-titulo">No se pudo iniciar el visor</p>
          <p className="estado-texto">{error}</p>
          <button className="btn primario" onClick={() => window.location.reload()}>Reintentar</button>
        </div>
      </div>
    );
  }

  const totalDelitos = delitosFiltrados.length;
  const cubiertos = totalDelitos - ciegos.length;
  const ganadosPorPropuestas = ciegos.filter((d) => puntosPropuestos.some((p) => metros(p, d.pos) <= RADIO_COBERTURA_M)).length;
  const ciegosPersistentes = ciegos.length - ganadosPorPropuestas;

  const agregarPropuesta = (pos: LL, referencia?: string) => {
    const id = crearIdPropuesta(propuestas);
    const ubicacion = referencia ?? formatRefPropuesta(pos, base.activos);
    const nueva: Propuesta = {
      id,
      nombre: id,
      tipo: 'Domo 360°',
      latitud: pos[0],
      longitud: pos[1],
      fecha_creacion: new Date().toISOString(),
      ubicacion_referencia: ubicacion,
    };
    setPropuestas((prev) => [...prev, nueva]);
    setAgregando(false);
    setVisibilidad((prev) => ({ ...prev, propuestas: true }));
    mapaRef.current?.closePopup();
  };

  const moverPropuesta = (id: string, pos: LL) => {
    setPropuestas((prev) =>
      prev.map((p) =>
        p.id === id
          ? { ...p, latitud: pos[0], longitud: pos[1], ubicacion_referencia: formatRefPropuesta(pos, base.activos) }
          : p,
      ),
    );
  };

  const borrarPropuesta = (id: string) => {
    setPropuestas((prev) => prev.filter((p) => p.id !== id));
  };

  const limpiarPropuestas = () => {
    if (!propuestas.length) return;
    const ok = window.confirm('¿Eliminar todas las propuestas? Esta acción no se puede deshacer.');
    if (ok) setPropuestas([]);
  };

  const alternarCapa = (key: CapaKey) => {
    setVisibilidad((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const cambiarFiltro = (campo: keyof FiltrosDelito, valor: string) => {
    setFiltros((prev) => ({ ...prev, [campo]: valor }));
    if (campo === 'distrito' && valor) {
      const feature = base.distritosGeo.features.find((f) => String(f.properties?.nombdist ?? '') === valor);
      if (feature) mapaRef.current?.flyToBounds(dentroDeDistrito(feature));
    }
  };

  const filtrosUI: FiltroUI[] = [
    {
      etiqueta: 'Distrito',
      valor: filtros.distrito,
      opciones: [...new Set(base.delitos.map((d) => d.distrito))].sort(),
      cambiar: (v) => cambiarFiltro('distrito', v),
    },
    {
      etiqueta: 'Tipo de delito',
      valor: filtros.tipo,
      opciones: [...new Set(base.delitos.map((d) => String(d.props[base.claves.tipo] ?? '')))].filter(Boolean).sort(),
      cambiar: (v) => cambiarFiltro('tipo', v),
    },
    {
      etiqueta: 'Modalidad',
      valor: filtros.modalidad,
      opciones: [...new Set(base.delitos.map((d) => String(d.props[base.claves.modalidad] ?? '')))].filter(Boolean).sort(),
      cambiar: (v) => cambiarFiltro('modalidad', v),
    },
    {
      etiqueta: 'Turno',
      valor: filtros.turno,
      opciones: [...new Set(base.delitos.map((d) => String(d.props[base.claves.turno] ?? '')))].filter(Boolean).sort(),
      cambiar: (v) => cambiarFiltro('turno', v),
    },
  ];

  const irARecomendacion = (r: Rec) => {
    mapaRef.current?.flyTo(r.pos, MAPA_ZOOM_ENFOQUE);
    setVisibilidad((prev) => ({ ...prev, recomendaciones: true }));
  };

  const kpis: [string, string | number][] = [
    ['Delitos en vista', totalDelitos],
    ['Cubiertos a 100 m', porcentaje(cubiertos, totalDelitos)],
    ['En punto ciego', porcentaje(ciegosPersistentes, totalDelitos)],
    ['Puntos ciegos cubiertos por propuestas', ganadosPorPropuestas],
    ['Cámaras existentes', contarPorClase(base.activos, 'Cámara')],
    ['Cámaras propuestas', propuestas.length],
  ];

  const conteosCapas: Record<CapaKey, number | string> = {
    delitos: totalDelitos,
    camaras: contarPorClase(base.activos, 'Cámara'),
    puestos: contarPorClase(base.activos, 'Puesto'),
    comisarias: base.capas.comisarias.features.length,
    recomendaciones: recomendaciones.length,
    propuestas: propuestas.length,
    radios: '',
    distritos: base.capas.distritos.features.length,
    departamental: 1,
  };

  return (
    <div className={agregando ? 'app agregando' : 'app'}>
      <header className="topbar">
        <button
          type="button"
          className="btn btn-icon"
          aria-label={panelAbierto ? 'Ocultar panel' : 'Mostrar panel'}
          aria-expanded={panelAbierto}
          aria-controls="panel-lateral"
          onClick={() => setPanelAbierto((v) => !v)}
        >
          {panelAbierto ? '◀' : '☰'}
        </button>
        <div className="topbar-titulo">
          <p className="topbar-kicker">Callao · Análisis territorial</p>
          <h1>Seguridad ciudadana del Callao</h1>
        </div>
        <div className="topbar-acciones">
          <span className="chip-contexto">{totalDelitos.toLocaleString('es-PE')} delitos en vista</span>
          <button type="button" className={agregando ? 'btn' : 'btn primario'} onClick={() => setAgregando((v) => !v)}>
            {agregando ? 'Cancelar ubicación' : '+ Agregar cámara'}
          </button>
        </div>
      </header>

      <main>
        <Sidebar
          abierto={panelAbierto}
          modo={modo}
          modos={MODOS_VISUALIZACION}
          setModo={setModo}
          filtros={filtrosUI}
          ver={visibilidad}
          alternar={alternarCapa}
          recs={recomendaciones}
          propuestas={propuestasConCobertura}
          ir={irARecomendacion}
          limpiar={limpiarPropuestas}
          kpis={kpis}
          conteosCapas={conteosCapas}
        />

        <div className="mapa">
          {agregando && (
            <div className="banner" role="status" aria-live="polite">
              <strong>Modo ubicación activo.</strong> Haz clic en el mapa para colocar una cámara propuesta.
            </div>
          )}
          <Mapa
            mapa={mapaRef}
            capas={base.capas}
            ver={visibilidad}
            modo={modo}
            delitos={delitosFiltrados}
            claves={base.claves}
            activos={base.activos}
            recs={recomendaciones}
            propuestas={propuestasConCobertura}
            agregando={agregando}
            agregar={agregarPropuesta}
            mover={moverPropuesta}
            borrar={borrarPropuesta}
          />
          <div className="leyenda" aria-label="Leyenda del mapa">
            <p className="leyenda-titulo">Leyenda</p>
            <ul>
              <li><span className="dot dot-violeta" /> Violencia</li>
              <li><span className="dot dot-naranja" /> Patrimonio</li>
              <li><span className="dot dot-gris" /> Otros delitos</li>
              <li><span className="dot dot-azul" /> Cobertura existente</li>
              <li><span className="dot dot-verde" /> Propuesta</li>
            </ul>
            <p className="leyenda-nota">
              Burbujas: prioridad 0–100. {base.totalBruto - base.delitos.length} registros fuera de los distritos no se muestran.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
