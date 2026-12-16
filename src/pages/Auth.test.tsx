import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import Auth from "./Auth";

const { signInWithPassword, maybeSingle } = vi.hoisted(() => ({
  signInWithPassword: vi.fn(async () => ({ data: { user: { id: "admin-test" } }, error: null })),
  maybeSingle: vi.fn(async () => ({ data: { role: "admin" }, error: null })),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: vi.fn(() => ({ select: () => ({ eq: () => ({ eq: () => ({ maybeSingle }) }) }) })),
    auth: {
      signInWithPassword,
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
      signUp: vi.fn(async () => ({ data: { session: null }, error: null })),
    },
  },
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));

describe("signup confirmation navigation", () => {
  it("sends an authenticated administrator to /paineladmin", async () => {
    render(
      <MemoryRouter initialEntries={["/login"]}>
        <Routes>
          <Route path="/login" element={<Auth mode="login" />} />
          <Route path="/paineladmin" element={<h1>Admin destination</h1>} />
        </Routes>
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByPlaceholderText("voce@email.com"), { target: { value: "admin@example.com" } });
    fireEvent.change(screen.getByPlaceholderText("mínimo 6 caracteres"), { target: { value: "test-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Entrar" }));
    await screen.findByRole("heading", { name: "Admin destination" });
    expect(signInWithPassword).toHaveBeenCalled();
  });

  it("returns to a usable login form without keeping the confirmation or password", async () => {
    render(
      <MemoryRouter initialEntries={["/cadastro"]}>
        <Routes>
          <Route path="/cadastro" element={<Auth mode="signup" />} />
          <Route path="/login" element={<Auth mode="login" />} />
        </Routes>
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByPlaceholderText("Minha Loja"), { target: { value: "Teste" } });
    fireEvent.change(screen.getByPlaceholderText("voce@email.com"), { target: { value: "teste@example.com" } });
    fireEvent.change(screen.getByPlaceholderText("mínimo 6 caracteres"), { target: { value: "test-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Criar conta" }));
    await screen.findByRole("link", { name: "Voltar para o login" });
    fireEvent.click(screen.getByRole("link", { name: "Voltar para o login" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Entrar" })).toBeEnabled());
    expect(screen.getByPlaceholderText("mínimo 6 caracteres")).toHaveValue("");
    fireEvent.click(screen.getByRole("link", { name: "Cadastre-se" }));
    expect(screen.getByRole("button", { name: "Criar conta" })).toBeEnabled();
  });
});