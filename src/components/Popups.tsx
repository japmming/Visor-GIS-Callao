import { useState, type ReactNode } from 'react';
import { useMap } from 'react-leaflet';
import { Copy, Crosshair } from 'lucide-react';
import type { Claves, Delito, LL } from '../types';

interface TarjetaProps {
  badge: string;
  color: string;
  titulo: string;
  datos: [string, ReactNode][];
  pos: LL;
  children?: ReactNode;
}

export function Tarjeta({ badge, color, titulo, datos, pos, children }: TarjetaProps) {
  const map = useMap();
  const [copiado, setCopiado] = useState(false);
  const coordenadas = `${pos[0].toFixed(6)}, ${pos[1].toFixed(6)}`;

  const copiar = async () => {
    try {
      await navigator.clipboard?.writeText(coordenadas);
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 1200);
    } catch {
      // Clipboard no disponible: se ignora sin romper la UI.
    }
  };

  return (
    <div className="tarjeta">
      <span className="badge" style={{ background: color }}>{badge}</span>
      <h3 className="tarjeta-titulo">{titulo}</h3>
      <dl className="tarjeta-datos">
        {[...datos, ['Coordenadas', coordenadas] as [string, ReactNode]].map(([k, v]) => (
          <div key={k} className="tarjeta-dato">
            <dt>{k}</dt>
            <dd>{v || 'Sin dato'}</dd>
          </div>
        ))}
      </dl>
      {children}
      <div className="tarjeta-acciones">
        <button type="button" className="btn btn-sm" onClick={copiar}>
          <Copy size={13} aria-hidden="true" /> {copiado ? 'Copiado' : 'Copiar coord.'}
        </button>
        <button type="button" className="btn btn-sm" onClick={() => map.flyTo(pos, 17)}>
          <Crosshair size={13} aria-hidden="true" /> Centrar
        </button>
      </div>
    </div>
  );
}

interface DelitoPopupProps {
  grupo: Delito[];
  claves: Claves;
  cobertura: (p: LL) => ReactNode;
}

function valorCampo(delito: Delito, clave: string): string {
  const valor = delito.props[clave];
  if (valor === null || valor === undefined) return '';
  return String(valor);
}

export function DelitoPopup({ grupo, claves, cobertura }: DelitoPopupProps) {
  const [indice, setIndice] = useState(0);
  const actual = grupo[Math.min(indice, grupo.length - 1)];

  const fecha = valorCampo(actual, claves.fecha).replace('T', ' ').slice(0, 16);
  const tipo = valorCampo(actual, claves.tipo) || 'Delito';
  const modalidad = valorCampo(actual, claves.modalidad) || 'Sin modalidad';

  return (
    <Tarjeta
      badge={tipo}
      color="#b91c1c"
      titulo={modalidad}
      pos={actual.pos}
      datos={[
        ['Fecha y hora', fecha || 'Sin dato'],
        ['Turno', valorCampo(actual, claves.turno)],
        ['Distrito', actual.distrito],
        ['Comisaría', actual.comisaria],
        ['Cobertura', cobertura(actual.pos)],
      ]}
    >
      {grupo.length > 1 && (
        <div className="tarjeta-paginacion">
          <button type="button" className="btn btn-sm" onClick={() => setIndice((i) => (i - 1 + grupo.length) % grupo.length)}>
            Anterior
          </button>
          <span>{indice + 1} de {grupo.length} en este punto</span>
          <button type="button" className="btn btn-sm" onClick={() => setIndice((i) => (i + 1) % grupo.length)}>
            Siguiente
          </button>
        </div>
      )}
      <details className="tarjeta-detalle">
        <summary>Ver todos los campos</summary>
        <dl className="tarjeta-datos">
          {Object.keys(actual.props).map((k) => (
            <div key={k} className="tarjeta-dato">
              <dt>{k}</dt>
              <dd>{valorCampo(actual, k) || 'Sin dato'}</dd>
            </div>
          ))}
        </dl>
      </details>
    </Tarjeta>
  );
}
