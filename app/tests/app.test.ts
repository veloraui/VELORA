import { describe, expect, it } from "vitest";
import { lerIdToken } from "../worker/lib/google";
import { problemaNaSenha } from "../worker/lib/conta";
import { vencimentoParaPagar } from "../worker/rotas/assinatura";

// id_token de mentira (sem assinatura): o app recebe o token direto do Google, por HTTPS.
const token = (dados: Record<string, unknown>) =>
  `x.${Buffer.from(JSON.stringify(dados)).toString("base64url")}.y`;
const valido = { iss: "https://accounts.google.com", aud: "meu-id", exp: 2000, sub: "123", email: "Ana@Gmail.com", email_verified: true, name: "Ana Souza" };

describe("Login com Google", () => {
  it("aceita token certo e deixa o e-mail em minúsculas", () => {
    expect(lerIdToken(token(valido), "meu-id", 1000)).toEqual({ sub: "123", email: "ana@gmail.com", nome: "Ana Souza" });
  });
  it("recusa outro app, token vencido, outro emissor e e-mail não verificado", () => {
    expect(lerIdToken(token(valido), "outro-id", 1000)).toBeNull();
    expect(lerIdToken(token(valido), "meu-id", 3000)).toBeNull();
    expect(lerIdToken(token({ ...valido, iss: "https://evil.com" }), "meu-id", 1000)).toBeNull();
    expect(lerIdToken(token({ ...valido, email_verified: false }), "meu-id", 1000)).toBeNull();
    expect(lerIdToken("lixo", "meu-id", 1000)).toBeNull();
  });
});

describe("Senha do app", () => {
  it("pede 8 caracteres com letras e números", () => {
    expect(problemaNaSenha("abc123")).not.toBeNull();
    expect(problemaNaSenha("abcdefgh")).not.toBeNull();
    expect(problemaNaSenha("12345678")).not.toBeNull();
    expect(problemaNaSenha("salao2026")).toBeNull();
  });
});

describe("Quando ela pode gerar o Pix", () => {
  const p = (status: "em_teste" | "ativa" | "em_atraso" | "suspensa" | "cancelada", proximo = "2026-12-29", cancelar = 0) => ({
    status,
    proximo_vencimento: proximo,
    cancelar_no_vencimento: cancelar,
  });
  it("em teste ou ativa: só nos 7 dias antes do vencimento", () => {
    expect(vencimentoParaPagar(p("em_teste"), "2026-12-19")).toBeNull();
    expect(vencimentoParaPagar(p("em_teste"), "2026-12-22")).toBe("2026-12-29");
    expect(vencimentoParaPagar(p("ativa"), "2026-12-25")).toBe("2026-12-29");
  });
  it("em atraso: paga o vencimento que passou", () => {
    expect(vencimentoParaPagar(p("em_atraso", "2026-12-20"), "2026-12-23")).toBe("2026-12-20");
  });
  it("suspensa ou cancelada: paga uma mensalidade que vence hoje", () => {
    expect(vencimentoParaPagar(p("suspensa", "2026-11-01"), "2026-12-23")).toBe("2026-12-23");
    expect(vencimentoParaPagar(p("cancelada", "2026-11-01"), "2026-12-23")).toBe("2026-12-23");
  });
  it("com cancelamento agendado, não gera", () => {
    expect(vencimentoParaPagar(p("ativa", "2026-12-25", 1), "2026-12-24")).toBeNull();
  });
});
