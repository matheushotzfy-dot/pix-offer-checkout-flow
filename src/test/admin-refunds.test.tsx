import { fireEvent, render, screen } from "@testing-library/react";
import { TRACKING_ORIGIN } from "@/lib/serviceUrls";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import type { AdminRefund } from "@/lib/adminRefunds";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn(async () => ({ data: true, error: null })) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));

import { RefundRow } from "@/components/admin-panel/RefundRow";

const wrap = (ui: React.ReactNode) => render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);
const refund = (over: Partial<AdminRefund>): AdminRefund => ({
  id: "r1", order_id: "o1", tracking_code: "E7F4596C", store_id: "s1", customer_name: "Maria Teste", customer_cpf: "52998224725", amount_cents: 10000,
  details: "Reembolso emitido pelo administrador: teste", stage: "awaiting_payment", created_at: "2026-12-16T15:00:00Z", deadline_at: "2026-12-31T15:00:00Z",
  first_attempt_due_at: "2026-12-24T03:00:00Z", auto_complete_at: "2026-12-29T03:00:00Z", pix_key: null, pix_key_type: null, pix_key_submitted_at: null,
  auto_complete_hold: false, completed_at: null, completed_auto: false, refund_reference: null, delivered_at: null, ...over,
});

describe("página de reembolsos do painel", () => {
  it("mostra o código de rastreio, o usuário, o cliente e até quando pagar", () => {
    wrap(<RefundRow refund={refund({})} storeName="Loja Alfa" />);
    expect(screen.getByRole("link", { name: "E7F4596C" })).toHaveAttribute("href", `${TRACKING_ORIGIN}/rastreio/E7F4596C`);
    expect(screen.getByText("· Loja Alfa")).toBeInTheDocument();
    expect(screen.getByText("529.982.247-25")).toBeInTheDocument();
    expect(screen.getByText("Pagar até 23/12")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ainda não pago" })).toBeNull();
  });

  it("com chave recebida mostra a chave inteira para a equipe e permite segurar a conclusão automática", async () => {
    wrap(<RefundRow refund={refund({ stage: "key_received", pix_key: "+5511988887777", pix_key_type: "phone", pix_key_submitted_at: "2026-12-24T14:00:00Z" })} storeName="Loja Alfa" />);
    expect(screen.getByText("+5511988887777")).toBeInTheDocument();
    expect(screen.getByText("Chave recebida, pagar até 28/12")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ainda não pago" }));
    await vi.waitFor(() => expect(rpc).toHaveBeenCalledWith("admin_refund_hold", { p_request_id: "r1", p_hold: true }));
  });

  it("marcar como pago pede confirmação e grava o reembolso certo", async () => {
    wrap(<RefundRow refund={refund({})} storeName="Loja Alfa" />);
    fireEvent.click(screen.getByRole("button", { name: "Reembolso pago do envio E7F4596C" }));
    expect(rpc).not.toHaveBeenCalledWith("admin_mark_refund_paid", expect.anything());
    fireEvent.click(screen.getByRole("button", { name: "Confirmar pagamento" }));
    await vi.waitFor(() => expect(rpc).toHaveBeenCalledWith("admin_mark_refund_paid", { p_request_id: "r1", p_reference: undefined }));
  });

  it("reembolso pago não oferece mais ações", () => {
    wrap(<RefundRow refund={refund({ stage: "paid", completed_at: "2026-12-29T04:00:00Z", completed_auto: true, refund_reference: "Conclusão automática" })} storeName="Loja Alfa" />);
    expect(screen.getByText("Pago automaticamente em 29/12")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Reembolso pago/ })).toBeNull();
  });
});
