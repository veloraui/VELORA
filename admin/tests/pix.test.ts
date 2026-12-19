import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { assinaturaValida, gateway } from "../worker/lib/pix";

const segredo = "segredo-de-teste";
function requisicao(dataId: string, requestId: string, ts: string, v1?: string) {
  const assinatura = v1 ?? createHmac("sha256", segredo).update(`id:${dataId.toLowerCase()};request-id:${requestId};ts:${ts};`).digest("hex");
  return new Request(`https://admin.exemplo/api/webhooks/mercadopago?data.id=${dataId}&type=payment`, {
    method: "POST",
    headers: { "x-signature": `ts=${ts},v1=${assinatura}`, "x-request-id": requestId },
  });
}

describe("assinatura do webhook do Mercado Pago", () => {
  it("aceita a assinatura certa", async () => {
    expect(await assinaturaValida(requisicao("123456", "req-1", "1704908010"), segredo, "123456")).toBe(true);
  });
  it("recusa assinatura errada, outro id ou sem segredo configurado", async () => {
    expect(await assinaturaValida(requisicao("123456", "req-1", "1704908010", "00".repeat(32)), segredo, "123456")).toBe(false);
    expect(await assinaturaValida(requisicao("123456", "req-1", "1704908010"), segredo, "999")).toBe(false);
    expect(await assinaturaValida(requisicao("123456", "req-1", "1704908010"), undefined, "123456")).toBe(false);
  });
});

describe("Pix simulado", () => {
  it("é usado no computador sem credenciais e gera um copia e cola marcado como teste", async () => {
    const gw = gateway({ AMBIENTE: "local", PAGAMENTOS: "mercadopago" } as never);
    expect(gw.modo).toBe("simulado");
    const pix = await gw.criarPix({ id: "abcdef12-0000", valorCentavos: 6990, competencia: "2026-12", validaAte: "2027-01-03", pagador: { nome: "Ana", email: "a@b.com", cpf: "52998224725" } });
    expect(pix.copiaCola).toContain("SIMULADO");
    expect(pix.copiaCola).toContain("69.90");
  });
  it("em produção usa o Mercado Pago", () => {
    expect(gateway({ AMBIENTE: "producao" } as never).modo).toBe("mercadopago");
  });
});
