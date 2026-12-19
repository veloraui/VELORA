import { Hono } from "hono";
import type { Context } from "hono";
import type { AppEnv } from "../env";
import { registrar } from "../lib/auditoria";
import { hashCpf } from "../lib/cripto";
import {
  cpfValido,
  datasIniciais,
  emailValido,
  hojeRecife,
  problemaNoSlug,
  slugDe,
  somenteDigitos,
  STATUS,
  telefoneValido,
  type Status,
} from "../lib/regras";

// Rotas da Fase 2. Todas exigem sessão (o index.ts monta este arquivo depois do controle de sessão).

type Profissional = {
  id: string;
  nome: string;
  email: string;
  cpf: string;
  telefone: string | null;
  slug: string;
  status: Status;
  origem: "admin" | "site";
  fim_do_teste: string;
  dia_ancora: number;
  proximo_vencimento: string;
  suspensa_em: string | null;
  cancelada_em: string | null;
  apagar_em: string | null;
  criada_em: string;
  atualizada_em: string;
};

const rotas = new Hono<AppEnv>();

const erro = (c: Context<AppEnv>, status: 400 | 404 | 409, mensagem: string, codigo?: string) =>
  c.json({ erro: mensagem, codigo }, status);

const texto = (v: unknown, max = 300) => (typeof v === "string" ? v.trim().slice(0, max) : "");

async function corpo(c: Context<AppEnv>): Promise<Record<string, unknown>> {
  try {
    const b = await c.req.json();
    return b && typeof b === "object" ? (b as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

const buscarPorId = (c: Context<AppEnv>, id: string) =>
  c.env.DB.prepare(`SELECT * FROM profissionais WHERE id = ?`).bind(id).first<Profissional>();

/** Confere os dados comuns ao cadastro e à edição. Devolve a mensagem de erro ou os dados limpos. */
async function validarDados(
  c: Context<AppEnv>,
  b: Record<string, unknown>,
  idAtual: string | null,
): Promise<string | { nome: string; email: string; telefone: string | null; slug: string }> {
  const nome = texto(b.nome, 120);
  const email = texto(b.email, 200).toLowerCase();
  const telefone = somenteDigitos(texto(b.telefone, 30));
  const slug = texto(b.slug, 60).toLowerCase();
  if (nome.length < 2) return "Informe o nome da profissional.";
  if (!emailValido(email)) return "Informe um e-mail válido.";
  if (!telefoneValido(telefone)) return "O telefone precisa ter DDD e 8 ou 9 dígitos.";
  const problemaSlug = problemaNoSlug(slug);
  if (problemaSlug) return problemaSlug;

  const conflito = await c.env.DB.prepare(
    `SELECT email, slug FROM profissionais WHERE (email = ? OR slug = ?) AND id IS NOT ?`,
  )
    .bind(email, slug, idAtual)
    .first<{ email: string; slug: string }>();
  if (conflito?.email === email) return "Já existe uma profissional com esse e-mail.";
  if (conflito?.slug === slug) return "Esse endereço já está em uso por outra profissional.";
  return { nome, email, telefone: telefone || null, slug };
}

// ---------- Lista e busca ----------

rotas.get("/", async (c) => {
  const porPagina = 25;
  const pagina = Math.max(1, Number(c.req.query("pagina")) || 1);
  const status = c.req.query("status");
  const busca = (c.req.query("busca") ?? "").trim().slice(0, 100);

  const condicoes: string[] = [];
  const params: (string | number)[] = [];
  if (status && (STATUS as readonly string[]).includes(status)) {
    condicoes.push("status = ?");
    params.push(status);
  }
  if (busca) {
    const curinga = `%${busca.toLowerCase().replace(/[\\%_]/g, (x) => "\\" + x)}%`;
    const partes = ["lower(nome) LIKE ? ESCAPE '\\'", "email LIKE ? ESCAPE '\\'", "slug LIKE ? ESCAPE '\\'"];
    params.push(curinga, curinga, curinga);
    const digitos = somenteDigitos(busca);
    // CPF ou telefone, com ou sem pontuação.
    if (digitos.length >= 3 && /^[\d.\-\s()]+$/.test(busca)) {
      partes.push("cpf LIKE ?", "telefone LIKE ?");
      params.push(`%${digitos}%`, `%${digitos}%`);
    }
    condicoes.push(`(${partes.join(" OR ")})`);
  }
  const onde = condicoes.length ? `WHERE ${condicoes.join(" AND ")}` : "";

  const [itens, total, contagens] = await Promise.all([
    c.env.DB.prepare(
      `SELECT id, nome, email, slug, status, fim_do_teste, proximo_vencimento, criada_em,
         (SELECT MAX(paga_em) FROM cobrancas WHERE profissional_id = profissionais.id AND status = 'paga') AS ultimo_pagamento
       FROM profissionais ${onde} ORDER BY nome COLLATE NOCASE LIMIT ? OFFSET ?`,
    )
      .bind(...params, porPagina, (pagina - 1) * porPagina)
      .all(),
    c.env.DB.prepare(`SELECT COUNT(*) AS n FROM profissionais ${onde}`)
      .bind(...params)
      .first<{ n: number }>(),
    c.env.DB.prepare(`SELECT status, COUNT(*) AS n FROM profissionais GROUP BY status`).all<{ status: Status; n: number }>(),
  ]);

  const porStatus = Object.fromEntries(STATUS.map((s) => [s, 0])) as Record<Status, number>;
  for (const r of contagens.results) porStatus[r.status] = r.n;
  return c.json({ itens: itens.results, total: total?.n ?? 0, pagina, porPagina, porStatus });
});

// Sugere um endereço livre a partir do nome, ou confere se um endereço está livre.
rotas.get("/slug", async (c) => {
  const pedido = slugDe(c.req.query("slug") || c.req.query("nome") || "");
  const ignorar = c.req.query("ignorar") || null;
  const ocupado = async (s: string) =>
    !!(await c.env.DB.prepare(`SELECT 1 FROM profissionais WHERE slug = ? AND id IS NOT ?`).bind(s, ignorar).first());

  if (c.req.query("slug")) {
    const problema = problemaNoSlug(pedido) ?? ((await ocupado(pedido)) ? "Esse endereço já está em uso." : null);
    return c.json({ slug: pedido, disponivel: !problema, problema });
  }
  let base = pedido.length >= 3 ? pedido : `${pedido}-studio`.replace(/^-/, "");
  if (problemaNoSlug(base)) base = `${base}-studio`.slice(0, 40);
  let sugestao = base;
  for (let n = 2; (await ocupado(sugestao)) && n < 100; n++) sugestao = `${base.slice(0, 36)}-${n}`;
  return c.json({ slug: sugestao, disponivel: true, problema: null });
});

// ---------- Cadastro ----------

rotas.post("/", async (c) => {
  const b = await corpo(c);
  const dados = await validarDados(c, b, null);
  if (typeof dados === "string") return erro(c, 400, dados);

  const cpf = somenteDigitos(texto(b.cpf, 20));
  if (!cpfValido(cpf)) return erro(c, 400, "CPF inválido. Confira os números.");
  if (await c.env.DB.prepare(`SELECT 1 FROM profissionais WHERE cpf = ?`).bind(cpf).first()) {
    return erro(c, 409, "Já existe uma profissional com esse CPF.");
  }

  const cpfHash = await hashCpf(cpf, c.env.CHAVE_CRIPTO);
  const jaTeveTeste = !!(await c.env.DB.prepare(`SELECT 1 FROM cpfs_com_teste WHERE cpf_hash = ?`).bind(cpfHash).first());
  const semTeste = b.semTeste === true;
  if (jaTeveTeste && !semTeste) {
    return erro(
      c,
      409,
      "Esse CPF já usou o teste grátis. Ela pode ser cadastrada sem teste, com a primeira mensalidade vencendo hoje.",
      "cpf_ja_usou_teste",
    );
  }

  const agora = new Date().toISOString();
  const hoje = hojeRecife();
  const datas = datasIniciais(hoje, !semTeste);
  const id = crypto.randomUUID();

  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO profissionais
         (id, nome, email, cpf, telefone, slug, status, origem, fim_do_teste, dia_ancora, proximo_vencimento, criada_em, atualizada_em)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'admin', ?, ?, ?, ?, ?)`,
    ).bind(
      id,
      dados.nome,
      dados.email,
      cpf,
      dados.telefone,
      dados.slug,
      datas.status,
      datas.fimDoTeste,
      datas.diaAncora,
      datas.proximoVencimento,
      agora,
      agora,
    ),
    c.env.DB.prepare(
      `INSERT INTO historico_status (profissional_id, de, para, quando, origem, motivo) VALUES (?, NULL, ?, ?, 'socio', ?)`,
    ).bind(id, datas.status, agora, semTeste ? "Cadastrada pelos sócios, sem teste grátis" : "Cadastrada pelos sócios"),
    // Só marca o CPF quando ela ganha o teste.
    ...(semTeste
      ? []
      : [c.env.DB.prepare(`INSERT OR IGNORE INTO cpfs_com_teste (cpf_hash, primeiro_teste_em) VALUES (?, ?)`).bind(cpfHash, agora)]),
  ]);

  await registrar(c, "profissional_cadastrada", {
    profissionalId: id,
    depois: { nome: dados.nome, email: dados.email, slug: dados.slug, status: datas.status, fim_do_teste: datas.fimDoTeste },
  });
  return c.json({ id }, 201);
});

// ---------- Ficha ----------

rotas.get("/:id", async (c) => {
  const id = c.req.param("id");
  const p = await buscarPorId(c, id);
  if (!p) return erro(c, 404, "Profissional não encontrada.");
  const [historico, anotacoes, cobrancas] = await Promise.all([
    c.env.DB.prepare(`SELECT id, de, para, quando, origem, motivo FROM historico_status WHERE profissional_id = ? ORDER BY id DESC`)
      .bind(id)
      .all(),
    c.env.DB.prepare(`SELECT id, texto, autor, quando FROM anotacoes WHERE profissional_id = ? ORDER BY id DESC`)
      .bind(id)
      .all(),
    c.env.DB.prepare(
      `SELECT id, tipo, competencia, valor_centavos, vencimento, valida_ate, status, gateway, pix_copia_cola, pix_link, paga_em, motivo, criada_em
       FROM cobrancas WHERE profissional_id = ? ORDER BY criada_em DESC`,
    )
      .bind(id)
      .all(),
  ]);
  return c.json({ profissional: p, historico: historico.results, anotacoes: anotacoes.results, cobrancas: cobrancas.results });
});

rotas.post("/:id/editar", async (c) => {
  const id = c.req.param("id");
  const p = await buscarPorId(c, id);
  if (!p) return erro(c, 404, "Profissional não encontrada.");
  const dados = await validarDados(c, await corpo(c), id);
  if (typeof dados === "string") return erro(c, 400, dados);

  const antes: Record<string, unknown> = {};
  const depois: Record<string, unknown> = {};
  for (const campo of ["nome", "email", "telefone", "slug"] as const) {
    if (p[campo] !== dados[campo]) {
      antes[campo] = p[campo];
      depois[campo] = dados[campo];
    }
  }
  if (Object.keys(depois).length === 0) return c.json({ ok: true, alterado: false });

  await c.env.DB.prepare(`UPDATE profissionais SET nome = ?, email = ?, telefone = ?, slug = ?, atualizada_em = ? WHERE id = ?`)
    .bind(dados.nome, dados.email, dados.telefone, dados.slug, new Date().toISOString(), id)
    .run();
  await registrar(c, "profissional_editada", { profissionalId: id, antes, depois });
  return c.json({ ok: true, alterado: true });
});

// ---------- Suspender e reativar (manual, com motivo) ----------

async function mudarStatus(c: Context<AppEnv>, p: Profissional, para: Status, motivo: string) {
  const agora = new Date().toISOString();
  await c.env.DB.batch([
    c.env.DB.prepare(`UPDATE profissionais SET status = ?, suspensa_em = ?, atualizada_em = ? WHERE id = ? AND status = ?`).bind(
      para,
      para === "suspensa" ? agora : null,
      agora,
      p.id,
      p.status,
    ),
    c.env.DB.prepare(
      `INSERT INTO historico_status (profissional_id, de, para, quando, origem, motivo) VALUES (?, ?, ?, ?, 'socio', ?)`,
    ).bind(p.id, p.status, para, agora, motivo),
  ]);
}

rotas.post("/:id/suspender", async (c) => {
  const p = await buscarPorId(c, c.req.param("id"));
  if (!p) return erro(c, 404, "Profissional não encontrada.");
  const motivo = texto((await corpo(c)).motivo, 500);
  if (motivo.length < 3) return erro(c, 400, "Escreva o motivo da suspensão.");
  if (p.status === "suspensa") return erro(c, 409, "Ela já está suspensa.");
  if (p.status === "cancelada") return erro(c, 409, "Uma conta cancelada não pode ser suspensa.");

  await mudarStatus(c, p, "suspensa", motivo);
  await registrar(c, "profissional_suspensa", { profissionalId: p.id, antes: { status: p.status }, depois: { status: "suspensa" }, motivo });
  return c.json({ ok: true, status: "suspensa" });
});

rotas.post("/:id/reativar", async (c) => {
  const p = await buscarPorId(c, c.req.param("id"));
  if (!p) return erro(c, 404, "Profissional não encontrada.");
  const motivo = texto((await corpo(c)).motivo, 500);
  if (motivo.length < 3) return erro(c, 400, "Escreva o motivo da reativação.");
  if (p.status !== "suspensa") return erro(c, 409, "Só uma conta suspensa pode ser reativada.");

  // Volta ao status de antes da suspensão. Se o teste ainda não acabou, volta para Em teste.
  const anterior = await c.env.DB.prepare(
    `SELECT de FROM historico_status WHERE profissional_id = ? AND para = 'suspensa' ORDER BY id DESC LIMIT 1`,
  )
    .bind(p.id)
    .first<{ de: Status | null }>();
  let para: Status = anterior?.de && anterior.de !== "suspensa" && anterior.de !== "cancelada" ? anterior.de : "ativa";
  if (para === "em_teste" && hojeRecife() > p.fim_do_teste) para = "em_atraso";

  await mudarStatus(c, p, para, motivo);
  await registrar(c, "profissional_reativada", { profissionalId: p.id, antes: { status: p.status }, depois: { status: para }, motivo });
  return c.json({ ok: true, status: para });
});

// ---------- Anotações internas ----------

rotas.post("/:id/anotacoes", async (c) => {
  const p = await buscarPorId(c, c.req.param("id"));
  if (!p) return erro(c, 404, "Profissional não encontrada.");
  const b = await corpo(c);
  const textoAnotacao = texto(b.texto, 2000);
  if (!textoAnotacao) return erro(c, 400, "Escreva a anotação.");
  // Como o login é único, quem escreve pode assinar a anotação com o próprio nome.
  const autor = texto(b.autor, 60) || null;
  await c.env.DB.prepare(`INSERT INTO anotacoes (profissional_id, texto, autor, quando) VALUES (?, ?, ?, ?)`)
    .bind(p.id, textoAnotacao, autor, new Date().toISOString())
    .run();
  await registrar(c, "anotacao_criada", { profissionalId: p.id, motivo: autor ? `por ${autor}` : null });
  return c.json({ ok: true }, 201);
});

export default rotas;
