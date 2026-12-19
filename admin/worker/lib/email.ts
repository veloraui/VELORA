import { modoEmails, type Env } from "../env";

// Envio de e-mails. No computador, os e-mails ficam só na "Caixa de saída" do painel.
// Em produção, vão pelo Resend. Cada e-mail tem uma chave: o mesmo aviso nunca sai duas vezes.

export type Email = { chave: string; profissionalId: string | null; para: string; assunto: string; html: string };

/** Devolve "enviado", "repetido" (já tinha saído) ou "falhou". */
export async function enviarEmail(env: Env, e: Email, agoraIso = new Date().toISOString()): Promise<"enviado" | "repetido" | "falhou"> {
  const modo = modoEmails(env);
  const r = await env.DB.prepare(
    `INSERT OR IGNORE INTO emails (chave, profissional_id, para, assunto, html, modo, status, criado_em)
     VALUES (?, ?, ?, ?, ?, ?, 'enviado', ?)`,
  )
    .bind(e.chave, e.profissionalId, e.para, e.assunto, e.html, modo, agoraIso)
    .run();
  if (r.meta.changes !== 1) return "repetido";
  if (modo === "simulado") return "enviado";

  try {
    if (!env.RESEND_API_KEY) throw new Error("RESEND_API_KEY não configurada");
    const resp = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
        "Idempotency-Key": e.chave.slice(0, 256),
      },
      body: JSON.stringify({
        from: env.EMAIL_REMETENTE || "Vélora <nao-responda@veloraui.com.br>",
        to: [e.para],
        subject: e.assunto,
        html: e.html,
      }),
    });
    if (!resp.ok) throw new Error(`Resend respondeu ${resp.status}: ${(await resp.text()).slice(0, 300)}`);
    return "enviado";
  } catch (erro) {
    // Apaga a chave para a próxima execução tentar de novo, e guarda a falha para consulta.
    await env.DB.batch([
      env.DB.prepare(`DELETE FROM emails WHERE chave = ?`).bind(e.chave),
      env.DB.prepare(
        `INSERT INTO emails (chave, profissional_id, para, assunto, html, modo, status, erro, criado_em)
         VALUES (?, ?, ?, ?, ?, ?, 'falhou', ?, ?)`,
      ).bind(`falha:${e.chave}:${agoraIso}`, e.profissionalId, e.para, e.assunto, e.html, modo, String(erro).slice(0, 500), agoraIso),
    ]);
    return "falhou";
  }
}
