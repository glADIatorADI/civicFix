"use client";
// A thin wrapper around Leaflet + OpenStreetMap tiles (free, no API key).
import { useEffect, useRef } from "react";
import type * as Leaflet from "leaflet";

export interface MapMarker {
  lat: number;
  lon: number;
  color?: string;
  popup?: string;
}

interface Props {
  center?: { lat: number; lon: number } | null;
  zoom?: number;
  markers?: MapMarker[];
  /** If set, the map shows one draggable pin and reports where the user moves it. */
  pickable?: { value: { lat: number; lon: number } | null; onChange: (p: { lat: number; lon: number }) => void };
  className?: string;
}

const INDIA = { lat: 20.59, lon: 78.96 };

const dot = (L: typeof Leaflet, color = "#0b8a5b", size = 18) =>
  L.divIcon({
    className: "",
    html: `<span style="display:block;width:${size}px;height:${size}px;border-radius:50%;background:${color};border:3px solid white;box-shadow:0 1px 4px rgba(0,0,0,.4)"></span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);

export function MapView({ center, zoom = 16, markers = [], pickable, className = "h-56" }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<Leaflet.Map | null>(null);
  const L = useRef<typeof Leaflet | null>(null);
  const layer = useRef<Leaflet.LayerGroup | null>(null);
  const pin = useRef<Leaflet.Marker | null>(null);
  const onChange = useRef(pickable?.onChange);
  useEffect(() => {
    onChange.current = pickable?.onChange;
  });

  // Create the map once.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const lib = (await import("leaflet")).default;
      if (cancelled || !el.current || map.current) return;
      L.current = lib;
      const start = center ?? pickable?.value ?? (markers[0] ? { lat: markers[0].lat, lon: markers[0].lon } : INDIA);
      const m = lib.map(el.current, { zoomControl: true, attributionControl: true }).setView([start.lat, start.lon], center || pickable?.value || markers.length ? zoom : 4);
      lib.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(m);
      layer.current = lib.layerGroup().addTo(m);
      if (pickable) {
        m.on("click", (e: Leaflet.LeafletMouseEvent) => onChange.current?.({ lat: +e.latlng.lat.toFixed(6), lon: +e.latlng.lng.toFixed(6) }));
      }
      map.current = m;
      m.fire("civicfix:ready");
    })();
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
      pin.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep markers in sync.
  useEffect(() => {
    const sync = () => {
      const lib = L.current;
      if (!lib || !layer.current) return;
      layer.current.clearLayers();
      for (const mk of markers) {
        const m = lib.marker([mk.lat, mk.lon], { icon: dot(lib, mk.color) });
        if (mk.popup) m.bindPopup(escapeHtml(mk.popup));
        m.addTo(layer.current);
      }
      if (markers.length > 1 && map.current && !center) {
        map.current.fitBounds(lib.latLngBounds(markers.map((m) => [m.lat, m.lon])), { padding: [30, 30], maxZoom: 16 });
      }
    };
    if (map.current) sync();
    else {
      const t = setInterval(() => map.current && (sync(), clearInterval(t)), 100);
      return () => clearInterval(t);
    }
  }, [markers, center]);

  // Keep the draggable pin in sync.
  const value = pickable?.value;
  useEffect(() => {
    const apply = () => {
      const lib = L.current;
      const m = map.current;
      if (!lib || !m || !pickable) return;
      if (!value) return;
      if (!pin.current) {
        pin.current = lib.marker([value.lat, value.lon], { draggable: true, icon: dot(lib, "#e11d48", 24) }).addTo(m);
        pin.current.on("dragend", () => {
          const p = pin.current!.getLatLng();
          onChange.current?.({ lat: +p.lat.toFixed(6), lon: +p.lng.toFixed(6) });
        });
      } else {
        pin.current.setLatLng([value.lat, value.lon]);
      }
      m.setView([value.lat, value.lon], Math.max(m.getZoom(), 16));
    };
    if (map.current) apply();
    else {
      const t = setInterval(() => map.current && (apply(), clearInterval(t)), 100);
      return () => clearInterval(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value?.lat, value?.lon]);

  return <div ref={el} className={`w-full overflow-hidden rounded-xl ring-1 ring-black/10 ${className}`} />;
}
