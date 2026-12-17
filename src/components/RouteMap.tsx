import { useEffect, useMemo, useState } from "react";
import { MapContainer, TileLayer, Marker, Polyline, Popup } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Building2, MapPin, Loader2, AlertCircle, Truck } from "lucide-react";
import { ORIGIN_HUB, getHubsForState, type Hub } from "@/data/logisticsHubs";

const ORIGIN: [number, number] = ORIGIN_HUB.coords;
const ORIGIN_LABEL = `${ORIGIN_HUB.city}/${ORIGIN_HUB.state} — Centro de Distribuição`;

const makeIcon = (color: string, label: string) =>
  L.divIcon({
    className: "",
    html: `<div style="
      background:${color};
      width:34px;height:34px;border-radius:50% 50% 50% 0;
      transform:rotate(-45deg);
      border:3px solid #fff;
      box-shadow:0 4px 10px rgba(0,0,0,.25);
      display:flex;align-items:center;justify-content:center;
      color:#fff;font-weight:800;font-size:12px;">
        <span style="transform:rotate(45deg)">${label}</span>
      </div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 32],
    popupAnchor: [0, -28],
  });

const hubIcon = L.divIcon({
  className: "",
  html: `<div style="
    background:hsl(35 78% 55%);
    width:18px;height:18px;border-radius:50%;
    border:3px solid #fff;
    box-shadow:0 2px 6px rgba(0,0,0,.25);"></div>`,
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

const truckIcon = L.divIcon({
  className: "",
  html: `<div style="
    background:hsl(335 78% 52%);
    width:30px;height:30px;border-radius:50%;
    border:3px solid #fff;
    box-shadow:0 4px 12px rgba(0,0,0,.35);
    display:flex;align-items:center;justify-content:center;
    color:#fff;font-size:14px;">🚚</div>`,
  iconSize: [30, 30],
  iconAnchor: [15, 15],
});

const originIcon = makeIcon("hsl(270 45% 42%)", "A");
const destIcon = makeIcon("hsl(335 78% 52%)", "B");

interface Props {
  address: {
    street: string;
    number: string;
    neighborhood: string;
    city: string;
    state: string;
    cep: string;
  };
  /**
   * Índice da última parada já alcançada pela encomenda.
   * 0 = origem (Florianópolis), 1..hubs.length = hub intermediário,
   * hubs.length + 1 = cidade de destino (caminhão deixa de ser exibido).
   * O caminhão "salta" de parada em parada — nunca interpola no meio do trajeto.
   */
  stopIndex?: number;
}


type LatLng = [number, number];

const buildAddressQuery = (a: Props["address"]) =>
  [`${a.street}, ${a.number}`, a.neighborhood, `${a.city} - ${a.state}`, a.cep, "Brasil"]
    .filter(Boolean)
    .join(", ");

const buildCityQuery = (a: Props["address"]) =>
  [`${a.city} - ${a.state}`, a.cep, "Brasil"].filter(Boolean).join(", ");

const MAP_TIMEOUT_MS = 8000;

async function geocode(query: string): Promise<LatLng | null> {
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=br&q=${encodeURIComponent(query)}`;
    // Sem limite de tempo, uma rede móvel lenta deixaria o mapa carregando para sempre.
    const res = await fetch(url, { headers: { "Accept-Language": "pt-BR" }, signal: AbortSignal.timeout(MAP_TIMEOUT_MS) });
    if (!res.ok) return null;
    const data = (await res.json()) as Array<{ lat: string; lon: string }>;
    if (!data?.length) return null;
    return [parseFloat(data[0].lat), parseFloat(data[0].lon)];
  } catch { return null; }
}

async function fetchRoute(waypoints: LatLng[]): Promise<{ coords: LatLng[]; km: number; min: number } | null> {
  try {
    const coordsStr = waypoints.map(([lat, lng]) => `${lng},${lat}`).join(";");
    const url = `https://router.project-osrm.org/route/v1/driving/${coordsStr}?overview=full&geometries=geojson`;
    const res = await fetch(url, { signal: AbortSignal.timeout(MAP_TIMEOUT_MS) });
    if (!res.ok) return null;
    const data = await res.json();
    const r = data?.routes?.[0];
    const coords = r?.geometry?.coordinates as [number, number][] | undefined;
    if (!coords?.length) return null;
    return {
      coords: coords.map(([lon, lat]) => [lat, lon] as LatLng),
      km: Math.round(r.distance / 1000),
      min: Math.round(r.duration / 60),
    };
  } catch { return null; }
}

const RouteMap = ({ address, stopIndex = 0 }: Props) => {
  const [destination, setDestination] = useState<LatLng | null>(null);
  const [route, setRoute] = useState<LatLng[] | null>(null);
  const [status, setStatus] = useState<"loading" | "ok" | "approx" | "schematic" | "failed">("loading");
  const [info, setInfo] = useState<{ km?: number; min?: number }>({});

  const hubs: Hub[] = useMemo(() => getHubsForState(address.state), [address.state]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setStatus("loading");
      setRoute(null); setInfo({});
      let coords = await geocode(buildAddressQuery(address));
      let approximate = false;
      if (!coords) {
        coords = await geocode(buildCityQuery(address));
        approximate = true;
      }
      if (cancelled) return;
      if (!coords) { setStatus("failed"); return; }
      setDestination(coords);

      // Route through ORIGIN -> hubs -> destination
      const waypoints: LatLng[] = [ORIGIN, ...hubs.map((h) => h.coords), coords];
      const routed = await fetchRoute(waypoints);
      if (cancelled) return;

      if (routed) {
        setRoute(routed.coords);
        setInfo({ km: routed.km, min: routed.min });
      } else {
        setRoute(waypoints); // fallback straight lines
      }
      setStatus(!routed ? "schematic" : approximate ? "approx" : "ok");
    })();
    return () => { cancelled = true; };
  }, [address.street, address.number, address.neighborhood, address.city, address.state, address.cep, hubs]);

  if (status === "loading") {
    return (
      <div className="h-72 flex flex-col items-center justify-center gap-2 bg-surface-warm border-t border-ink/10">
        <Loader2 className="h-6 w-6 animate-spin text-terracotta" />
        <p className="text-xs text-stone">Carregando trajeto planejado…</p>
      </div>
    );
  }

  if (status === "failed" || !destination || !route) {
    return (
      <div className="border-t border-ink/10 bg-gradient-to-br from-moss-soft via-honey-soft to-terracotta-soft p-6">
        <div className="flex items-start gap-2 text-xs text-stone mb-4">
          <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0 text-honey" />
          <p>Não foi possível carregar o mapa interativo agora. Mostrando trajeto resumido.</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex flex-col items-center text-center">
            <div className="h-10 w-10 rounded-full bg-moss text-primary-foreground flex items-center justify-center shadow-paper">
              <Building2 className="h-5 w-5" />
            </div>
            <p className="text-[10px] font-bold text-ink mt-1">{ORIGIN_HUB.city}/{ORIGIN_HUB.state}</p>
          </div>
          <div className="flex-1 border-t-2 border-dashed border-terracotta/60 relative h-1">
            <span className="absolute -top-2 left-1/2 -translate-x-1/2 text-[10px] font-bold bg-card px-2 rounded text-terracotta">em trânsito</span>
          </div>
          <div className="flex flex-col items-center text-center">
            <div className="h-10 w-10 rounded-full bg-terracotta text-primary-foreground flex items-center justify-center shadow-paper">
              <MapPin className="h-5 w-5" />
            </div>
            <p className="text-[10px] font-bold text-ink mt-1">{address.city}/{address.state}</p>
          </div>
        </div>
      </div>
    );
  }

  const allPoints: LatLng[] = [ORIGIN, ...hubs.map((h) => h.coords), destination];
  const bounds = L.latLngBounds(allPoints);
  // O caminhão fica sempre exatamente sobre uma parada real (origem/hub), nunca no meio.
  const lastStop = allPoints.length - 1;
  const safeStop = Math.max(0, Math.min(lastStop, Math.floor(stopIndex)));
  const truckPos = allPoints[safeStop];
  const truckLabel =
    safeStop === 0
      ? `${ORIGIN_HUB.city}/${ORIGIN_HUB.state} · aguardando transferência`
      : `Centro de distribuição · ${hubs[safeStop - 1]?.city ?? address.city}/${hubs[safeStop - 1]?.state ?? address.state}`;

  return (
    <div className="relative">
      <MapContainer
        bounds={bounds}
        boundsOptions={{ padding: [40, 40] }}
        scrollWheelZoom={false}
        style={{ height: "360px", width: "100%" }}
      >
        <TileLayer
          attribution='&copy; <a href="https://osm.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <Polyline
          positions={route}
          pathOptions={{ color: "hsl(335, 78%, 52%)", weight: 4, opacity: 0.85, dashArray: "8 8" }}
        />
        <Marker position={ORIGIN} icon={originIcon}>
          <Popup>{ORIGIN_LABEL}</Popup>
        </Marker>
        {hubs.map((h) => (
          <Marker key={`${h.city}-${h.state}`} position={h.coords} icon={hubIcon}>
            <Popup>
              <strong>Centro de distribuição</strong>
              <br />
              {h.city}/{h.state}
            </Popup>
          </Marker>
        ))}
        {safeStop < lastStop && (
          <Marker position={truckPos} icon={truckIcon}>
            <Popup>Parada prevista no cronograma<br />{truckLabel}</Popup>
          </Marker>
        )}
        <Marker position={destination} icon={destIcon}>
          <Popup>
            <strong>Destino</strong>
            <br />
            {address.street}, {address.number}
            <br />
            {address.neighborhood}, {address.city}/{address.state}
          </Popup>
        </Marker>
      </MapContainer>

      <div className="absolute bottom-3 left-3 right-3 z-[400] flex flex-wrap items-center gap-2 pointer-events-none">
        {info.km && (
          <span className="px-2.5 py-1 rounded-full bg-card/95 border border-ink/15 shadow-soft text-[11px] font-bold text-ink">
            {info.km.toLocaleString("pt-BR")} km · {hubs.length > 0 ? `${hubs.length + 1} paradas` : "rota direta"}
          </span>
        )}
        {(status === "approx" || status === "schematic") && (
          <span className="px-2.5 py-1 rounded-full bg-honey-soft border border-honey/40 shadow-soft text-[10px] font-bold text-ink">
            {status === "schematic" ? "Trajeto resumido — não usar para navegação" : "Localização aproximada da cidade"}
          </span>
        )}
      </div>
    </div>
  );
};

export default RouteMap;
