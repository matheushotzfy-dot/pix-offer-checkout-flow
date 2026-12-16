import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import Auth from "./Auth";

const { signInWithPassword, maybeSingle, signOut } = vi.hoisted(() => ({
  signOut: vi.fn(async () => ({ error: null })),
  signInWithPassword: vi.fn(async () => ({ data: { user: { id: "admin-test" } }, error: null })),
  maybeSingle: vi.fn(async () => ({ data: { role: "admin" }, error: null })),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: vi.fn(() => ({ select: () => ({ eq: () => ({ eq: () => ({ maybeSingle }) }) }) })),
    auth: {
      signInWithPassword,
      signOut,
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
      signUp: vi.fn(async () => ({ data: { session: null }, error: null })),
    },
  },
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));

describe("login restrito a administradores", () => {
  it("sends an authenticated administrator to /paineladmin", async () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route path="/" element={<Auth />} />
          <Route path="/paineladmin" element={<h1>Admin destination</h1>} />
        </Routes>
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByPlaceholderText("voce@email.com"), { target: { value: "admin@example.com" } });
    fireEvent.change(screen.getByPlaceholderText("Sua senha"), { target: { value: "test-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Entrar" }));
    await screen.findByRole("heading", { name: "Admin destination" });
    expect(signInWithPassword).toHaveBeenCalled();
  });

  it("signs a non-administrator out instead of opening a panel", async () => {
    maybeSingle.mockResolvedValueOnce({ data: null, error: null });
    render(
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route path="/" element={<Auth />} />
          <Route path="/paineladmin" element={<h1>Admin destination</h1>} />
        </Routes>
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByPlaceholderText("voce@email.com"), { target: { value: "seller@example.com" } });
    fireEvent.change(screen.getByPlaceholderText("Sua senha"), { target: { value: "test-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Entrar" }));
    await waitFor(() => expect(signOut).toHaveBeenCalled());
    expect(screen.queryByRole("heading", { name: "Admin destination" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Cadastre-se" })).toBeNull();
  });

  it("a página inicial é só a entrada da equipe, com o atalho para o rastreio", () => {
    render(<MemoryRouter initialEntries={["/"]}><Routes><Route path="/" element={<Auth />} /></Routes></MemoryRouter>);
    expect(screen.getByRole("heading", { name: "Entrar no painel" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Rastrear um pedido/ })).toHaveAttribute("href", "/rastreio");
    expect(screen.queryByText(/Criar conta|Ver documentação/)).toBeNull();
  });
});
