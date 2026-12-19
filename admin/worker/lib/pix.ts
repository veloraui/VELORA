import { modoPagamentos, type Env } from "../env";

// Gera e consulta cobranças Pix. No computador tudo é simulado; em produção usa o Mercado Pago.
// O resto do sistema só conhece esta interface, para facilitar trocar de gateway no futuro.

export type DadosCobranca = {
  id: string;
  valorCentavos: number;
  competencia: string;
  validaAte: string; // AAAA-MM-DD
  pagador: { nome: string; email: string; cpf: string };
};

export type PixCriado = { idPagamento: string | null; copiaCola: string; qrBase64: string | null; link: string | null };

export type Consulta = { aprovado: boolean; valorCentavos: number; referencia: string | null; status: string };

export interface Gateway {
  modo: "simulado" | "mercadopago";
  criarPix(d: DadosCobranca): Promise<PixCriado>;
  consultar(idPagamento: string): Promise<Consulta>;
}

const simulado: Gateway = {
  modo: "simulado",
  async criarPix(d) {
    // Imita um "copia e cola" de verdade, mas qualquer app de banco recusa: é só para testes.
    const valor = (d.valorCentavos / 100).toFixed(2);
    return {
      idPagamento: null,
      copiaCola: `00020126580014br.gov.bcb.pix0136SIMULADO-VELORA-${d.id.slice(0, 8)}52040000530398654${String(valor.length).padStart(2, "0")}${valor}5802BR5913VELORA TESTE6006RECIFE62070503***6304TESTE`,
      qrBase64: null,
      link: null,
    };
  },
  async consultar() {
    return { aprovado: false, valorCentavos: 0, referencia: null, status: "simulado" };
  },
};

const API_MP = "https://api.mercadopago.com";

function mercadoPago(env: Env): Gateway {
  const token = env.MP_ACCESS_TOKEN;
  const cabecalhos = () => {
    if (!token) throw new Error("MP_ACCESS_TOKEN não configurado");
    return { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  };
  return {
    modo: "mercadopago",
    async criarPix(d) {
      const [primeiro, ...resto] = d.pagador.nome.trim().split(/\s+/);
      const resp = await fetch(`${API_MP}/v1/payments`, {
        method: "POST",
        // A chave de idempotência é o ID da cobrança: repetir a chamada não cria outro Pix.
        headers: { ...cabecalhos(), "X-Idempotency-Key": d.id },
        body: JSON.stringify({
          transaction_amount: d.valorCentavos / 100,
          description: `Vélora · mensalidade ${d.competencia}`,
          payment_method_id: "pix",
          external_reference: d.id,
          // Vale até o fim do último dia da carência, no horário de Recife.
          date_of_expiration: `${d.validaAte}T23:59:59.000-03:00`,
          ...(env.URL_PUBLICA ? { notification_url: `${env.URL_PUBLICA.replace(/\/$/, "")}/api/webhooks/mercadopago` } : {}),
          payer: {
            email: d.pagador.email,
            first_name: primeiro,
            last_name: resto.join(" ") || undefined,
            identification: { type: "CPF", number: d.pagador.cpf },
          },
        }),
      });
      const corpo = (await resp.json().catch(() => ({}))) as {
        id?: number | string;
        message?: string;
        point_of_interaction?: { transaction_data?: { qr_code?: string; qr_code_base64?: string; ticket_url?: string } };
      };
      const t = corpo.point_of_interaction?.transaction_data;
      if (!resp.ok || !corpo.id || !t?.qr_code) {
        throw new Error(`Mercado Pago recusou o Pix (${resp.status}): ${corpo.message ?? "sem detalhes"}`);
      }
      return { idPagamento: String(corpo.id), copiaCola: t.qr_code, qrBase64: t.qr_code_base64 ?? null, link: t.ticket_url ?? null };
    },
    async consultar(idPagamento) {
      const resp = await fetch(`${API_MP}/v1/payments/${encodeURIComponent(idPagamento)}`, { headers: cabecalhos() });
      if (!resp.ok) throw new Error(`Mercado Pago não encontrou o pagamento ${idPagamento} (${resp.status})`);
      const p = (await resp.json()) as { status?: string; transaction_amount?: number; external_reference?: string | null };
      return {
        aprovado: p.status === "approved",
        valorCentavos: Math.round((p.transaction_amount ?? 0) * 100),
        referencia: p.external_reference ?? null,
        status: p.status ?? "desconhecido",
      };
    },
  };
}

export function gateway(env: Env): Gateway {
  return modoPagamentos(env) === "mercadopago" ? mercadoPago(env) : simulado;
}

/**
 * Confere a assinatura do webhook do Mercado Pago (cabeçalho x-signature: "ts=...,v1=...").
 * O texto assinado é "id:<data.id>;request-id:<x-request-id>;ts:<ts>;", com HMAC-SHA256 e a chave secreta do webhook.
 * Mesmo com a assinatura certa, o pagamento é sempre consultado na API antes de dar baixa.
 */
export async function assinaturaValida(req: Request, segredo: string | undefined, dataId: string): Promise<boolean> {
  if (!segredo) return false;
  const assinatura = req.headers.get("x-signature") ?? "";
  const requestId = req.headers.get("x-request-id") ?? "";
  const partes = Object.fromEntries(
    assinatura.split(",").map((p) => {
      const [k, ...v] = p.trim().split("=");
      return [k, v.join("=")];
    }),
  );
  if (!partes.ts || !partes.v1) return false;
  const id = /^[a-z0-9]+$/i.test(dataId) ? dataId.toLowerCase() : dataId;
  const manifesto = `id:${id};request-id:${requestId};ts:${partes.ts};`;
  const enc = new TextEncoder();
  const chave = await crypto.subtle.importKey("raw", enc.encode(segredo), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const h = new Uint8Array(await crypto.subtle.sign("HMAC", chave, enc.encode(manifesto)));
  const esperado = [...h].map((b) => b.toString(16).padStart(2, "0")).join("");
  if (esperado.length !== partes.v1.length) return false;
  let dif = 0;
  for (let i = 0; i < esperado.length; i++) dif |= esperado.charCodeAt(i) ^ partes.v1.charCodeAt(i);
  return dif === 0;
}
