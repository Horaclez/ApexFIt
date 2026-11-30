import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { LatLng } from '../types/domain';

// Vista inicial si aún no hay GPS (el usuario puede moverse y tocar el mapa para elegir su punto)
const DEFAULT_CENTER: LatLng = { lat: -33.4489, lng: -70.6693 };

interface Props {
  /** Posición actual (punto azul). */
  position: LatLng | null;
  /** Ruta planificada (línea verde). */
  route: LatLng[];
  /** Puntos marcados (numerados). */
  markers: LatLng[];
  /** Recorrido real en vivo (línea celeste). */
  track: LatLng[];
  /** Cambia este número para re-encuadrar el mapa sobre la ruta. */
  fitKey: number;
  followPosition: boolean;
  onMapClick?: (p: LatLng) => void;
  heightClass?: string;
}

const toLatLng = (p: LatLng): L.LatLngTuple => [p.lat, p.lng];

export function MapView({
  position,
  route,
  markers,
  track,
  fitKey,
  followPosition,
  onMapClick,
  heightClass = 'h-72 md:h-96',
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const routeLayerRef = useRef<L.Polyline | null>(null);
  const trackLayerRef = useRef<L.Polyline | null>(null);
  const markerLayerRef = useRef<L.LayerGroup | null>(null);
  const positionLayerRef = useRef<L.CircleMarker | null>(null);
  const clickRef = useRef(onMapClick);
  const routeRef = useRef(route);

  clickRef.current = onMapClick;
  routeRef.current = route;

  // Crear el mapa una sola vez
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, { zoomControl: true, attributionControl: true }).setView(
      toLatLng(DEFAULT_CENTER),
      13
    );
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap',
      className: 'apex-tiles',
    }).addTo(map);

    markerLayerRef.current = L.layerGroup().addTo(map);
    map.on('click', (e: L.LeafletMouseEvent) => {
      clickRef.current?.({ lat: e.latlng.lat, lng: e.latlng.lng });
    });
    mapRef.current = map;

    // Leaflet necesita recalcular su tamaño cuando el contenedor cambia (pestañas, rotación)
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(el);

    return () => {
      observer.disconnect();
      map.remove();
      mapRef.current = null;
      routeLayerRef.current = null;
      trackLayerRef.current = null;
      markerLayerRef.current = null;
      positionLayerRef.current = null;
    };
  }, []);

  // Ruta planificada
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    routeLayerRef.current?.remove();
    routeLayerRef.current = null;
    if (route.length > 1) {
      routeLayerRef.current = L.polyline(route.map(toLatLng), {
        color: '#34d399',
        weight: 5,
        opacity: 0.9,
      }).addTo(map);
    }
  }, [route]);

  // Recorrido en vivo
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    trackLayerRef.current?.remove();
    trackLayerRef.current = null;
    if (track.length > 1) {
      trackLayerRef.current = L.polyline(track.map(toLatLng), {
        color: '#38bdf8',
        weight: 6,
        opacity: 0.95,
      }).addTo(map);
    }
  }, [track]);

  // Puntos numerados
  useEffect(() => {
    const group = markerLayerRef.current;
    if (!group) return;
    group.clearLayers();
    markers.forEach((p, i) => {
      L.marker(toLatLng(p), {
        icon: L.divIcon({
          className: 'apex-wp',
          html: `<span>${i + 1}</span>`,
          iconSize: [24, 24],
          iconAnchor: [12, 12],
        }),
        interactive: false,
      }).addTo(group);
    });
  }, [markers]);

  // Posición actual
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    positionLayerRef.current?.remove();
    positionLayerRef.current = null;
    if (position) {
      positionLayerRef.current = L.circleMarker(toLatLng(position), {
        radius: 8,
        color: '#ffffff',
        weight: 3,
        fillColor: '#0ea5e9',
        fillOpacity: 1,
      }).addTo(map);
      if (followPosition) map.panTo(toLatLng(position), { animate: true });
    }
  }, [position, followPosition]);

  // Encuadrar la ruta o la posición cuando se pide
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const pts = routeRef.current;
    if (pts.length > 1) {
      map.fitBounds(L.latLngBounds(pts.map(toLatLng)), { padding: [28, 28], maxZoom: 17 });
    }
  }, [fitKey]);

  // Primera vez que llega el GPS: centrar ahí
  const centeredRef = useRef(false);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !position || centeredRef.current) return;
    centeredRef.current = true;
    map.setView(toLatLng(position), 15);
  }, [position]);

  return (
    <div
      ref={containerRef}
      className={`w-full ${heightClass} rounded-xl overflow-hidden border border-zinc-800 bg-zinc-900`}
      role="application"
      aria-label="Mapa de rutas"
    />
  );
}
