import { describe, expect, it } from "vitest";
import { formatTrackInput, parseTrackQuery } from "@/lib/trackQuery";

describe("busca por CPF ou código de rastreio", () => {
  it("aceita CPF com pontuação ou só com números", () => {
    expect(parseTrackQuery("123.456.789-09")).toEqual({ kind: "cpf", value: "123.456.789-09" });
    expect(parseTrackQuery(" 12345678909 ")).toEqual({ kind: "cpf", value: "123.456.789-09" });
    expect(parseTrackQuery("123 456 789 09")).toEqual({ kind: "cpf", value: "123.456.789-09" });
  });

  it("aceita o código em minúsculas, com espaços, traço ou cerquilha", () => {
    expect(parseTrackQuery("a1b2c3d4")).toEqual({ kind: "code", value: "A1B2C3D4" });
    expect(parseTrackQuery(" #A1B2-C3D4 ")).toEqual({ kind: "code", value: "A1B2C3D4" });
    expect(parseTrackQuery("12345678")).toEqual({ kind: "code", value: "12345678" });
    expect(parseTrackQuery("a1b2c3d4-0000-4000-8000-000000000000")).toEqual({ kind: "code", value: "A1B2C3D4" });
  });

  it("explica o que falta em vez de abrir uma busca que não vai achar nada", () => {
    expect(parseTrackQuery("")).toMatchObject({ kind: "invalid" });
    expect(parseTrackQuery("1234567890")).toEqual({ kind: "invalid", message: "O CPF tem 11 números. Falta 1 número." });
    expect(parseTrackQuery("12345")).toEqual({ kind: "invalid", message: "O CPF tem 11 números. Faltam 6 números." });
    expect(parseTrackQuery("123456789012")).toMatchObject({ kind: "invalid" });
    expect(parseTrackQuery("ABCXYZ12")).toMatchObject({ kind: "invalid" });
    expect(parseTrackQuery("<script>")).toMatchObject({ kind: "invalid" });
  });

  it("formata o CPF ao digitar e deixa o código em maiúsculas", () => {
    expect(formatTrackInput("12345678909")).toBe("123.456.789-09");
    expect(formatTrackInput("123456789")).toBe("123.456.789");
    expect(formatTrackInput("a1b2c3d4")).toBe("A1B2C3D4");
    expect(formatTrackInput("12345678")).toBe("12345678");
    expect(formatTrackInput("<a1>")).toBe("A1");
  });
});
