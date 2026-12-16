// Default regional planning stops, not carrier scans or warehouse coordinates.
// Coordinates identify city centers; the owner uses this as a planned itinerary.

export interface Hub {
  city: string;
  state: string;
  coords: [number, number]; // [lat, lng]
}

// Florianópolis is the origin and is not listed here.
const HUBS: Record<string, Hub> = {
  SJO: { city: "São José", state: "SC", coords: [-27.6136, -48.6366] },
  SJP: { city: "São José dos Pinhais", state: "PR", coords: [-25.5313, -49.2031] },
  // South
  CWB: { city: "Curitiba", state: "PR", coords: [-25.4284, -49.2733] },
  POA: { city: "Porto Alegre", state: "RS", coords: [-30.0346, -51.2177] },
  // Southeast
  SAO: { city: "São Paulo", state: "SP", coords: [-23.5505, -46.6333] },
  CPS: { city: "Campinas", state: "SP", coords: [-22.9099, -47.0626] },
  RJO: { city: "Rio de Janeiro", state: "RJ", coords: [-22.9068, -43.1729] },
  BHZ: { city: "Belo Horizonte", state: "MG", coords: [-19.9167, -43.9345] },
  VIX: { city: "Vitória", state: "ES", coords: [-20.3155, -40.3128] },
  // Center-west
  BSB: { city: "Brasília", state: "DF", coords: [-15.7942, -47.8822] },
  GYN: { city: "Goiânia", state: "GO", coords: [-16.6869, -49.2648] },
  CGB: { city: "Cuiabá", state: "MT", coords: [-15.6014, -56.0979] },
  CGR: { city: "Campo Grande", state: "MS", coords: [-20.4697, -54.6201] },
  // Northeast
  SSA: { city: "Salvador", state: "BA", coords: [-12.9777, -38.5016] },
  REC: { city: "Recife", state: "PE", coords: [-8.0476, -34.8770] },
  FOR: { city: "Fortaleza", state: "CE", coords: [-3.7172, -38.5433] },
  NAT: { city: "Natal", state: "RN", coords: [-5.7945, -35.2110] },
  JPA: { city: "João Pessoa", state: "PB", coords: [-7.1195, -34.8450] },
  MCZ: { city: "Maceió", state: "AL", coords: [-9.6498, -35.7089] },
  AJU: { city: "Aracaju", state: "SE", coords: [-10.9472, -37.0731] },
  SLZ: { city: "São Luís", state: "MA", coords: [-2.5297, -44.3028] },
  THE: { city: "Teresina", state: "PI", coords: [-5.0892, -42.8019] },
  // North
  BEL: { city: "Belém", state: "PA", coords: [-1.4558, -48.4902] },
  MAO: { city: "Manaus", state: "AM", coords: [-3.1190, -60.0217] },
  PVH: { city: "Porto Velho", state: "RO", coords: [-8.7619, -63.9039] },
  RBR: { city: "Rio Branco", state: "AC", coords: [-9.9747, -67.8243] },
  BVB: { city: "Boa Vista", state: "RR", coords: [2.8235, -60.6758] },
  MCP: { city: "Macapá", state: "AP", coords: [0.0349, -51.0694] },
  PMW: { city: "Palmas", state: "TO", coords: [-10.2491, -48.3243] },
};

// Ordered list of intermediate hubs (excluding final destination city) per destination state.
// The truck logically passes through these on the way.
const ROUTE_BY_STATE: Record<string, string[]> = {
  SC: [],
  PR: ["CWB"],
  RS: ["POA"],
  SP: ["CWB", "SAO"],
  RJ: ["CWB", "SAO", "RJO"],
  MG: ["CWB", "SAO", "BHZ"],
  ES: ["CWB", "SAO", "RJO", "VIX"],
  MS: ["CWB", "SAO", "CGR"],
  MT: ["CWB", "SAO", "CGR", "CGB"],
  GO: ["CWB", "SAO", "GYN"],
  DF: ["CWB", "SAO", "BSB"],
  TO: ["CWB", "SAO", "BSB", "PMW"],
  BA: ["CWB", "SAO", "BHZ", "SSA"],
  SE: ["CWB", "SAO", "BHZ", "SSA", "AJU"],
  AL: ["CWB", "SAO", "BHZ", "SSA", "MCZ"],
  PE: ["CWB", "SAO", "BHZ", "SSA", "REC"],
  PB: ["CWB", "SAO", "BHZ", "SSA", "REC", "JPA"],
  RN: ["CWB", "SAO", "BHZ", "SSA", "REC", "NAT"],
  CE: ["CWB", "SAO", "BHZ", "SSA", "FOR"],
  PI: ["CWB", "SAO", "BHZ", "SSA", "THE"],
  MA: ["CWB", "SAO", "BHZ", "THE", "SLZ"],
  PA: ["CWB", "SAO", "BSB", "BEL"],
  AP: ["CWB", "SAO", "BSB", "BEL", "MCP"],
  AM: ["CWB", "SAO", "BSB", "CGB", "PVH", "MAO"],
  RR: ["CWB", "SAO", "BSB", "CGB", "PVH", "MAO", "BVB"],
  RO: ["CWB", "SAO", "CGR", "CGB", "PVH"],
  AC: ["CWB", "SAO", "CGR", "CGB", "PVH", "RBR"],
};

export const ORIGIN_HUB: Hub = {
  city: "Florianópolis",
  state: "SC",
  coords: [-27.5954, -48.548],
};

export function getHubsForState(state: string): Hub[] {
  const base = ROUTE_BY_STATE[state.toUpperCase()] ?? [];
  const codes = ["SJO", ...base.flatMap(code => code === "CWB" ? ["SJP", code] : [code])];
  return codes.map((c) => HUBS[c]).filter(Boolean);
}
