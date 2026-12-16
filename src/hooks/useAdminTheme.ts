import { useCallback, useEffect, useState } from "react";

export type AdminTheme = "light" | "dark";

const STORAGE_KEY = "ouro:admin-theme";

const readStored = (): AdminTheme => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    // Preferência explícita do operador sempre vence.
    if (raw === "light" || raw === "dark") return raw;
  } catch {
    /* localStorage indisponível (modo privado / webview) */
  }
  // Padrão da conta: modo escuro da marca.
  return "dark";
};

/**
 * Tema do painel administrativo.
 *
 * Inicia no modo escuro (padrão da conta) e respeita a escolha salva do
 * operador. Ao sair do painel, a classe `dark` é removida para que a loja
 * permaneça sempre clara.
 */
export function useAdminTheme() {
  const [theme, setTheme] = useState<AdminTheme>(() =>
    typeof window === "undefined" ? "dark" : readStored(),
  );


  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", theme === "dark");
    root.style.colorScheme = theme;
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      /* ignora falha de persistência */
    }
    return () => {
      root.classList.remove("dark");
      root.style.colorScheme = "";
    };
  }, [theme]);

  const toggle = useCallback(() => {
    setTheme((t) => (t === "dark" ? "light" : "dark"));
  }, []);

  return { theme, setTheme, toggle, isDark: theme === "dark" };
}
