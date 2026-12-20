import { Hono } from "hono";
import type { Context } from "hono";
import type { AppEnv } from "../env";
import { registrar } from "../lib/auditoria";
import { lerConfig } from "../lib/config";
import { bytesAleatorios, hashCpf, paraBase64Url, sha256Hex } from "../lib/cripto";
import { enviarRedefinicao } from "../lib/redefinicao";
import {
  cpfValido,
  datasIniciais,
  emailValido,
  hojeRecife,
  problemaNoSlug,
  somarDias,
  somarMeses,
  slugDe,
  somenteDigitos,
  STATUS,
  whatsappValido,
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
  cancelar_no_vencimento: number;
  excluida_em: string | null;
  senha_hash: string | null;
  google_sub: string | null;
  ultimo_acesso_em: string | null;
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
): Promise<string | { nome: string; email: string; telefone: string; slug: string }> {
  const nome = texto(b.nome, 120);
  const email = texto(b.email, 200).toLowerCase();
  const telefone = somenteDigitos(texto(b.telefone, 30));
  const slug = texto(b.slug, 60).toLowerCase();
  if (nome.length < 2) return "Informe o nome da profissional.";
  if (!emailValido(email)) return "Informe um e-mail válido.";
  if (!whatsappValido(telefone)) return "Informe o WhatsApp com DDD, por exemplo (81) 99999-9999.";
  const problemaSlug = problemaNoSlug(slug);
  if (problemaSlug) return problemaSlug;

  const conflito = await c.env.DB.prepare(
    `SELECT email, slug FROM profissionais WHERE (email = ? OR slug = ?) AND id IS NOT ?`,
  )
    .bind(email, slug, idAtual)
    .first<{ email: string; slug: string }>();
  if (conflito?.email === email) return "Já existe uma profissional com esse e-mail.";
  if (conflito?.slug === slug) return "Esse endereço já está em uso por outra profissional.";
  return { nome, email, telefone, slug };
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
  const datas = datasIniciais(hoje, !semTeste, (await lerConfig(c.env)).dias_teste);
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
      `SELECT id, tipo, competencia, valor_centavos, vencimento, valida_ate, status, gateway, pix_copia_cola, pix_link, paga_em, baixa_manual, motivo, criada_em
       FROM cobrancas WHERE profissional_id = ? ORDER BY criada_em DESC`,
    )
      .bind(id)
      .all(),
  ]);
  const { senha_hash, google_sub, ...publico } = p;
  const acesso = { temSenha: !!senha_hash, temGoogle: !!google_sub, ultimoAcesso: p.ultimo_acesso_em };
  return c.json({ profissional: publico, acesso, historico: historico.results, anotacoes: anotacoes.results, cobrancas: cobrancas.results });
});

rotas.post("/:id/editar", async (c) => {
  const id = c.req.param("id");
  const p = await buscarPorId(c, id);
  if (!p) return erro(c, 404, "Profissional não encontrada.");
  if (p.excluida_em) return erro(c, 409, "Essa conta foi excluída de vez e não pode mais ser alterada.");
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
  if (p.excluida_em) return erro(c, 409, "Essa conta foi excluída de vez e não pode mais ser alterada.");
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
  if (p.excluida_em) return erro(c, 409, "Essa conta foi excluída de vez e não pode mais ser alterada.");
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
  if (p.excluida_em) return erro(c, 409, "Essa conta foi excluída de vez e não pode mais ser alterada.");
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

// ---------- Ações manuais da Fase 4 ----------

const carregar = async (c: Context<AppEnv>) => {
  const p = await buscarPorId(c, c.req.param("id") ?? "");
  if (!p) return { falha: erro(c, 404, "Profissional não encontrada.") };
  if (p.excluida_em) return { falha: erro(c, 409, "Essa conta foi excluída de vez e não pode mais ser alterada.") };
  return { p };
};
const inteiro = (v: unknown) => (typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN);
const dataBr = (iso: string) => iso.split("-").reverse().join("/");
// Estender teste: empurra o fim do teste e o vencimento passa a ser o novo fim (novo dia âncora).
rotas.post("/:id/estender-teste", async (c) => {
  const { p, falha } = await carregar(c);
  if (!p) return falha;
  const b = await corpo(c);
  const dias = inteiro(b.dias);
  const motivo = texto(b.motivo, 500);
  if (!Number.isInteger(dias) || dias < 1 || dias > 60) return erro(c, 400, "Escolha de 1 a 60 dias.");
  if (motivo.length < 3) return erro(c, 400, "Escreva o motivo.");
  if (p.status !== "em_teste") return erro(c, 409, "Só dá para estender o teste de quem ainda está Em teste.");

  const fim = somarDias(p.fim_do_teste, dias);
  const agora = new Date().toISOString();
  await c.env.DB.batch([
    c.env.DB.prepare(
      `UPDATE profissionais SET fim_do_teste = ?, dia_ancora = ?, proximo_vencimento = ?, atualizada_em = ? WHERE id = ?`,
    ).bind(fim, Number(fim.slice(8, 10)), fim, agora, p.id),
    // Um Pix já gerado para o fim antigo do teste deixa de valer.
    c.env.DB.prepare(`UPDATE cobrancas SET status = 'cancelada' WHERE profissional_id = ? AND status = 'pendente'`).bind(p.id),
  ]);
  await registrar(c, "teste_estendido", {
    profissionalId: p.id,
    antes: { fim_do_teste: p.fim_do_teste, proximo_vencimento: p.proximo_vencimento },
    depois: { fim_do_teste: fim, proximo_vencimento: fim, dias },
    motivo,
  });
  return c.json({ ok: true, fimDoTeste: fim });
});

// Cortesia: N meses sem cobrança. O vencimento avança N meses no mesmo dia âncora e a conta fica Ativa.
rotas.post("/:id/cortesia", async (c) => {
  const { p, falha } = await carregar(c);
  if (!p) return falha;
  const b = await corpo(c);
  const meses = inteiro(b.meses);
  const motivo = texto(b.motivo, 500);
  if (!Number.isInteger(meses) || meses < 1 || meses > 12) return erro(c, 400, "Escolha de 1 a 12 meses.");
  if (motivo.length < 3) return erro(c, 400, "Escreva o motivo.");
  if (!["em_teste", "ativa", "em_atraso"].includes(p.status)) {
    return erro(c, 409, "Cortesia só vale para quem está Em teste, Ativa ou Em atraso. Para uma suspensa, reative antes.");
  }

  const proximo = somarMeses(p.proximo_vencimento, meses, p.dia_ancora);
  const agora = new Date().toISOString();
  const texto_ = `Cortesia de ${meses} ${meses === 1 ? "mês" : "meses"}: ${motivo}`;
  await c.env.DB.batch([
    c.env.DB.prepare(`UPDATE profissionais SET status = 'ativa', proximo_vencimento = ?, atualizada_em = ? WHERE id = ?`).bind(
      proximo,
      agora,
      p.id,
    ),
    c.env.DB.prepare(`UPDATE cobrancas SET status = 'cancelada' WHERE profissional_id = ? AND status = 'pendente' AND vencimento < ?`).bind(
      p.id,
      proximo,
    ),
    ...(p.status !== "ativa"
      ? [
          c.env.DB.prepare(
            `INSERT INTO historico_status (profissional_id, de, para, quando, origem, motivo) VALUES (?, ?, 'ativa', ?, 'socio', ?)`,
          ).bind(p.id, p.status, agora, texto_),
        ]
      : []),
  ]);
  await registrar(c, "cortesia_dada", {
    profissionalId: p.id,
    antes: { status: p.status, proximo_vencimento: p.proximo_vencimento },
    depois: { status: "ativa", proximo_vencimento: proximo, meses },
    motivo,
  });
  return c.json({ ok: true, proximoVencimento: proximo });
});

// Cancelamento pedido pela profissional: usa até o fim do período pago e cancela no vencimento.
rotas.post("/:id/cancelamento", async (c) => {
  const { p, falha } = await carregar(c);
  if (!p) return falha;
  const b = await corpo(c);
  const motivo = texto(b.motivo, 500);
  if (motivo.length < 3) return erro(c, 400, "Escreva o motivo.");
  if (b.desfazer === true) {
    if (!p.cancelar_no_vencimento) return erro(c, 409, "Não há cancelamento agendado.");
    await c.env.DB.prepare(`UPDATE profissionais SET cancelar_no_vencimento = 0, atualizada_em = ? WHERE id = ?`)
      .bind(new Date().toISOString(), p.id)
      .run();
    await registrar(c, "cancelamento_desfeito", { profissionalId: p.id, motivo });
    return c.json({ ok: true });
  }
  if (p.status !== "em_teste" && p.status !== "ativa") return erro(c, 409, "Só dá para agendar o cancelamento de quem está Em teste ou Ativa.");
  if (p.cancelar_no_vencimento) return erro(c, 409, "O cancelamento já está agendado.");
  await c.env.DB.batch([
    c.env.DB.prepare(`UPDATE profissionais SET cancelar_no_vencimento = 1, atualizada_em = ? WHERE id = ?`).bind(new Date().toISOString(), p.id),
    // O Pix do próximo vencimento, se já saiu, deixa de valer.
    c.env.DB.prepare(`UPDATE cobrancas SET status = 'cancelada' WHERE profissional_id = ? AND status = 'pendente'`).bind(p.id),
  ]);
  await registrar(c, "cancelamento_agendado", {
    profissionalId: p.id,
    depois: { cancela_em: p.proximo_vencimento },
    motivo: `${motivo} (cancela em ${dataBr(p.proximo_vencimento)})`,
  });
  return c.json({ ok: true, cancelaEm: p.proximo_vencimento });
});

// Manda para a profissional um link de criar ou redefinir a senha do app (vale 2 dias, uma vez só).
rotas.post("/:id/redefinir-senha", async (c) => {
  const { p, falha } = await carregar(c);
  if (!p) return falha;
  if (p.status === "cancelada") return erro(c, 409, "A conta está cancelada. Ela só volta a entrar no app depois de pagar.");
  // No computador, o app da profissional roda em localhost:8788 (pasta app/, npm run dev).
  const urlApp = c.env.AMBIENTE === "local" ? "http://localhost:8788" : c.env.URL_APP || "https://app.veloraui.com.br";
  const r = await enviarRedefinicao(c.env, p, "admin", urlApp);
  if (r.resultado === "limite") return erro(c, 409, "Já saíram 3 links na última hora para esta conta. Espere um pouco antes de mandar outro.");
  if (r.resultado === "falhou") return erro(c, 409, "O e-mail não saiu. Veja o motivo em E-mails e tente de novo.");
  await registrar(c, "redefinicao_senha_enviada", { profissionalId: p.id, depois: { para: p.email, criar_senha: !p.senha_hash } });
  return c.json({ ok: true, para: p.email, link: c.env.AMBIENTE === "local" ? r.link : null });
});

// "Ver como a profissional": código de uso único (60 segundos) que o app troca por uma sessão
// somente leitura de 15 minutos. A trava de leitura fica na API do app.
rotas.post("/:id/ver-como", async (c) => {
  const { p, falha } = await carregar(c);
  if (!p) return falha;
  if (p.excluida_em) return erro(c, 409, "A conta foi excluída. Não há o que ver.");
  let b: Record<string, unknown> = {};
  try {
    b = (await c.req.json()) as Record<string, unknown>;
  } catch {
    /* sem corpo */
  }
  const motivo = typeof b.motivo === "string" ? b.motivo.trim().slice(0, 200) : "";
  if (motivo.length < 3) return erro(c, 400, "Diga em poucas palavras o motivo (ex.: suporte sobre a agenda).");
  const email =
    c.get("emailAccess") || (await c.env.DB.prepare(`SELECT email FROM conta_admin WHERE id = 1`).first<{ email: string }>())?.email || "admin";
  const codigo = paraBase64Url(bytesAleatorios(32));
  const agora = Date.now();
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO codigos_ver_como (codigo_hash, profissional_id, admin_email, motivo, criado_em, expira_em) VALUES (?, ?, ?, ?, ?, ?)`,
    ).bind(await sha256Hex(codigo), p.id, email, motivo, new Date(agora).toISOString(), new Date(agora + 60_000).toISOString()),
    c.env.DB.prepare(`DELETE FROM codigos_ver_como WHERE expira_em < ?`).bind(new Date(agora - 86_400_000).toISOString()),
  ]);
  await registrar(c, "ver_como_iniciado", { profissionalId: p.id, motivo });
  const urlApp = c.env.AMBIENTE === "local" ? "http://localhost:8788" : c.env.URL_APP || "https://app.veloraui.com.br";
  return c.json({ url: `${urlApp}/api/ver-como?codigo=${codigo}` });
});

export default rotas;
