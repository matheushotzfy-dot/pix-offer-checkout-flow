import { describe, expect, it } from "vitest";
import { formatCpfInput } from "./cpfMask";

// Regra do usuário: o CPF aparece no formato certo, com pontos e traço.
describe("formatCpfInput", () => {
  it("formata CPF completo com pontos e traço", () => {
    expect(formatCpfInput("12345678901")).toBe("123.456.789-01");
  });

  it("formata parcialmente enquanto o usuário digita", () => {
    expect(formatCpfInput("123")).toBe("123");
    expect(formatCpfInput("1234")).toBe("123.4");
    expect(formatCpfInput("123456")).toBe("123.456");
    expect(formatCpfInput("1234567")).toBe("123.456.7");
    expect(formatCpfInput("123456789")).toBe("123.456.789");
  });

  it("descarta letras, pontos e traços extras e limita a 11 dígitos", () => {
    expect(formatCpfInput("123.456.789-01")).toBe("123.456.789-01");
    expect(formatCpfInput("123456789012345")).toBe("123.456.789-01");
    expect(formatCpfInput("abc123def456xyz789xyz01")).toBe("123.456.789-01");
  });
});
