import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { describe, expect, it } from "vitest";
import Consumidor from "@/pages/Consumidor";
import { TrackSearchForm } from "./TrackSearchForm";

const LABEL = "CPF da compra ou código de rastreio";
const Target = () => { const { state, pathname } = useLocation(); return <p>{pathname}|{(state as { query?: string } | null)?.query}</p>; };
const setup = () => render(
  <MemoryRouter initialEntries={["/consumidor"]}>
    <Routes><Route path="/consumidor" element={<TrackSearchForm />} /><Route path="/rastreio" element={<Target />} /><Route path="/rastreio/:code" element={<Target />} /></Routes>
  </MemoryRouter>,
);
const type = (value: string) => fireEvent.change(screen.getByLabelText(LABEL), { target: { value } });
const submit = () => fireEvent.click(screen.getByRole("button", { name: "Rastrear compra" }));

describe("busca do consumidor", () => {
  it("leva o CPF ao rastreio sem colocá-lo no endereço", () => {
    setup(); type("12345678909"); submit();
    expect(screen.getByText("/rastreio|123.456.789-09")).toBeTruthy();
  });

  it("abre o endereço do próprio pedido quando recebe o código", () => {
    setup(); type(" a1b2c3d4 "); submit();
    expect(screen.getByText("/rastreio/A1B2C3D4|")).toBeTruthy();
  });

  it("não sai da página com uma consulta inválida e diz o que falta", () => {
    setup(); type("12"); submit();
    expect(screen.getByRole("alert").textContent).toContain("Faltam 9 números");
  });

  it("não sai da página com o campo vazio", () => {
    setup(); submit();
    expect(screen.getByRole("alert").textContent).toContain("Digite o CPF");
  });
});

describe("página do consumidor", () => {
  it("oferece rastreio e reembolso", () => {
    render(<MemoryRouter><Consumidor /></MemoryRouter>);
    expect(screen.getByRole("tab", { name: "Rastrear compra" })).toBeTruthy();
    const refunds = screen.getAllByRole("link", { name: /reembolso/i }).filter((link) => link.getAttribute("href") === "/reembolso");
    expect(refunds.length).toBeGreaterThanOrEqual(5);
  });
});

describe("voltar da página de reembolso", () => {
  it("devolve a pessoa à tela de onde ela veio, sem abrir outra tela de reembolso", async () => {
    const { default: Reembolso } = await import("@/pages/Reembolso");
    const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={["/consumidor", "/reembolso"]} initialIndex={1}>
          <Routes><Route path="/consumidor" element={<p>página do consumidor</p>} /><Route path="/rastreio" element={<p>rastreio</p>} /><Route path="/reembolso" element={<Reembolso />} /></Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
    expect(await screen.findByText("página do consumidor")).toBeTruthy();
  });
});
