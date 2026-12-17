import { render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { adminPath, consumerHomePath, hostKind, teamAreaHref, type HostKind } from "@/lib/host";

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn(async () => ({ data: { session: null as null | { user: { id: string } } } })) }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { getSession, onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }) } },
}));
vi.mock("@/pages/Auth.tsx", () => ({ default: () => <h1>tela de entrar</h1> }));
vi.mock("@/pages/AdminPanel.tsx", () => ({ default: () => <h1>painel admin</h1> }));
vi.mock("@/pages/Consumidor.tsx", () => ({ default: () => <h1>página do consumidor</h1> }));
vi.mock("@/pages/Rastreio.tsx", () => ({ default: () => <h1>rastreio</h1> }));
vi.mock("@/pages/Reembolso.tsx", () => ({ default: () => <h1>reembolso</h1> }));
vi.mock("@/pages/Docs.tsx", () => ({ default: () => <h1>documentação</h1> }));

import { AppRoutes } from "@/App";

const Where = () => { const { pathname, search } = useLocation(); return <p data-testid="url">{pathname}{search}</p>; };
const open = (host: HostKind, path: string) => render(<MemoryRouter initialEntries={[path]}><AppRoutes host={host} /><Where /></MemoryRouter>);
const url = () => screen.getByTestId("url").textContent;

describe("tipo do endereço", () => {
  it("separa painel, domínio principal e endereços de teste", () => {
    expect(hostKind("painel.conxrastreiosbrasil.com")).toBe("panel");
    expect(hostKind("PAINEL.conxrastreiosbrasil.com")).toBe("panel");
    expect(hostKind("conxrastreiosbrasil.com")).toBe("consumer");
    expect(hostKind("www.conxrastreiosbrasil.com")).toBe("consumer");
    expect(hostKind("localhost")).toBe("preview");
    expect(hostKind("app.localhost")).toBe("preview");
    // Um domínio que só termina parecido não é endereço de teste.
    expect(hostKind("evil-localhost.com")).toBe("consumer");
  });

  it("aponta a página do consumidor e o painel para o caminho certo em cada endereço", () => {
    expect(consumerHomePath("consumer")).toBe("/");
    expect(consumerHomePath("preview")).toBe("/consumidor");
    expect(adminPath("panel")).toBe("/");
    expect(adminPath("preview")).toBe("/paineladmin");
    expect(teamAreaHref("www.conxrastreiosbrasil.com")).toEqual({ href: "https://painel.conxrastreiosbrasil.com/", external: true });
    expect(teamAreaHref("conxrastreiosbrasil.com").href).toBe("https://painel.conxrastreiosbrasil.com/");
    expect(teamAreaHref("localhost")).toEqual({ href: "/", external: false });
  });
});

describe("domínio principal", () => {
  it("abre a página do consumidor em / sem login", async () => {
    open("consumer", "/");
    expect(await screen.findByRole("heading", { name: "página do consumidor" })).toBeTruthy();
    expect(url()).toBe("/");
  });

  it.each(["/consumidor", "/login", "/paineladmin", "/painel", "/cadastro", "/app"])("redireciona %s para / e nunca mostra login nem painel", async (path) => {
    open("consumer", path);
    expect(await screen.findByRole("heading", { name: "página do consumidor" })).toBeTruthy();
    expect(url()).toBe("/");
    expect(screen.queryByText("tela de entrar")).toBeNull();
    expect(screen.queryByText("painel admin")).toBeNull();
  });

  it.each([["/rastreio", "rastreio"], ["/rastreio/A1B2C3D4", "rastreio"], ["/reembolso", "reembolso"], ["/reembolso/A1B2C3D4", "reembolso"]])("mantém %s funcionando", async (path, name) => {
    open("consumer", path);
    expect(await screen.findByRole("heading", { name })).toBeTruthy();
    expect(url()).toBe(path);
  });
});

describe("subdomínio da documentação", () => {
  it("abre a documentação em / e leva /docs para /", async () => {
    expect(hostKind("docs.conxrastreiosbrasil.com")).toBe("docs");
    const first = open("docs", "/");
    expect(await screen.findByRole("heading", { name: "documentação" })).toBeTruthy();
    expect(url()).toBe("/");
    first.unmount();
    open("docs", "/docs");
    expect(await screen.findByRole("heading", { name: "documentação" })).toBeTruthy();
    expect(url()).toBe("/");
  });
});

describe("subdomínio do painel", () => {
  it("mostra o login em / para quem não entrou", async () => {
    getSession.mockResolvedValueOnce({ data: { session: null } });
    open("panel", "/");
    expect(await screen.findByRole("heading", { name: "tela de entrar" })).toBeTruthy();
    expect(url()).toBe("/");
  });

  it("mostra o painel em / para quem já entrou, sem trocar a URL", async () => {
    getSession.mockResolvedValueOnce({ data: { session: { user: { id: "admin" } } } });
    open("panel", "/");
    expect(await screen.findByRole("heading", { name: "painel admin" })).toBeTruthy();
    expect(url()).toBe("/");
  });

  it("leva /paineladmin para / mantendo a aba escolhida", async () => {
    getSession.mockResolvedValueOnce({ data: { session: { user: { id: "admin" } } } });
    open("panel", "/paineladmin?s=users");
    expect(await screen.findByRole("heading", { name: "painel admin" })).toBeTruthy();
    expect(url()).toBe("/?s=users");
  });
});

describe("endereços de teste", () => {
  it("mantêm a tela de entrar em /, o painel em /paineladmin e o consumidor em /consumidor", async () => {
    const first = open("preview", "/");
    expect(await screen.findByRole("heading", { name: "tela de entrar" })).toBeTruthy();
    first.unmount();
    const second = open("preview", "/paineladmin");
    expect(await screen.findByRole("heading", { name: "painel admin" })).toBeTruthy();
    expect(url()).toBe("/paineladmin");
    second.unmount();
    open("preview", "/consumidor");
    expect(await screen.findByRole("heading", { name: "página do consumidor" })).toBeTruthy();
    expect(url()).toBe("/consumidor");
  });
});
