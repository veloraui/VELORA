import { Hono } from "hono";
import { hojeRecife } from "../../../admin/worker/lib/regras";
import type { Context } from "hono";
import type { AppEnv } from "../env";
import { urlNaPagina } from "../env";
import {
  bytesAleatorios,
  paraBase64Url,
  sha256Hex,
} from "../../../admin/worker/lib/cripto";

// Fase D: pesquisa de satisfação (lado da profissional) e exportação dos contatos.

const rotas = new Hono<AppEnv>();
type C = Context<AppEnv>;
const erro = (c: C, status: 400 | 403 | 404 | 409, mensagem: string) =>
  c.json({ erro: mensagem }, status);
const pid = (c: C) => c.get("prof").id;
export const DIAS_PARA_RESPONDER = 30;

// Cria (ou renova) o link da pesquisa de um atendimento já feito. Renovar invalida o link anterior.
rotas.post("/agendamentos/:id/pesquisa", async (c) => {
  const ag = await c.env.DB.prepare(
    `SELECT id, cliente_id, status FROM agendamentos WHERE id = ? AND profissional_id = ?`,
  )
    .bind(c.req.param("id"), pid(c))
    .first<{ id: string; cliente_id: string; status: string }>();
  if (!ag) return erro(c, 404, "Horário não encontrado.");
  if (ag.status !== "concluido")
    return erro(
      c,
      409,
      "A pesquisa é para depois do atendimento. Marque como Atendida primeiro.",
    );
  const atual = await c.env.DB.prepare(
    `SELECT id, respondida_em FROM pesquisas WHERE agendamento_id = ?`,
  )
    .bind(ag.id)
    .first<{ id: string; respondida_em: string | null }>();
  if (atual?.respondida_em)
    return erro(
      c,
      409,
      "Essa cliente já respondeu a pesquisa deste atendimento.",
    );
  const token = paraBase64Url(bytesAleatorios(24));
  const hash = await sha256Hex(token);
  const agora = new Date();
  const expira = new Date(
    agora.getTime() + DIAS_PARA_RESPONDER * 86400000,
  ).toISOString();
  if (atual) {
    await c.env.DB.prepare(
      `UPDATE pesquisas SET token_hash = ?, expira_em = ? WHERE id = ?`,
    )
      .bind(hash, expira, atual.id)
      .run();
  } else {
    await c.env.DB.prepare(
      `INSERT INTO pesquisas (id, profissional_id, agendamento_id, cliente_id, token_hash, criada_em, expira_em) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        crypto.randomUUID(),
        pid(c),
        ag.id,
        ag.cliente_id,
        hash,
        agora.toISOString(),
        expira,
      )
      .run();
  }
  return c.json({
    link: urlNaPagina(c.env, c.get("prof").slug, `pesquisa/${token}`),
  });
});

type Avaliacao = {
  id: string;
  nota: number;
  comentario: string | null;
  cliente_permite_publicar: number;
  mostrar_na_pagina: number;
  respondida_em: string;
  cliente_nome: string;
  servico_nome: string;
  data: string;
};

rotas.get("/avaliacoes", async (c) => {
  const [itens, enviadas] = await Promise.all([
    c.env.DB.prepare(
      `SELECT p.id, p.nota, p.comentario, p.cliente_permite_publicar, p.mostrar_na_pagina, p.respondida_em, cl.nome AS cliente_nome, a.servico_nome, a.data
       FROM pesquisas p JOIN agendamentos a ON a.id = p.agendamento_id JOIN clientes cl ON cl.id = p.cliente_id
       WHERE p.profissional_id = ? AND p.respondida_em IS NOT NULL ORDER BY p.respondida_em DESC LIMIT 300`,
    )
      .bind(pid(c))
      .all<Avaliacao>(),
    c.env.DB.prepare(
      `SELECT COUNT(*) AS n FROM pesquisas WHERE profissional_id = ? AND respondida_em IS NULL AND expira_em > ?`,
    )
      .bind(pid(c), new Date().toISOString())
      .first<{ n: number }>(),
  ]);
  const notas = itens.results.map((i) => i.nota);
  return c.json({
    total: notas.length,
    media: notas.length
      ? Math.round((notas.reduce((s, n) => s + n, 0) / notas.length) * 10) / 10
      : null,
    distribuicao: [1, 2, 3, 4, 5].map(
      (n) => notas.filter((x) => x === n).length,
    ),
    aguardando: enviadas?.n ?? 0,
    itens: itens.results,
  });
});

// Mostrar ou esconder um comentário na página pública (só se a cliente deixou).
rotas.post("/avaliacoes/:id", async (c) => {
  let b: Record<string, unknown> = {};
  try {
    b = (await c.req.json()) as Record<string, unknown>;
  } catch {
    /* sem corpo */
  }
  const r = await c.env.DB.prepare(
    `UPDATE pesquisas SET mostrar_na_pagina = ? WHERE id = ? AND profissional_id = ? AND respondida_em IS NOT NULL AND (cliente_permite_publicar = 1 OR ? = 0)`,
  )
    .bind(
      b.mostrar === true ? 1 : 0,
      c.req.param("id"),
      pid(c),
      b.mostrar === true ? 1 : 0,
    )
    .run();
  if (r.meta.changes !== 1)
    return erro(
      c,
      409,
      "Só dá para mostrar na página quando a cliente permitiu.",
    );
  return c.json({ ok: true });
});

// ---------- Contatos ----------

export const csv = (v: unknown) => {
  const t = v === null || v === undefined ? "" : String(v);
  // Evita que o Excel trate o texto como fórmula (=, +, -, @).
  const seguro = /^[=+\-@\t\r]/.test(t) ? `'${t}` : t;
  return /[;"\n\r]/.test(seguro) ? `"${seguro.replace(/"/g, '""')}"` : seguro;
};
const telefoneBonito = (t: string) =>
  t.length === 11 ? t.replace(/^(\d{2})(\d{5})(\d{4})$/, "($1) $2-$3") : t;

rotas.get("/contatos.csv", async (c) => {
  // No "Ver como" o admin não leva os contatos das clientes embora.
  if (c.get("somenteLeitura"))
    return erro(
      c,
      403,
      "No modo somente leitura não dá para exportar os contatos.",
    );
  const r = await c.env.DB.prepare(
    `SELECT c.nome, c.telefone, c.email, c.aniversario, c.criado_em,
       (SELECT MAX(a.data) FROM agendamentos a WHERE a.cliente_id = c.id AND a.status = 'concluido') AS ultima_visita,
       (SELECT COUNT(*) FROM agendamentos a WHERE a.cliente_id = c.id AND a.status = 'concluido') AS atendimentos,
       (SELECT COALESCE(SUM(a.preco_centavos), 0) FROM agendamentos a WHERE a.cliente_id = c.id AND a.status = 'concluido') AS total
     FROM clientes c WHERE c.profissional_id = ? ORDER BY c.nome COLLATE NOCASE`,
  )
    .bind(pid(c))
    .all<{
      nome: string;
      telefone: string;
      email: string | null;
      aniversario: string | null;
      criado_em: string;
      ultima_visita: string | null;
      atendimentos: number;
      total: number;
    }>();
  const linhas = [
    [
      "Nome",
      "WhatsApp",
      "E-mail",
      "Aniversário",
      "Última visita",
      "Atendimentos",
      "Total gasto (R$)",
      "Cliente desde",
    ].join(";"),
    ...r.results.map((x) =>
      [
        x.nome,
        telefoneBonito(x.telefone),
        x.email,
        x.aniversario
          ? `${x.aniversario.slice(3)}/${x.aniversario.slice(0, 2)}`
          : "",
        x.ultima_visita ? x.ultima_visita.split("-").reverse().join("/") : "",
        x.atendimentos,
        (x.total / 100).toFixed(2).replace(".", ","),
        hojeRecife(new Date(x.criado_em)).split("-").reverse().join("/"),
      ]
        .map(csv)
        .join(";"),
    ),
  ];
  // BOM no início para o Excel abrir os acentos certos.
  return new Response("\uFEFF" + linhas.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="clientes-velora.csv"`,
      "Cache-Control": "no-store",
    },
  });
});

export default rotas;
