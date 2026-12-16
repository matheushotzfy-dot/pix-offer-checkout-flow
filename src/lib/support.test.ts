import { describe, expect, it } from "vitest";
import { validateImage, validateReply, validateTicket } from "./support";

describe("validateTicket", () => {
  it("exige título com 3+ caracteres", () => expect(validateTicket("ab", "motivo")).not.toBeNull());
  it("recusa título acima de 120", () => expect(validateTicket("a".repeat(121), "motivo")).not.toBeNull());
  it("exige motivo", () => expect(validateTicket("Título ok", "   ")).not.toBeNull());
  it("recusa motivo acima de 2000", () => expect(validateTicket("Título ok", "a".repeat(2001))).not.toBeNull());
  it("aceita chamado válido", () => expect(validateTicket("Título ok", "Meu motivo")).toBeNull());
});

describe("validateReply", () => {
  it("recusa vazio", () => expect(validateReply(" ")).not.toBeNull());
  it("aceita texto", () => expect(validateReply("oi")).toBeNull());
});

describe("validateImage", () => {
  it("aceita PNG de até 5 MB", () => expect(validateImage({ type: "image/png", size: 5 * 1024 * 1024 })).toBeNull());
  it("recusa acima de 5 MB", () => expect(validateImage({ type: "image/jpeg", size: 5 * 1024 * 1024 + 1 })).not.toBeNull());
  it("recusa PDF", () => expect(validateImage({ type: "application/pdf", size: 10 })).not.toBeNull());
});
