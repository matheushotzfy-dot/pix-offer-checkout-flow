import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { cleanTrackQuery, isTrackQuery, TrackSearchForm } from "./TrackSearchForm";

const Target = () => { const { state, pathname } = useLocation(); return <p>{pathname}|{(state as { query?: string } | null)?.query}</p>; };
const setup = () => render(
  <MemoryRouter initialEntries={["/consumidor"]}>
    <Routes><Route path="/consumidor" element={<TrackSearchForm />} /><Route path="/rastreio" element={<Target />} /></Routes>
  </MemoryRouter>,
);

describe("busca do consumidor", () => {
  it("aceita CPF com 11 números e código de rastreio, recusa o resto", () => {
    expect(isTrackQuery("123.456.789-09")).toBe(true);
    expect(isTrackQuery("ABC12345")).toBe(true);
    expect(isTrackQuery("123")).toBe(false);
    expect(isTrackQuery("")).toBe(false);
    expect(isTrackQuery("1234567890123456")).toBe(false);
  });

  it("remove caracteres que não pertencem a um CPF ou código", () => {
    expect(cleanTrackQuery(" <script>ABC12345</script> ")).toBe("scriptABC12345script");
    expect(cleanTrackQuery("123.456.789-09'; --")).toBe("123.456.789-09 --");
  });

  it("leva a consulta ao rastreio sem colocar o CPF no endereço", () => {
    setup();
    fireEvent.change(screen.getByLabelText("CPF da compra ou código de rastreio"), { target: { value: "123.456.789-09" } });
    fireEvent.click(screen.getByRole("button", { name: "Rastrear compra" }));
    expect(screen.getByText("/rastreio|123.456.789-09")).toBeTruthy();
  });

  it("não sai da página com uma consulta inválida", () => {
    setup();
    fireEvent.change(screen.getByLabelText("CPF da compra ou código de rastreio"), { target: { value: "12" } });
    fireEvent.click(screen.getByRole("button", { name: "Rastrear compra" }));
    expect(screen.getByRole("alert").textContent).toContain("CPF da compra");
  });
});
