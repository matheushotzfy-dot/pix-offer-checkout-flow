import kit1Asset from "@/assets/vivenpro/kit-1.webp.asset.json";
import kit2Asset from "@/assets/vivenpro/kit-2.webp.asset.json";
import kit3Asset from "@/assets/vivenpro/kit-3.webp.asset.json";
import kit5Asset from "@/assets/vivenpro/kit-5.webp.asset.json";
import printedTrioAsset from "@/assets/vivenpro/trio-floral-borboletas-coracoes.webp.asset.json";
import printedFiveAsset from "@/assets/vivenpro/kit-gatinhos-frutas.webp.asset.json";
import kitCasaSecaAsset from "@/assets/vivenpro/kit-casa-seca.webp.asset.json";
import { UMBRELLA_BUMP_ID, UMBRELLA_BUMP_CENTS, UMBRELLA_FLASH_CENTS, UMBRELLA_BUMP_COLORS, UMBRELLA5_BUMP_ID, UMBRELLA5_BUMP_CENTS, UMBRELLA5_FLASH_CENTS, UMBRELLA5_BUMP_COLORS } from "../../supabase/functions/_shared/umbrella-bump";
export * from "../../supabase/functions/_shared/umbrella-bump";
export const legacyKitImage = kitCasaSecaAsset.url;
import infograficoAsset from "@/assets/vivenpro/infografico-5cores.webp.asset.json";
import ganchoAsset from "@/assets/vivenpro/detalhe-gancho.webp.asset.json";
import confortoAsset from "@/assets/vivenpro/conforto-dia.webp.asset.json";
import mochilaAsset from "@/assets/vivenpro/mochila-gancho.webp.asset.json";
import chuvaAsset from "@/assets/vivenpro/protecao-chuva.webp.asset.json";
import corPretoAsset from "@/assets/vivenpro/cor-preto.webp.asset.json";
import corBrancoAsset from "@/assets/vivenpro/cor-branco.webp.asset.json";
import corRosaAsset from "@/assets/vivenpro/cor-rosa.webp.asset.json";
import corAzulClaroAsset from "@/assets/vivenpro/cor-azul-claro.webp.asset.json";
import corAzulEscuroAsset from "@/assets/vivenpro/cor-azul-escuro.webp.asset.json";
// Escova lingual (produto anterior): oferta DESLIGADA, imagens mantidas só
// para o código das ofertas extras continuar compilando até ser reaproveitado.
import escova1Asset from "@/assets/viviadent/escova-1.webp.asset.json";
import escova2Asset from "@/assets/viviadent/escova-2.webp.asset.json";
import escova3Asset from "@/assets/viviadent/escova-3.webp.asset.json";
import escova4Asset from "@/assets/viviadent/escova-4.webp.asset.json";
import { COLOR_IDS, COLOR_LABELS, type ColorId } from "../../supabase/functions/_shared/product-colors";
export * from "../../supabase/functions/_shared/brush-pricing";
export * from "../../supabase/functions/_shared/product-colors";
// Imagens das ofertas extras antigas: mantidas só para pedidos históricos e
// para quando os order bumps forem reativados com um produto novo.
import kitRitualImg from "@/assets/clarinha/kit-ritual.webp";
import sprayFirminhaImg from "@/assets/clarinha/spray-firminha.webp";

/** Fotos oficiais do Guarda-chuva Vivenpro + kits montados com o produto real. */
export const productImages = {
  pack1: kit1Asset.url,
  pack2: kit2Asset.url,
  pack3: kit3Asset.url,
  pack5: kit5Asset.url,
  bottle: kit1Asset.url,
  infografico: infograficoAsset.url,
  gancho: ganchoAsset.url,
  conforto: confortoAsset.url,
  mochila: mochilaAsset.url,
  chuva: chuvaAsset.url,
};

/** Foto do guarda-chuva fechado em cada cor (seletor de cores). */
export const colorImages: Record<ColorId, string> = {
  preto: corPretoAsset.url,
  branco: corBrancoAsset.url,
  "rosa-claro": corRosaAsset.url,
  "azul-claro": corAzulClaroAsset.url,
  "azul-escuro": corAzulEscuroAsset.url,
};

export const productColors = COLOR_IDS.map((id) => ({ id, label: COLOR_LABELS[id], image: colorImages[id] }));

/** Escova lingual (oferta desligada) — mantido para o código legado. */
export const brushImages: Record<number, string> = {
  1: escova1Asset.url,
  2: escova2Asset.url,
  3: escova3Asset.url,
  4: escova4Asset.url,
};
export const brushImage = (units: number) => brushImages[Math.min(4, Math.max(1, units))];

/**
 * Chave da escova como item extra + relâmpago (produto anterior). DESLIGADA:
 * o guarda-chuva não tem item extra por enquanto. Espelhada em create-order.
 */
export const BRUSH_OFFERS_ENABLED = false;
/** Preço "de" de 1 escova, para o preço riscado. */
export const BRUSH_OLD_UNIT_CENTS = 2490;

/** Vitrine de detalhes do produto (home). */
export const beforeAfterImages = [
  { src: productImages.gancho, alt: "Cabo em estilo gancho e botão de abertura automática do guarda-chuva Vivenpro" },
  { src: productImages.mochila, alt: "Guarda-chuva Vivenpro preso na mochila pelo cabo mosquetão" },
];

export const productGallery = [
  { src: productImages.pack5, alt: "Guarda-chuva dobrável Vivenpro nas 5 cores: preto, branco, rosa claro, azul claro e azul escuro" },
  { src: productImages.infografico, alt: "Guarda-chuva dobrável Vivenpro: leve, compacto e resistente" },
  { src: productImages.chuva, alt: "Guarda-chuva Vivenpro aberto na chuva" },
  { src: productImages.conforto, alt: "Mulher usando o guarda-chuva Vivenpro no dia a dia" },
  { src: productImages.gancho, alt: "Detalhes do cabo gancho e do botão automático" },
  { src: productImages.mochila, alt: "Cabo mosquetão para pendurar na mochila" },
];

export const productHighlights = [
  { emoji: "☔", label: "Impermeável" },
  { emoji: "🪝", label: "Cabo gancho" },
  { emoji: "⚡", label: "Abre no botão" },
  { emoji: "🎒", label: "Cabe na bolsa" },
];

/** Recursos do produto (seção "por que Vivenpro"). */
export interface ActiveItem {
  id: "gancho" | "automatico" | "compacto" | "estrutura";
  step: number;
  name: string;
  dose: string;
  role: string;
  claim: string;
  bullets: string[];
  image: string;
  tone: "cobalt" | "lilac" | "copper";
}

export const activeItems: ActiveItem[] = [
  { id: "gancho", step: 1, name: "Cabo gancho mosquetão", dose: "Pendura em qualquer lugar", role: "Mãos livres", claim: "O cabo em formato de mosquetão prende na mochila, na bolsa, no carrinho do mercado ou no encosto da cadeira. Chega de guarda-chuva molhado no colo.", bullets: ["Trava de segurança com mola", "Pegada firme e confortável", "Emborrachado, não escorrega"], image: productImages.mochila, tone: "cobalt" },
  { id: "automatico", step: 2, name: "Abre e fecha no botão", dose: "Um clique só", role: "Abertura automática", claim: "Um toque no botão do cabo abre o guarda-chuva na hora — perfeito para quando a chuva pega de surpresa e você está com a outra mão ocupada.", bullets: ["Botão automático no cabo", "Abertura ampla e rápida", "Varetas em metal reforçado"], image: productImages.gancho, tone: "lilac" },
];

export const howToUse = [
  { step: 1, title: "Leve preso na mochila", text: "Prenda o cabo mosquetão na alça da mochila, na bolsa ou no passador da calça." },
  { step: 2, title: "Começou a chover?", text: "Aperte o botão do cabo: o guarda-chuva abre sozinho em menos de 1 segundo." },
  { step: 3, title: "Feche e enrole", text: "Feche, sacuda a água e enrole o tecido com a tira de velcro." },
  { step: 4, title: "Pendure para secar", text: "Use o próprio gancho para pendurar e secar em qualquer lugar — sem pingar no chão." },
];

export type OfferType = "single" | "duo" | "trio" | "mega";
export interface Offer {
  id: OfferType;
  /** Quantos guarda-chuvas vêm nessa oferta (cada um com a cor escolhida). */
  quantity: number;
  title: string; subtitle?: string; kicker?: string;
  durationLabel?: string; volumeLabel?: string; badge?: string;
  badgeTone?: "cobalt" | "lilac" | "copper" | "aqua";
  priceCents: number; unitCents: number; oldPriceCents?: number; savingsVsSingleCents?: number;
  perks: string[]; highlight?: boolean; image: string; bonusImage?: string;
  bonusLabel?: string; bonusValueCents?: number; bonusDescription?: string;
}

/** Preço "de" de referência de 1 guarda-chuva. */
const OLD_UNIT_CENTS = 5990;

/**
 * Identificador da tabela de preços vigente. Vai junto de todo evento do funil
 * (`props.price_table`) para comparar conversão e ticket entre tabelas.
 */
export const PRICE_TABLE_ID = "vivenpro-2026-11-14";

/**
 * Chave única dos order bumps (unidade extra, kit, oferta relâmpago e pós-venda).
 * Desligados enquanto o dono decide o que entra no lugar — o código continua
 * pronto: basta trocar o conteúdo abaixo e voltar esta chave para `true`
 * (aqui e em `ORDER_BUMPS_ENABLED` de supabase/functions/create-order).
 */
export const ORDER_BUMPS_ENABLED = false;

/**
 * Kit Casa Seca (order bump R$ 29,99 + relâmpago R$ 19,99) — LIGADO sozinho,
 * sem religar os outros bumps. Quem marca o kit não vê a relâmpago; quem não
 * marca vê. Espelhado em `KIT_BUMP_ENABLED` de supabase/functions/create-order.
 */
export const KIT_BUMP_ENABLED = true;

/** Order bump 1 — DESATIVADO. Conteúdo legado aguardando substituição. */
export const UPSELL_BOTTLE = { id: "extra-bottle" as const, label: "+ Item extra (a definir)", priceCents: 1499, oldPriceCents: 5990 };

/** Order bump 2 (tela de dados): Kit Casa Seca. Preços revalidados em create-order. */
export const UPSELL_KIT = {
  id: UMBRELLA_BUMP_ID,
  label: "+ 3 guarda-chuvas Vivenpro estampados",
  shortLabel: "3 guarda-chuvas estampados",
  description: "Um floral, um com borboletas e um com corações. Três modelos delicados para mulheres e meninas, no mesmo pedido e sem frete adicional.",
  priceCents: UMBRELLA_BUMP_CENTS,
  flashPriceCents: UMBRELLA_FLASH_CENTS,
  oldPriceCents: 5997,
  image: printedTrioAsset.url,
  quantity: 3,
  colors: UMBRELLA_BUMP_COLORS,
  items: ["Floral + borboletas + corações", "3 unidades adicionais", "Mesmo frete do pedido"],
};

/** Order bump 3 (tela de dados): 5 estampas diferentes das do trio. Preços revalidados em create-order. */
export const UPSELL_KIT5 = {
  id: UMBRELLA5_BUMP_ID,
  label: "+ 5 guarda-chuvas Vivenpro estampados",
  shortLabel: "5 guarda-chuvas estampados",
  description: "Gatinhos, frutas, arco-íris, estrelas e folhagem. Cinco estampas diferentes, no mesmo pedido e sem frete adicional.",
  priceCents: UMBRELLA5_BUMP_CENTS,
  flashPriceCents: UMBRELLA5_FLASH_CENTS,
  oldPriceCents: 9995,
  image: printedFiveAsset.url,
  quantity: 5,
  colors: UMBRELLA5_BUMP_COLORS,
  items: ["Gatinhos + frutas + arco-íris + estrelas + folhagem", "5 unidades adicionais", "Mesmo frete do pedido"],
};

/** Oferta pós-pagamento — DESATIVADA. Conteúdo legado aguardando substituição. */
export const POSTSELL_SPRAY = {
  id: "postsell-spray" as const,
  priceCents: 1999,
  oldPriceCents: 5990,
  image: sprayFirminhaImg,
  items: [
    { name: "Oferta complementar (a definir)", detail: "Conteúdo em definição." },
  ],
};

/** Oferta Dois — DESATIVADA. Conteúdo legado aguardando substituição. */
export const UPSELL_SPRAY = {
  id: "spray-firminha" as const,
  label: "Oferta complementar (a definir)",
  shortLabel: "Oferta complementar",
  description: "Oferta complementar em definição.",
  priceCents: 1999,
  oldPriceCents: 5990,
  image: sprayFirminhaImg,
  items: ["Oferta complementar (a definir)"],
};

const KICKER = "Vivenpro · Guarda-chuva dobrável";
const commonPerks = ["Você escolhe a cor de cada um", "Envio com código de rastreio", "Garantia de 7 dias"];

/**
 * Quatro ofertas por quantidade de guarda-chuvas (1, 2, 3 e 5). Os valores
 * são revalidados no servidor (create-order) e nos e-mails (shipping-brand).
 */
export const offers: Offer[] = [
  { id: "single", quantity: 1, kicker: KICKER, title: "1 Guarda-chuva", subtitle: "Para levar sempre com você", volumeLabel: "1 unidade", priceCents: 1999, unitCents: 1999, oldPriceCents: OLD_UNIT_CENTS, perks: ["1 guarda-chuva dobrável com cabo gancho", ...commonPerks], image: productImages.pack1 },
  { id: "duo", quantity: 2, kicker: KICKER, title: "2 Guarda-chuvas", subtitle: "Um na bolsa e outro no carro", volumeLabel: "2 unidades", badge: "Para presentear", badgeTone: "aqua", priceCents: 2999, unitCents: 1500, oldPriceCents: OLD_UNIT_CENTS * 2, perks: ["2 guarda-chuvas dobráveis", ...commonPerks], image: productImages.pack2 },
  { id: "trio", quantity: 3, kicker: KICKER, title: "3 Guarda-chuvas", subtitle: "Casa, carro e trabalho cobertos", volumeLabel: "3 unidades", badge: "Mais vendido", badgeTone: "cobalt", priceCents: 3999, unitCents: 1333, oldPriceCents: OLD_UNIT_CENTS * 3, highlight: true, perks: ["3 guarda-chuvas dobráveis", ...commonPerks], image: productImages.pack3 },
  { id: "mega", quantity: 5, kicker: KICKER, title: "5 Guarda-chuvas", subtitle: "Kit família · todas as cores", volumeLabel: "5 unidades", badge: "Menor preço", badgeTone: "lilac", priceCents: 4999, unitCents: 1000, oldPriceCents: OLD_UNIT_CENTS * 5, perks: ["5 guarda-chuvas dobráveis", "Só R$ 10,00 cada", ...commonPerks], image: productImages.pack5 },
];

export function formatBRL(cents: number) {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export const PRODUCT = {
  brand: "Vivenpro",
  line: "Vivenpro",
  name: "Guarda-chuva Dobrável Vivenpro",
  fullName: "Guarda-chuva dobrável Vivenpro com cabo gancho mosquetão e abertura automática – compacto, leve e impermeável",
  shortName: "Guarda-chuva Vivenpro",
  tagline: "Leve, compacto e sempre à mão — pendura na mochila e abre num clique",
  volume: "Guarda-chuva dobrável",
  capacityLabel: "Guarda-chuva dobrável",
  flavor: "5 cores",
};
