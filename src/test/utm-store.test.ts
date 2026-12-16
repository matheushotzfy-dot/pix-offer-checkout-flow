import { beforeEach, describe, expect, it } from "vitest";
import { captureUtms, readUtms, utmQueryString } from "../lib/utmStore";

beforeEach(() => {
  localStorage.clear(); sessionStorage.clear();
  document.cookie = 'lz_utms=; max-age=0; path=/';
  window.history.replaceState({}, '', '/');
});

describe('preservação da campanha na navegação', () => {
  it('não perde campanha quando a URL seguinte tem apenas a origem', () => {
    window.history.replaceState({}, '', '/?utm_source=FB&utm_campaign=campanha%7C123&utm_content=anuncio%7C456');
    captureUtms();
    window.history.replaceState({}, '', '/checkout?utm_source=instagram');
    expect(readUtms()).toMatchObject({ utm_source: 'instagram', utm_campaign: 'campanha|123', utm_content: 'anuncio|456' });
    expect(utmQueryString()).toContain('utm_campaign=campanha%7C123');
  });
  it('salva parâmetros lidos após navegação interna para a próxima página', () => {
    window.history.replaceState({}, '', '/checkout?utm_campaign=nova%7C789');
    readUtms();
    window.history.replaceState({}, '', '/checkout');
    expect(readUtms().utm_campaign).toBe('nova|789');
  });
  it('não substitui uma campanha válida por macro quebrada', () => {
    window.history.replaceState({}, '', '/?utm_campaign=real%7C123'); captureUtms();
    window.history.replaceState({}, '', '/checkout?utm_source=FB&utm_campaign={{campaign.id}}');
    expect(readUtms().utm_campaign).toBe('real|123');
  });
  it('não inventa campanha para tráfego sem parâmetros', () => {
    expect(readUtms().utm_campaign).toBeUndefined();
  });
});
