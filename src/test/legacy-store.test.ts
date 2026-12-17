import { afterEach, describe, expect, it, vi } from "vitest";
import { legacyStoreClosed, maskEmail } from "../../supabase/functions/_shared/legacy-store";

afterEach(() => vi.unstubAllGlobals());
const withEnv = (value: string | undefined) => vi.stubGlobal("Deno", { env: { get: (key: string) => key === "STORE_CHECKOUT_OPEN" ? value : undefined } });

describe("loja antiga fora do ar", () => {
  it("recusa com 410 enquanto a loja não for reaberta", () => {
    withEnv(undefined);
    expect(legacyStoreClosed()?.status).toBe(410);
  });
  it("deixa passar quando a loja é reaberta", () => {
    withEnv("1");
    expect(legacyStoreClosed()).toBeNull();
  });
  it("esconde o e-mail antes de gravar nos registros", () => {
    expect(maskEmail("cliente@exemplo.com")).toBe("c***@exemplo.com");
    expect(maskEmail(undefined)).toBe("***");
  });
});
