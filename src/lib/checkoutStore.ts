import { OfferType } from "@/data/product";

const KEY = "checkout:selection";

export interface SelectedOffer {
  offerId: OfferType;
}

export const saveSelection = (sel: SelectedOffer) => {
  try { sessionStorage.setItem(KEY, JSON.stringify(sel)); } catch { /* ignore */ }
};

export const readSelection = (): SelectedOffer | null => {
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as SelectedOffer) : null;
  } catch { return null; }
};

export const clearSelection = () => {
  try { sessionStorage.removeItem(KEY); } catch { /* ignore */ }
};
