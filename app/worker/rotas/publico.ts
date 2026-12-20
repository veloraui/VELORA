import { Hono } from "hono";
import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { AppEnv, Profissional } from "../env";
import { modoGoogle, urlApp, urlPagina } from "../env";
import { sha256Hex } from "../../../admin/worker/lib/cripto";
import {
  emailValido,
  somenteDigitos,
  whatsappValido,
} from "../../../admin/worker/lib/regras";
import {
  dataValida,
  horariosLivres,
  intervalosDoDia,
  inicioMinimo,
  minutosAte,
  paraHora,
  paraMinutos,
  somarDias,
  type Intervalo,
} from "../lib/agenda";
import { hoje } from "../lib/conta";
import { lerSemana, minutoAgoraRecife } from "../lib/disponibilidade";
import { concluir, contaSimulada, inicio } from "../lib/google";
import { CORES_PAGINA, lerPagina, type Pagina } from "../lib/pagina";
import {
  contaDoGoogle,
  criarSessaoCliente,
  encerrarSessaoCliente,
  lerSessaoCliente,
  opcoesCookie,
  type ContaCliente,
} from "../lib/cliente";

// Fase C: a página pública da profissional, onde a cliente final agenda sozinha,
// e o login da cliente (Google + WhatsApp obrigatório). Nada aqui usa a sessão da profissional.

const rotas = new Hono<AppEnv>();
type C = Context<AppEnv>;
const erro = (
  c: C,
  status: 400 | 401 | 403 | 404 | 409 | 429,
  mensagem: string,
  codigo?: string,
) => c.json({ erro: mensagem, codigo }, status);
const texto = (v: unknown, max = 300) =>
  typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "";
async function corpo(c: C): Promise<Record<string, unknown>> {
  try {
    const b = await c.req.json();
    return b && typeof b === "object" ? (b as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** Quantos horários marcados (no futuro) uma cliente pode ter ao mesmo tempo com a mesma profissional. */
export const MAX_MARCADOS_POR_CLIENTE = 3;
const slugOk = (s: unknown): s is string =>
  typeof s === "string" && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s) && s.length <= 40;

async function profissionalDoSlug(
  c: C,
  slug: string,
): Promise<Profissional | null> {
  if (!slugOk(slug)) return null;
  return c.env.DB.prepare(
    `SELECT * FROM profissionais WHERE slug = ? AND excluida_em IS NULL`,
  )
    .bind(slug)
    .first<Profissional>();
}

type Servico = {
  id: string;
  nome: string;
  duracao_min: number;
  preco_centavos: number;
};
const servicosAtivos = async (c: C, profId: string) =>
  (
    await c.env.DB.prepare(
      `SELECT id, nome, duracao_min, preco_centavos FROM servicos WHERE profissional_id = ? AND ativo = 1 ORDER BY nome COLLATE NOCASE`,
    )
      .bind(profId)
      .all<Servico>()
  ).results;

/** Por que a página não aceita agendamento agora (ou null se aceita). */
function motivoIndisponivel(
  p: Profissional,
  pagina: Pagina,
  temServicos: boolean,
  temHorarios: boolean,
): string | null {
  if (p.status === "suspensa" || p.status === "cancelada") return "conta";
  if (!pagina.ativa) return "pausada";
  if (!temServicos || !temHorarios) return "configurando";
  return null;
}

/** Horários livres de cada dia da janela, já com a antecedência mínima. Uma consulta para tudo. */
async function diasLivres(
  c: C,
  profId: string,
  pagina: Pagina,
  duracao: number,
) {
  const dia = await hoje(c.env);
  const agoraMin = minutoAgoraRecife();
  const ultimo = somarDias(dia, pagina.dias_a_frente - 1);
  const [semana, folgas, ocupados] = await Promise.all([
    lerSemana(c.env, profId),
    c.env.DB.prepare(
      `SELECT de, ate FROM folgas WHERE profissional_id = ? AND ate >= ? AND de <= ?`,
    )
      .bind(profId, dia, ultimo)
      .all<{ de: string; ate: string }>(),
    c.env.DB.prepare(
      `SELECT data, inicio_min AS inicio, fim_min AS fim FROM agendamentos WHERE profissional_id = ? AND data BETWEEN ? AND ? AND status IN ('marcado', 'concluido')`,
    )
      .bind(profId, dia, ultimo)
      .all<Intervalo & { data: string }>(),
  ]);
  const dias: { data: string; horarios: string[] }[] = [];
  for (let i = 0; i < pagina.dias_a_frente; i++) {
    const data = somarDias(dia, i);
    const intervalos = intervalosDoDia(semana, folgas.results, data);
    const ocupadosDia = ocupados.results.filter((o) => o.data === data);
    const minimo = inicioMinimo(
      dia,
      agoraMin,
      pagina.antecedencia_horas * 60,
      data,
    );
    dias.push({
      data,
      horarios: horariosLivres(
        intervalos,
        ocupadosDia,
        duracao,
        15,
        minimo,
      ).map(paraHora),
    });
  }
  return { hoje: dia, agoraMin, dias };
}

const SELECT_MEUS = `SELECT a.id, a.data, a.inicio_min, a.fim_min, a.status, a.servico_nome, a.preco_centavos
  FROM agendamentos a JOIN clientes cl ON cl.id = a.cliente_id`;

async function meusHorarios(
  c: C,
  profId: string,
  conta: ContaCliente,
  pagina: Pagina,
) {
  const dia = await hoje(c.env);
  const agoraMin = minutoAgoraRecife();
  const r = await c.env.DB.prepare(
    `${SELECT_MEUS} WHERE a.profissional_id = ? AND cl.conta_id = ? AND a.status = 'marcado' AND a.data >= ? ORDER BY a.data, a.inicio_min LIMIT 20`,
  )
    .bind(profId, conta.id, dia)
    .all<{
      id: string;
      data: string;
      inicio_min: number;
      fim_min: number;
      status: string;
      servico_nome: string;
      preco_centavos: number;
    }>();
  return r.results
    .map((a) => ({
      ...a,
      faltam: minutosAte(dia, agoraMin, a.data, a.inicio_min),
    }))
    .filter((a) => a.faltam > 0)
    .map(({ faltam, ...a }) => ({
      ...a,
      podeCancelar: faltam >= pagina.cancelar_ate_horas * 60,
    }));
}

/** Nota média e os comentários que a profissional escolheu mostrar. */
async function avaliacoesPublicas(c: C, profId: string) {
  const [resumo, destaques] = await Promise.all([
    c.env.DB.prepare(
      `SELECT COUNT(*) AS total, AVG(nota) AS media FROM pesquisas WHERE profissional_id = ? AND respondida_em IS NOT NULL`,
    )
      .bind(profId)
      .first<{ total: number; media: number | null }>(),
    c.env.DB.prepare(
      `SELECT p.nota, p.comentario, p.respondida_em, cl.nome FROM pesquisas p JOIN clientes cl ON cl.id = p.cliente_id
       WHERE p.profissional_id = ? AND p.mostrar_na_pagina = 1 AND p.cliente_permite_publicar = 1 AND p.comentario IS NOT NULL
       ORDER BY p.respondida_em DESC LIMIT 3`,
    )
      .bind(profId)
      .all<{
        nota: number;
        comentario: string;
        respondida_em: string;
        nome: string;
      }>(),
  ]);
  return {
    total: resumo?.total ?? 0,
    media: resumo?.media ? Math.round(resumo.media * 10) / 10 : null,
    // Só o primeiro nome da cliente aparece na página.
    destaques: destaques.results.map((d) => ({
      nota: d.nota,
      comentario: d.comentario,
      nome: d.nome.trim().split(/\s+/)[0],
      quando: d.respondida_em.slice(0, 10),
    })),
  };
}

const contaPublica = (conta: ContaCliente | null) =>
  conta
    ? { nome: conta.nome, email: conta.email, telefone: conta.telefone }
    : null;

// ---------- Página pública ----------

rotas.get("/p/:slug", async (c) => {
  const p = await profissionalDoSlug(c, c.req.param("slug"));
  if (!p) return erro(c, 404, "Página não encontrada.");
  const [pagina, servicos, semana, conta] = await Promise.all([
    lerPagina(c.env, p.id),
    servicosAtivos(c, p.id),
    lerSemana(c.env, p.id),
    lerSessaoCliente(c),
  ]);
  const motivo = motivoIndisponivel(
    p,
    pagina,
    servicos.length > 0,
    semana.length > 0,
  );
  return c.json({
    slug: p.slug,
    nome: pagina.titulo || p.nome,
    apresentacao: pagina.apresentacao,
    endereco: pagina.endereco,
    instagram: pagina.instagram,
    cor: CORES_PAGINA[pagina.cor] ?? CORES_PAGINA.marinho,
    foto: pagina.foto,
    // O WhatsApp da profissional só aparece se a página estiver funcionando.
    telefone: motivo === "conta" ? null : p.telefone,
    disponivel: !motivo,
    motivo,
    servicos: motivo ? [] : servicos,
    antecedenciaHoras: pagina.antecedencia_horas,
    cancelarAteHoras: pagina.cancelar_ate_horas,
    google: modoGoogle(c.env),
    conta: contaPublica(conta),
    meus:
      conta && motivo !== "conta"
        ? await meusHorarios(c, p.id, conta, pagina)
        : [],
    avaliacoes: motivo === "conta" ? { total: 0, media: null, destaques: [] } : await avaliacoesPublicas(c, p.id),
  });
});

rotas.get("/p/:slug/horarios", async (c) => {
  const p = await profissionalDoSlug(c, c.req.param("slug"));
  if (!p) return erro(c, 404, "Página não encontrada.");
  const [pagina, servicos, semana] = await Promise.all([
    lerPagina(c.env, p.id),
    servicosAtivos(c, p.id),
    lerSemana(c.env, p.id),
  ]);
  if (motivoIndisponivel(p, pagina, servicos.length > 0, semana.length > 0))
    return erro(c, 403, "O agendamento online não está disponível agora.");
  const servico = servicos.find((s) => s.id === c.req.query("servico"));
  if (!servico) return erro(c, 400, "Escolha o serviço.");
  return c.json(await diasLivres(c, p.id, pagina, servico.duracao_min));
});

rotas.post("/p/:slug/agendar", async (c) => {
  const p = await profissionalDoSlug(c, c.req.param("slug"));
  if (!p) return erro(c, 404, "Página não encontrada.");
  const conta = await lerSessaoCliente(c);
  if (!conta)
    return erro(
      c,
      401,
      "Entre com o Google para confirmar o horário.",
      "entrar",
    );
  if (!conta.telefone)
    return erro(
      c,
      400,
      "Informe seu WhatsApp para confirmar o horário.",
      "whatsapp",
    );
  const [pagina, servicos, semana] = await Promise.all([
    lerPagina(c.env, p.id),
    servicosAtivos(c, p.id),
    lerSemana(c.env, p.id),
  ]);
  if (motivoIndisponivel(p, pagina, servicos.length > 0, semana.length > 0))
    return erro(c, 403, "O agendamento online não está disponível agora.");

  const b = await corpo(c);
  const servico = servicos.find((s) => s.id === b.servicoId);
  if (!servico) return erro(c, 400, "Escolha o serviço.");
  if (!dataValida(b.data)) return erro(c, 400, "Escolha o dia.");
  const hora = String(b.hora ?? "");
  const inicioMin = paraMinutos(hora);
  if (inicioMin === null) return erro(c, 400, "Escolha o horário.");

  // O horário precisa estar entre os livres de agora (antecedência, janela, folgas e conflitos).
  const { dias } = await diasLivres(c, p.id, pagina, servico.duracao_min);
  if (
    !dias.find((d) => d.data === b.data)?.horarios.includes(paraHora(inicioMin))
  ) {
    return erro(
      c,
      409,
      "Esse horário acabou de ser ocupado ou não está mais disponível. Escolha outro.",
      "ocupado",
    );
  }

  // A ficha da cliente na agenda da profissional: pela conta, ou pelo mesmo WhatsApp (e liga as duas).
  let cliente = await c.env.DB.prepare(
    `SELECT id FROM clientes WHERE profissional_id = ? AND conta_id = ?`,
  )
    .bind(p.id, conta.id)
    .first<{ id: string }>();
  cliente ??= await c.env.DB.prepare(
    `SELECT id FROM clientes WHERE profissional_id = ? AND telefone = ?`,
  )
    .bind(p.id, conta.telefone)
    .first<{ id: string }>();
  const agora = new Date().toISOString();
  if (cliente) {
    await c.env.DB.prepare(
      `UPDATE clientes SET conta_id = ?, email = COALESCE(email, ?), atualizado_em = ? WHERE id = ? AND conta_id IS NULL`,
    )
      .bind(conta.id, conta.email, agora, cliente.id)
      .run();
  } else {
    cliente = { id: crypto.randomUUID() };
    await c.env.DB.prepare(
      `INSERT INTO clientes (id, profissional_id, nome, telefone, email, conta_id, criado_em, atualizado_em) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        cliente.id,
        p.id,
        conta.nome,
        conta.telefone,
        conta.email,
        conta.id,
        agora,
        agora,
      )
      .run();
  }

  const dia = await hoje(c.env);
  const marcados = await c.env.DB.prepare(
    `SELECT COUNT(*) AS n FROM agendamentos WHERE cliente_id = ? AND status = 'marcado' AND data >= ?`,
  )
    .bind(cliente.id, dia)
    .first<{ n: number }>();
  if ((marcados?.n ?? 0) >= MAX_MARCADOS_POR_CLIENTE) {
    return erro(
      c,
      409,
      `Você já tem ${MAX_MARCADOS_POR_CLIENTE} horários marcados com ela. Para marcar mais, fale com ela no WhatsApp.`,
      "limite",
    );
  }

  // Grava só se ninguém ocupou o horário no meio do caminho (duas clientes ao mesmo tempo).
  const id = crypto.randomUUID();
  const fimMin = inicioMin + servico.duracao_min;
  const r = await c.env.DB.prepare(
    `INSERT INTO agendamentos (id, profissional_id, cliente_id, servico_id, servico_nome, preco_centavos, data, inicio_min, fim_min, status, origem, observacoes, criado_em, atualizado_em)
     SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, 'marcado', 'cliente', ?, ?, ?
     WHERE NOT EXISTS (SELECT 1 FROM agendamentos WHERE profissional_id = ? AND data = ? AND status IN ('marcado', 'concluido') AND inicio_min < ? AND fim_min > ?)`,
  )
    .bind(
      id,
      p.id,
      cliente.id,
      servico.id,
      servico.nome,
      servico.preco_centavos,
      b.data,
      inicioMin,
      fimMin,
      typeof b.observacoes === "string"
        ? b.observacoes.trim().slice(0, 300) || null
        : null,
      agora,
      agora,
      p.id,
      b.data,
      fimMin,
      inicioMin,
    )
    .run();
  if (r.meta.changes !== 1)
    return erro(
      c,
      409,
      "Esse horário acabou de ser ocupado. Escolha outro.",
      "ocupado",
    );
  return c.json(
    {
      id,
      data: b.data,
      hora: paraHora(inicioMin),
      servico: servico.nome,
      precoCentavos: servico.preco_centavos,
      duracaoMin: servico.duracao_min,
    },
    201,
  );
});

rotas.post("/p/:slug/cancelar/:id", async (c) => {
  const p = await profissionalDoSlug(c, c.req.param("slug"));
  if (!p) return erro(c, 404, "Página não encontrada.");
  const conta = await lerSessaoCliente(c);
  if (!conta) return erro(c, 401, "Entre com o Google de novo.", "entrar");
  const pagina = await lerPagina(c.env, p.id);
  const ag = await c.env.DB.prepare(
    `${SELECT_MEUS} WHERE a.id = ? AND a.profissional_id = ? AND cl.conta_id = ?`,
  )
    .bind(c.req.param("id"), p.id, conta.id)
    .first<{ id: string; data: string; inicio_min: number; status: string }>();
  if (!ag) return erro(c, 404, "Horário não encontrado.");
  if (ag.status !== "marcado")
    return erro(c, 409, "Esse horário não está mais marcado.");
  const faltam = minutosAte(
    await hoje(c.env),
    minutoAgoraRecife(),
    ag.data,
    ag.inicio_min,
  );
  if (faltam < pagina.cancelar_ate_horas * 60) {
    return erro(
      c,
      409,
      `Pela página dá para cancelar até ${pagina.cancelar_ate_horas} horas antes. Agora, fale com ela no WhatsApp.`,
      "prazo",
    );
  }
  await c.env.DB.prepare(
    `UPDATE agendamentos SET status = 'cancelado', cancelado_pela_cliente = 1, atualizado_em = ? WHERE id = ? AND status = 'marcado'`,
  )
    .bind(new Date().toISOString(), ag.id)
    .run();
  return c.json({ ok: true });
});

// ---------- Pesquisa de satisfação (o link é a chave, sem login) ----------

type Pesquisa = {
  id: string;
  expira_em: string;
  respondida_em: string | null;
  nota: number | null;
  servico_nome: string;
  data: string;
  cliente_nome: string;
};

async function lerPesquisa(
  c: C,
  profId: string,
  token: string,
): Promise<Pesquisa | null> {
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return null;
  return c.env.DB.prepare(
    `SELECT p.id, p.expira_em, p.respondida_em, p.nota, a.servico_nome, a.data, cl.nome AS cliente_nome
     FROM pesquisas p JOIN agendamentos a ON a.id = p.agendamento_id JOIN clientes cl ON cl.id = p.cliente_id
     WHERE p.token_hash = ? AND p.profissional_id = ?`,
  )
    .bind(await sha256Hex(token), profId)
    .first<Pesquisa>();
}

rotas.get("/p/:slug/pesquisa/:token", async (c) => {
  const p = await profissionalDoSlug(c, c.req.param("slug"));
  if (!p) return erro(c, 404, "Página não encontrada.");
  const q = await lerPesquisa(c, p.id, c.req.param("token"));
  if (!q)
    return erro(
      c,
      404,
      "Esse link de pesquisa não vale mais. Peça um novo para a profissional.",
    );
  return c.json({
    servico: q.servico_nome,
    data: q.data,
    cliente: q.cliente_nome.trim().split(/\s+/)[0],
    respondida: !!q.respondida_em,
    nota: q.nota,
    expirada: !q.respondida_em && Date.parse(q.expira_em) < Date.now(),
  });
});

rotas.post("/p/:slug/pesquisa/:token", async (c) => {
  const p = await profissionalDoSlug(c, c.req.param("slug"));
  if (!p) return erro(c, 404, "Página não encontrada.");
  const q = await lerPesquisa(c, p.id, c.req.param("token"));
  if (!q)
    return erro(
      c,
      404,
      "Esse link de pesquisa não vale mais. Peça um novo para a profissional.",
    );
  if (q.respondida_em) return erro(c, 409, "Você já respondeu. Obrigada!");
  if (Date.parse(q.expira_em) < Date.now())
    return erro(c, 409, "O prazo para responder acabou.");
  const b = await corpo(c);
  const nota = typeof b.nota === "number" ? b.nota : NaN;
  if (!Number.isInteger(nota) || nota < 1 || nota > 5)
    return erro(c, 400, "Escolha de 1 a 5 estrelas.");
  const comentario =
    typeof b.comentario === "string"
      ? b.comentario.trim().slice(0, 600) || null
      : null;
  const r = await c.env.DB.prepare(
    `UPDATE pesquisas SET nota = ?, comentario = ?, cliente_permite_publicar = ?, respondida_em = ? WHERE id = ? AND respondida_em IS NULL`,
  )
    .bind(
      nota,
      comentario,
      b.publicar === true && comentario ? 1 : 0,
      new Date().toISOString(),
      q.id,
    )
    .run();
  if (r.meta.changes !== 1) return erro(c, 409, "Você já respondeu. Obrigada!");
  return c.json({ ok: true });
});

// ---------- Login da cliente (Google) ----------

const COOKIE_ESTADO = "velora_cliente_google";
const retornoCliente = (c: C) => `${urlApp(c.env)}/api/cliente/google/retorno`;

rotas.get("/cliente/google/entrar", async (c) => {
  const volta = c.req.query("volta");
  if (!slugOk(volta)) return c.text("Página inválida.", 400);
  const modo = modoGoogle(c.env);
  if (modo === "desligado")
    return c.redirect(
      `${urlPagina(c.env, volta)}${c.env.AMBIENTE === "local" ? "/" : "/#/"}google-desligado`,
    );
  if (modo === "simulado") return c.redirect(`/#/p/${volta}/google-simulado`);
  const { url, estado, verificador } = await inicio(c.env, retornoCliente(c));
  // Em produção o cookie vale para *.veloraui.com.br: sai da página da profissional e volta pelo app.
  setCookie(c, COOKIE_ESTADO, `${estado}.${verificador}.${volta}`, {
    ...opcoesCookie(c.env, "/api/cliente/google"),
    httpOnly: true,
    sameSite: "Lax",
    maxAge: 600,
  });
  return c.redirect(url);
});

rotas.get("/cliente/google/retorno", async (c) => {
  const [estado, verificador, volta] = (
    getCookie(c, COOKIE_ESTADO) ?? ""
  ).split(".");
  deleteCookie(c, COOKIE_ESTADO, opcoesCookie(c.env, "/api/cliente/google"));
  if (!slugOk(volta))
    return c.text(
      "O login demorou demais. Volte à página e tente de novo.",
      400,
    );
  const pagina = urlPagina(c.env, volta);
  const codigo = c.req.query("code");
  if (c.req.query("error") === "access_denied") return c.redirect(pagina);
  if (
    !estado ||
    !verificador ||
    !codigo ||
    c.req.query("state") !== estado ||
    modoGoogle(c.env) !== "google"
  ) {
    return c.redirect(
      `${pagina}${c.env.AMBIENTE === "local" ? "/" : "/#/"}erro-google`,
    );
  }
  const g = await concluir(c.env, codigo, verificador, retornoCliente(c));
  if (!g)
    return c.redirect(
      `${pagina}${c.env.AMBIENTE === "local" ? "/" : "/#/"}erro-google`,
    );
  const conta = await contaDoGoogle(c.env, g);
  await criarSessaoCliente(c, conta.id);
  return c.redirect(pagina);
});

// Só no computador, sem credenciais do Google.
rotas.post("/cliente/google/simulado", async (c) => {
  if (modoGoogle(c.env) !== "simulado") return erro(c, 404, "Indisponível.");
  const b = await corpo(c);
  const email = texto(b.email, 200).toLowerCase();
  const nome = texto(b.nome, 120);
  if (!emailValido(email)) return erro(c, 400, "Informe um e-mail válido.");
  if (nome.length < 2) return erro(c, 400, "Informe o nome.");
  const conta = await contaDoGoogle(c.env, await contaSimulada(email, nome));
  await criarSessaoCliente(c, conta.id);
  return c.json({ ok: true });
});

rotas.post("/cliente/dados", async (c) => {
  const conta = await lerSessaoCliente(c);
  if (!conta) return erro(c, 401, "Entre com o Google de novo.", "entrar");
  const b = await corpo(c);
  const nome = texto(b.nome, 120);
  const telefone = somenteDigitos(texto(b.telefone, 30));
  if (nome.length < 2) return erro(c, 400, "Informe seu nome.");
  if (!whatsappValido(telefone))
    return erro(
      c,
      400,
      "Informe seu WhatsApp com DDD, por exemplo (81) 99999-9999.",
    );
  await c.env.DB.prepare(
    `UPDATE contas_cliente SET nome = ?, telefone = ? WHERE id = ?`,
  )
    .bind(nome, telefone, conta.id)
    .run();
  return c.json({ ok: true });
});

rotas.post("/cliente/sair", async (c) => {
  await encerrarSessaoCliente(c);
  return c.json({ ok: true });
});

export default rotas;
