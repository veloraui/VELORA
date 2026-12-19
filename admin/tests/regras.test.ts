import { describe, expect, it } from "vitest";
import {
  cpfValido,
  datasIniciais,
  hojeRecife,
  problemaNoSlug,
  slugDe,
  somarDias,
  somarMeses,
  telefoneValido,
  whatsappValido,
} from "../worker/lib/regras";
import { hashCpf } from "../worker/lib/cripto";

describe("CPF", () => {
  it("aceita CPFs com dígitos verificadores certos, com ou sem pontuação", () => {
    expect(cpfValido("529.982.247-25")).toBe(true);
    expect(cpfValido("52998224725")).toBe(true);
    expect(cpfValido("111.444.777-35")).toBe(true);
  });
  it("recusa dígito errado, tamanho errado e números repetidos", () => {
    expect(cpfValido("529.982.247-24")).toBe(false);
    expect(cpfValido("1234567890")).toBe(false);
    expect(cpfValido("111.111.111-11")).toBe(false);
  });
  it("o hash depende da chave secreta", async () => {
    const a = await hashCpf("52998224725", "10o0TbD+KIFYbWb6qbxFdaF7NhGzgEWbf5DZ5fG1KXM=");
    const b = await hashCpf("52998224725", "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=");
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(a).not.toBe(b);
  });
});

describe("telefone", () => {
  it("aceita vazio, fixo e celular com DDD", () => {
    expect(telefoneValido("")).toBe(true);
    expect(telefoneValido("(81) 3333-4444")).toBe(true);
    expect(telefoneValido("(81) 99999-8888")).toBe(true);
    expect(telefoneValido("99999-8888")).toBe(false);
  });
  it("WhatsApp precisa ser celular com DDD", () => {
    expect(whatsappValido("(81) 99999-8888")).toBe(true);
    expect(whatsappValido("81999998888")).toBe(true);
    expect(whatsappValido("(81) 3333-4444")).toBe(false);
    expect(whatsappValido("(81) 89999-8888")).toBe(false);
    expect(whatsappValido("(01) 99999-8888")).toBe(false);
    expect(whatsappValido("")).toBe(false);
  });
});

describe("slug", () => {
  it("gera a partir do nome, sem acentos", () => {
    expect(slugDe("Ana Lúcia Nail Designer")).toBe("ana-lucia-nail-designer");
    expect(slugDe("  Salão D'Ávila!! ")).toBe("salao-d-avila");
  });
  it("recusa curto, inválido e reservado", () => {
    expect(problemaNoSlug("ab")).not.toBeNull();
    expect(problemaNoSlug("Ana")).not.toBeNull();
    expect(problemaNoSlug("ana--maria")).not.toBeNull();
    expect(problemaNoSlug("admin")).not.toBeNull();
    expect(problemaNoSlug("ana-maria")).toBeNull();
  });
});

describe("datas em Recife", () => {
  it("usa o dia de Recife, não o de UTC", () => {
    // 19/12/2026 às 23:30 em Recife já é 20/12 em UTC.
    expect(hojeRecife(new Date("2026-12-20T02:30:00Z"))).toBe("2026-12-19");
  });

  it("segue o exemplo do plano: cadastro em 19/12/2026", () => {
    const d = datasIniciais("2026-12-19", true);
    expect(d).toEqual({ fimDoTeste: "2026-12-29", diaAncora: 29, proximoVencimento: "2026-12-29", status: "em_teste" });
    expect(somarDias(d.fimDoTeste, 5)).toBe("2027-01-03"); // fim da carência
    expect(somarMeses("2026-12-29", 1, 29)).toBe("2027-01-29");
    expect(somarMeses("2027-01-29", 1, 29)).toBe("2027-02-28"); // fevereiro curto
    expect(somarMeses("2027-02-28", 1, 29)).toBe("2027-03-29"); // volta ao dia âncora
  });

  it("dia âncora 31 cai no último dia dos meses curtos", () => {
    expect(somarMeses("2027-01-31", 1, 31)).toBe("2027-02-28");
    expect(somarMeses("2027-03-31", 1, 31)).toBe("2027-04-30");
    expect(somarMeses("2028-01-31", 1, 31)).toBe("2028-02-29"); // ano bissexto
  });

  it("sem teste grátis, vence hoje", () => {
    expect(datasIniciais("2026-12-19", false)).toMatchObject({ fimDoTeste: "2026-12-19", status: "em_atraso" });
  });
});
