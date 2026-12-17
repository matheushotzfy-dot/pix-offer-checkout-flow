import { fireEvent, render, screen, within } from "@testing-library/react";
import { TRACKING_ORIGIN } from "@/lib/serviceUrls";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { credentialsMessage } from "@/components/admin-panel/UserCredentials";
import type { AdminData, AdminShipment } from "@/lib/adminData";

const { rpc, invoke } = vi.hoisted(() => ({
  rpc: vi.fn(async (name: string) => name === "admin_create_client"
    ? { data: { id: "store-new", api_key: "chave-gerada-pelo-sistema" }, error: null }
    : { data: [], error: null }),
  invoke: vi.fn(async () => ({ data: { ok: true }, error: null })),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc, functions: { invoke } } }));

import { UsersSection } from "@/components/admin-panel/UsersSection";
import { OrdersTable } from "@/components/admin-panel/OrdersTable";

const wrap = (ui: React.ReactNode) => render(<MemoryRouter><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider></MemoryRouter>);
const store = { id: "s1", name: "Loja Alfa", contact_name: "Ana Souza", contact_email: "ana@alfa.test", phone: "11999998888", api_key: "k1", created_at: "2026-12-16T12:00:00Z", deleted_at: null };
const data: AdminData = {
  stores: [store, { ...store, id: "s2", name: "Loja Beta", contact_email: "beta@beta.test", deleted_at: "2026-12-16T13:00:00Z" }],
  storeStats: [{ store_id: "s1", total: 12, today: 3, last_7_days: 7, last_30_days: 11, delivered: 4, cancelled: 2, last_order_at: "2026-12-16T12:30:00Z" }],
  daily: [], logs: [],
};
const shipment = (over: Partial<AdminShipment>): AdminShipment => ({
  id: "o1", store_id: "s1", tracking_code: "ABE75D97", external_reference: "pedido-1", product_name: "Tênis", quantity: 3,
  customer_name: "Maria", address_city: "São Paulo", address_state: "SP", amount_cents: 13480, status: "in_transit",
  created_at: "2026-12-16T12:00:00Z", delivered_at: null, refund_status: null, ...over,
});

describe("aba Usuários do painel administrativo", () => {
  it("mostra a contagem de rastreios de cada usuário e quem está desativado", () => {
    wrap(<UsersSection data={data} />);
    const row = screen.getByRole("button", { name: "Abrir usuário Loja Alfa" });
    expect(within(row).getByText("12")).toBeInTheDocument();
    expect(within(row).getByText("ana@alfa.test")).toBeInTheDocument();
    expect(within(row).getByText("(11) 99999-8888")).toBeInTheDocument();
    expect(within(screen.getByRole("button", { name: "Abrir usuário Loja Beta" })).getByText("Desativado")).toBeInTheDocument();
  });

  it("filtra a lista por usuários ativos ou desativados", () => {
    wrap(<UsersSection data={data} />);
    fireEvent.click(screen.getByRole("button", { name: /^Desativados/ }));
    expect(screen.queryByRole("button", { name: "Abrir usuário Loja Alfa" })).toBeNull();
    expect(screen.getByRole("button", { name: "Abrir usuário Loja Beta" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Ativos/ }));
    expect(screen.getByRole("button", { name: "Abrir usuário Loja Alfa" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Abrir usuário Loja Beta" })).toBeNull();
  });

  it("emite um usuário com nome, nome pessoal, e-mail e telefone e mostra a chave gerada", async () => {
    wrap(<UsersSection data={data} />);
    fireEvent.click(screen.getByRole("button", { name: "Emitir novo usuário" }));
    fireEvent.change(screen.getByLabelText("Nome do usuário (loja)"), { target: { value: "Loja Nova" } });
    fireEvent.change(screen.getByLabelText("Nome pessoal"), { target: { value: "João Lima" } });
    fireEvent.change(screen.getByLabelText("E-mail"), { target: { value: "joao@nova.test" } });
    fireEvent.change(screen.getByLabelText("Telefone (opcional)"), { target: { value: "11988887777" } });
    fireEvent.click(screen.getByRole("button", { name: "Emitir usuário e gerar chave" }));
    expect(await screen.findByText("chave-gerada-pelo-sistema")).toBeInTheDocument();
    expect(rpc).toHaveBeenCalledWith("admin_create_client", { p_name: "Loja Nova", p_contact_name: "João Lima", p_email: "joao@nova.test", p_phone: "11988887777" });
    expect(screen.getByRole("button", { name: "Copiar tudo" })).toBeInTheDocument();
  });

  it("a mensagem para o seller leva só a chave de API e a documentação", () => {
    const message = credentialsMessage("Loja Nova", "chave-123", "https://docs.exemplo.test/");
    expect(message).toContain("Chave de API: chave-123");
    expect(message).toContain("Documentação: https://docs.exemplo.test/");
    expect(message).not.toMatch(/track-ingest|Endereço/);
  });
});

describe("ações em cada envio", () => {
  it("envio em trânsito oferece marcar como entregue e emitir reembolso", () => {
    wrap(<OrdersTable rows={[shipment({})]} />);
    expect(screen.getByRole("button", { name: "Marcar como entregue" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Emitir reembolso do envio ABE75D97" })).toBeInTheDocument();
    expect(screen.getByText("Pedido pedido-1")).toBeInTheDocument();
  });

  it("envio entregue ainda permite reembolso; envio reembolsado não oferece mais nada", () => {
    wrap(<OrdersTable rows={[shipment({ id: "o2", status: "delivered", delivered_at: "2026-12-16T15:00:00Z" }), shipment({ id: "o3", tracking_code: "64E7474D", status: "returned", refund_status: "requested" })]} />);
    expect(screen.queryByRole("button", { name: "Marcar como entregue" })).toBeNull();
    expect(screen.getAllByRole("button", { name: /Emitir reembolso/ })).toHaveLength(1);
    expect(screen.getByText("Reembolso emitido, a pagar")).toBeInTheDocument();
  });

  it("cada envio mostra a foto, o nome e a quantidade de cada produto e o código de rastreio", () => {
    wrap(<OrdersTable rows={[shipment({ quantity: 3, items: [
      { name: "Tênis Runner Pro", quantity: 2, image_url: "https://loja.test/tenis.jpg" },
      { name: "Meia Esportiva", quantity: 1, image_url: null },
    ] })]} />);
    expect(screen.getByRole("img", { name: "Tênis Runner Pro" })).toHaveAttribute("src", "https://loja.test/tenis.jpg");
    expect(screen.getByText("Tênis Runner Pro")).toBeInTheDocument();
    expect(screen.getByText("Meia Esportiva")).toBeInTheDocument();
    expect(screen.getByText("2×")).toBeInTheDocument();
    expect(screen.getByText("3 un.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "ABE75D97" })).toHaveAttribute("href", `${TRACKING_ORIGIN}/rastreio/ABE75D97`);
  });

  it("emitir reembolso exige motivo e envia o pedido certo", async () => {
    wrap(<OrdersTable rows={[shipment({})]} />);
    fireEvent.click(screen.getByRole("button", { name: "Emitir reembolso do envio ABE75D97" }));
    const confirm = screen.getByRole("button", { name: "Confirmar reembolso" });
    expect(confirm).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Motivo"), { target: { value: "Cliente desistiu" } });
    fireEvent.click(confirm);
    await vi.waitFor(() => expect(invoke).toHaveBeenCalledWith("refund-request", { body: { action: "admin_issue", order_id: "o1", reason: "Cliente desistiu", confirmed: true } }));
  });
});
