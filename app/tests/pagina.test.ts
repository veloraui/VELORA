import { describe, expect, it } from "vitest";
import { horariosLivres, inicioMinimo, minutosAte, somarDias } from "../worker/lib/agenda";
import { fotoValida, limparInstagram } from "../worker/lib/pagina";

describe("Antecedência da página pública", () => {
  it("conta os minutos até um horário, atravessando dias", () => {
    expect(minutosAte("2026-12-19", 600, "2026-12-19", 660)).toBe(60);
    expect(minutosAte("2026-12-19", 1380, "2026-12-20", 60)).toBe(120);
    expect(minutosAte("2026-12-31", 0, "2027-01-01", 0)).toBe(1440);
  });
  it("corta os horários antes de agora + antecedência", () => {
    // 10:00 com 2h de antecedência: hoje só a partir das 12:00; amanhã, livre.
    expect(inicioMinimo("2026-12-19", 600, 120, "2026-12-19")).toBe(720);
    expect(inicioMinimo("2026-12-19", 600, 120, "2026-12-20")).toBe(0);
    // 23:00 com 2h: amanhã só a partir da 01:00.
    expect(inicioMinimo("2026-12-19", 1380, 120, "2026-12-20")).toBe(60);
    const livres = horariosLivres([{ inicio: 540, fim: 780 }], [], 60, 15, inicioMinimo("2026-12-19", 600, 120, "2026-12-19"));
    expect(livres[0]).toBe(720);
  });
  it("soma dias", () => {
    expect(somarDias("2026-12-30", 3)).toBe("2027-01-02");
  });
});

describe("Minha página", () => {
  it("limpa o Instagram", () => {
    expect(limparInstagram("@Studio.Ana")).toBe("studio.ana");
    expect(limparInstagram("https://www.instagram.com/studio_ana/?hl=pt")).toBe("studio_ana");
    expect(limparInstagram("")).toBe("");
    expect(limparInstagram("nome com espaço")).toBeNull();
  });
  it("aceita só imagem pequena em base64", () => {
    expect(fotoValida("data:image/jpeg;base64,/9j/4AAQSkZJRg==")).toBe(true);
    expect(fotoValida("data:text/html;base64,PGgxPg==")).toBe(false);
    expect(fotoValida("data:image/svg+xml;base64,PHN2Zz4=")).toBe(false);
    expect(fotoValida(`data:image/png;base64,${"A".repeat(200_001)}`)).toBe(false);
  });
});

import { csv } from "../worker/rotas/pesquisas";
describe("Exportação de contatos", () => {
  it("escapa ponto e vírgula, aspas e fórmulas", () => {
    expect(csv("Ana")).toBe("Ana");
    expect(csv("Ana; Souza")).toBe('"Ana; Souza"');
    expect(csv('Ana "Bia"')).toBe('"Ana ""Bia"""');
    expect(csv("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csv(null)).toBe("");
  });
});
