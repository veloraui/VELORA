import { describe, expect, it } from "vitest";
import { problemaNaConfig } from "../worker/lib/config";
import { csv } from "../worker/rotas/gestao";
import { datasIniciais } from "../worker/lib/regras";

describe("configurações", () => {
  it("aceita valores dentro dos limites", () => {
    expect(problemaNaConfig({ preco_centavos: 7990, dias_teste: 0, dias_carencia: 5 })).toBeNull();
  });
  it("recusa fora dos limites ou não inteiro", () => {
    expect(problemaNaConfig({ dias_carencia: 0 })).toMatch(/carência/);
    expect(problemaNaConfig({ preco_centavos: 50 })).toMatch(/R\$ 1,00/);
    expect(problemaNaConfig({ dias_teste: 2.5 })).toMatch(/inteiro/);
  });
  it("dias de teste vêm da configuração", () => {
    expect(datasIniciais("2026-12-19", true, 7)).toMatchObject({ fimDoTeste: "2026-12-26", diaAncora: 26 });
  });
});

describe("CSV", () => {
  it("usa ;, BOM e aspas quando precisa", () => {
    const t = csv(["A", "B"], [["x;y", 'diz "oi"'], [null, 3]]);
    expect(t.startsWith("\uFEFFA;B\r\n")).toBe(true);
    expect(t).toContain('"x;y";"diz ""oi"""\r\n;3\r\n');
  });
});
