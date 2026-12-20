import { Hono } from "hono";
import type { Context } from "hono";
import type { AppEnv } from "../env";
import { emailValido, somenteDigitos, whatsappValido } from "../../../admin/worker/lib/regras";
import {
  dataValida,
  dentroDoAtendimento,
  diaDaSemana,
  horariosLivres,
  paraHora,
  paraMinutos,
  problemaNosIntervalos,
  sobrepoe,
  somarDias,
  type Intervalo,
} from "../lib/agenda";
import { hoje } from "../lib/conta";
import { intervalosDe as intervalosDia, lerSemana as lerSemanaDe, minutoAgoraRecife, ocupadosNoDia as ocupadosDe } from "../lib/disponibilidade";

// Fase B: serviços, horários de atendimento, folgas, clientes e agendamentos.
// Toda consulta filtra pelo ID da profissional da sessão: ela só enxerga e muda o que é dela.

const rotas = new Hono<AppEnv>();
/** Cliente "sumida": sem atendimento há mais de 60 dias e sem nada marcado. */
export const DIAS_SUMIDA = 60;
type C = Context<AppEnv>;

const erro = (c: C, status: 400 | 403 | 404 | 409, mensagem: string, codigo?: string) => c.json({ erro: mensagem, codigo }, status);
const texto = (v: unknown, max = 300) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "");
const textoLongo = (v: unknown, max = 1000) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const inteiro = (v: unknown) => (typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN);
async function corpo(c: C): Promise<Record<string, unknown>> {
  try {
    const b = await c.req.json();
    return b && typeof b === "object" ? (b as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}
const pid = (c: C) => c.get("prof").id;
const agoraIso = () => new Date().toISOString();

// Conta suspensa ou cancelada não usa a agenda (só a tela de assinatura, para pagar e voltar).
rotas.use("*", async (c, next) => {
  const s = c.get("prof").status;
  if (s === "suspensa" || s === "cancelada") return erro(c, 403, "Sua conta está suspensa. Pague a mensalidade em Assinatura para voltar a usar a agenda.", "conta_bloqueada");
  return next();
});

// ---------- Serviços ----------

type Servico = { id: string; nome: string; duracao_min: number; preco_centavos: number; ativo: number };

function validarServico(b: Record<string, unknown>): string | { nome: string; duracao: number; preco: number } {
  const nome = texto(b.nome, 80);
  const duracao = inteiro(b.duracaoMin);
  const preco = inteiro(b.precoCentavos);
  if (nome.length < 2) return "Dê um nome ao serviço.";
  if (!Number.isInteger(duracao) || duracao < 5 || duracao > 720 || duracao % 5 !== 0) return "A duração precisa ser de 5 minutos a 12 horas, de 5 em 5 minutos.";
  if (!Number.isInteger(preco) || preco < 0 || preco > 10_000_00) return "Confira o preço.";
  return { nome, duracao, preco };
}

rotas.get("/servicos", async (c) => {
  const r = await c.env.DB.prepare(
    `SELECT id, nome, duracao_min, preco_centavos, ativo FROM servicos WHERE profissional_id = ? ORDER BY ativo DESC, nome COLLATE NOCASE`,
  )
    .bind(pid(c))
    .all<Servico>();
  return c.json({ itens: r.results });
});

rotas.post("/servicos", async (c) => {
  const v = validarServico(await corpo(c));
  if (typeof v === "string") return erro(c, 400, v);
  const total = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM servicos WHERE profissional_id = ?`).bind(pid(c)).first<{ n: number }>();
  if ((total?.n ?? 0) >= 200) return erro(c, 409, "Limite de 200 serviços.");
  const id = crypto.randomUUID();
  const agora = agoraIso();
  await c.env.DB.prepare(
    `INSERT INTO servicos (id, profissional_id, nome, duracao_min, preco_centavos, ativo, criado_em, atualizado_em) VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
  )
    .bind(id, pid(c), v.nome, v.duracao, v.preco, agora, agora)
    .run();
  return c.json({ id }, 201);
});

rotas.post("/servicos/:id", async (c) => {
  const b = await corpo(c);
  const v = validarServico(b);
  if (typeof v === "string") return erro(c, 400, v);
  const r = await c.env.DB.prepare(
    `UPDATE servicos SET nome = ?, duracao_min = ?, preco_centavos = ?, ativo = ?, atualizado_em = ? WHERE id = ? AND profissional_id = ?`,
  )
    .bind(v.nome, v.duracao, v.preco, b.ativo === false ? 0 : 1, agoraIso(), c.req.param("id"), pid(c))
    .run();
  if (r.meta.changes !== 1) return erro(c, 404, "Serviço não encontrado.");
  return c.json({ ok: true });
});

// ---------- Horários da semana e folgas ----------

const lerSemana = (c: C) => lerSemanaDe(c.env, pid(c));
const lerFolgas = (c: C, aPartirDe: string) =>
  c.env.DB.prepare(`SELECT id, de, ate, motivo FROM folgas WHERE profissional_id = ? AND ate >= ? ORDER BY de`)
    .bind(pid(c), aPartirDe)
    .all<{ id: string; de: string; ate: string; motivo: string | null }>()
    .then((r) => r.results);

rotas.get("/horarios", async (c) => {
  const dia = await hoje(c.env);
  const [semana, folgas] = await Promise.all([lerSemana(c), lerFolgas(c, dia)]);
  return c.json({ semana, folgas, hoje: dia });
});

// Troca a semana inteira de uma vez: [{ dia: 0..6, inicio: "09:00", fim: "12:00" }, ...]
rotas.post("/horarios", async (c) => {
  const b = await corpo(c);
  if (!Array.isArray(b.semana) || b.semana.length > 28) return erro(c, 400, "Horários inválidos.");
  const linhas: (Intervalo & { dia: number })[] = [];
  for (const item of b.semana as Record<string, unknown>[]) {
    const dia = inteiro(item?.dia);
    const inicio = paraMinutos(String(item?.inicio ?? ""));
    const fim = paraMinutos(String(item?.fim ?? ""));
    if (!Number.isInteger(dia) || dia < 0 || dia > 6 || inicio === null || fim === null) return erro(c, 400, "Confira os horários: use o formato 09:00.");
    linhas.push({ dia, inicio, fim });
  }
  for (let d = 0; d < 7; d++) {
    const problema = problemaNosIntervalos(linhas.filter((l) => l.dia === d));
    if (problema) return erro(c, 400, `${["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"][d]}: ${problema}`);
  }
  await c.env.DB.batch([
    c.env.DB.prepare(`DELETE FROM horarios_semana WHERE profissional_id = ?`).bind(pid(c)),
    ...linhas.map((l) =>
      c.env.DB.prepare(`INSERT INTO horarios_semana (profissional_id, dia_semana, inicio_min, fim_min) VALUES (?, ?, ?, ?)`).bind(pid(c), l.dia, l.inicio, l.fim),
    ),
  ]);
  return c.json({ ok: true });
});

rotas.post("/folgas", async (c) => {
  const b = await corpo(c);
  const de = b.de;
  const ate = b.ate || b.de;
  if (!dataValida(de) || !dataValida(ate)) return erro(c, 400, "Escolha as datas da folga.");
  if (ate < de) return erro(c, 400, "A data final precisa ser depois da inicial.");
  if (Date.parse(ate) - Date.parse(de) > 366 * 86400000) return erro(c, 400, "Use no máximo um ano por folga.");
  if (ate < (await hoje(c.env))) return erro(c, 400, "Essa folga já passou.");
  const id = crypto.randomUUID();
  await c.env.DB.prepare(`INSERT INTO folgas (id, profissional_id, de, ate, motivo, criada_em) VALUES (?, ?, ?, ?, ?, ?)`)
    .bind(id, pid(c), de, ate, texto(b.motivo, 80) || null, agoraIso())
    .run();
  // Avisa se já havia horários marcados nesses dias (eles continuam marcados: ela decide o que fazer).
  const marcados = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM agendamentos WHERE profissional_id = ? AND status = 'marcado' AND data BETWEEN ? AND ?`)
    .bind(pid(c), de, ate)
    .first<{ n: number }>();
  return c.json({ id, marcadosNoPeriodo: marcados?.n ?? 0 }, 201);
});

rotas.post("/folgas/:id/apagar", async (c) => {
  await c.env.DB.prepare(`DELETE FROM folgas WHERE id = ? AND profissional_id = ?`).bind(c.req.param("id"), pid(c)).run();
  return c.json({ ok: true });
});

// ---------- Clientes ----------

type Cliente = { id: string; nome: string; telefone: string; email: string | null; aniversario: string | null; observacoes: string | null; criado_em: string };

function validarCliente(b: Record<string, unknown>): string | Omit<Cliente, "id" | "criado_em"> {
  const nome = texto(b.nome, 120);
  const telefone = somenteDigitos(texto(b.telefone, 30));
  const email = texto(b.email, 200).toLowerCase();
  const aniversario = texto(b.aniversario, 5);
  if (nome.length < 2) return "Informe o nome da cliente.";
  if (!whatsappValido(telefone)) return "Informe o WhatsApp da cliente com DDD, por exemplo (81) 99999-9999.";
  if (email && !emailValido(email)) return "Confira o e-mail da cliente (ou deixe em branco).";
  if (aniversario && !/^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(aniversario)) return "Confira o dia do aniversário.";
  return { nome, telefone, email: email || null, aniversario: aniversario || null, observacoes: textoLongo(b.observacoes) || null };
}

async function criarCliente(c: C, b: Record<string, unknown>): Promise<{ id: string } | { erro: string; status: 400 | 409; existente?: string }> {
  const v = validarCliente(b);
  if (typeof v === "string") return { erro: v, status: 400 };
  const existente = await c.env.DB.prepare(`SELECT id, nome FROM clientes WHERE profissional_id = ? AND telefone = ?`).bind(pid(c), v.telefone).first<{ id: string; nome: string }>();
  if (existente) return { erro: `Esse WhatsApp já é da cliente ${existente.nome}.`, status: 409, existente: existente.id };
  const id = crypto.randomUUID();
  const agora = agoraIso();
  await c.env.DB.prepare(
    `INSERT INTO clientes (id, profissional_id, nome, telefone, email, aniversario, observacoes, criado_em, atualizado_em) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(id, pid(c), v.nome, v.telefone, v.email, v.aniversario, v.observacoes, agora, agora)
    .run();
  return { id };
}

rotas.get("/clientes", async (c) => {
  const busca = (c.req.query("busca") ?? "").trim().slice(0, 80);
  const filtro = c.req.query("filtro") ?? "";
  const params: (string | number)[] = [pid(c)];
  let onde = "";
  // Filtros da lista de contatos (Fase D).
  const dia = await hoje(c.env);
  if (filtro === "aniversario") {
    onde += " AND c.aniversario LIKE ?";
    params.push(`${dia.slice(5, 7)}-%`);
  } else if (filtro === "sumidas") {
    // Última visita há mais de 60 dias e nada marcado pela frente.
    onde += ` AND (SELECT MAX(a.data) FROM agendamentos a WHERE a.cliente_id = c.id AND a.status = 'concluido') < ?
      AND NOT EXISTS (SELECT 1 FROM agendamentos a WHERE a.cliente_id = c.id AND a.status = 'marcado' AND a.data >= ?)`;
    params.push(somarDias(dia, -DIAS_SUMIDA), dia);
  } else if (filtro === "novas") {
    onde += " AND c.criado_em >= ?";
    params.push(somarDias(dia, -30));
  }
  if (busca) {
    const curinga = `%${busca.toLowerCase().replace(/[\\%_]/g, (x) => "\\" + x)}%`;
    onde += " AND (lower(c.nome) LIKE ? ESCAPE '\\'";
    params.push(curinga);
    const d = somenteDigitos(busca);
    if (d.length >= 3) {
      onde += " OR c.telefone LIKE ?";
      params.push(`%${d}%`);
    }
    onde += ")";
  }
  const r = await c.env.DB.prepare(
    `SELECT c.id, c.nome, c.telefone, c.aniversario,
       (SELECT MAX(a.data) FROM agendamentos a WHERE a.cliente_id = c.id AND a.status IN ('marcado', 'concluido')) AS ultima_visita,
       (SELECT COUNT(*) FROM agendamentos a WHERE a.cliente_id = c.id AND a.status = 'concluido') AS atendimentos
     FROM clientes c WHERE c.profissional_id = ? ${onde} ORDER BY ${filtro === "aniversario" ? "c.aniversario," : ""} c.nome COLLATE NOCASE LIMIT 500`,
  )
    .bind(...params)
    .all();
  return c.json({ itens: r.results });
});

rotas.post("/clientes", async (c) => {
  const r = await criarCliente(c, await corpo(c));
  if ("erro" in r) return c.json({ erro: r.erro, existente: r.existente }, r.status);
  return c.json(r, 201);
});

rotas.get("/clientes/:id", async (c) => {
  const cli = await c.env.DB.prepare(`SELECT id, nome, telefone, email, aniversario, observacoes, criado_em FROM clientes WHERE id = ? AND profissional_id = ?`)
    .bind(c.req.param("id"), pid(c))
    .first<Cliente>();
  if (!cli) return erro(c, 404, "Cliente não encontrada.");
  const historico = await c.env.DB.prepare(
    `SELECT id, servico_nome, preco_centavos, data, inicio_min, fim_min, status FROM agendamentos WHERE cliente_id = ? AND profissional_id = ? ORDER BY data DESC, inicio_min DESC LIMIT 100`,
  )
    .bind(cli.id, pid(c))
    .all<{ status: string; preco_centavos: number }>();
  const concluidos = historico.results.filter((h) => h.status === "concluido");
  return c.json({
    cliente: cli,
    historico: historico.results,
    resumo: {
      atendimentos: concluidos.length,
      totalCentavos: concluidos.reduce((s, h) => s + h.preco_centavos, 0),
      faltas: historico.results.filter((h) => h.status === "faltou").length,
    },
  });
});

rotas.post("/clientes/:id", async (c) => {
  const v = validarCliente(await corpo(c));
  if (typeof v === "string") return erro(c, 400, v);
  const outra = await c.env.DB.prepare(`SELECT nome FROM clientes WHERE profissional_id = ? AND telefone = ? AND id != ?`)
    .bind(pid(c), v.telefone, c.req.param("id"))
    .first<{ nome: string }>();
  if (outra) return erro(c, 409, `Esse WhatsApp já é da cliente ${outra.nome}.`);
  const r = await c.env.DB.prepare(
    `UPDATE clientes SET nome = ?, telefone = ?, email = ?, aniversario = ?, observacoes = ?, atualizado_em = ? WHERE id = ? AND profissional_id = ?`,
  )
    .bind(v.nome, v.telefone, v.email, v.aniversario, v.observacoes, agoraIso(), c.req.param("id"), pid(c))
    .run();
  if (r.meta.changes !== 1) return erro(c, 404, "Cliente não encontrada.");
  return c.json({ ok: true });
});

// ---------- Agenda ----------

const SELECT_AGENDAMENTO = `SELECT a.id, a.data, a.inicio_min, a.fim_min, a.status, a.servico_id, a.servico_nome, a.preco_centavos, a.observacoes, a.origem, a.cancelado_pela_cliente,
  (SELECT p.nota FROM pesquisas p WHERE p.agendamento_id = a.id) AS pesquisa_nota,
  (SELECT COUNT(*) FROM pesquisas p WHERE p.agendamento_id = a.id) AS pesquisa_enviada,
  a.cliente_id, c.nome AS cliente_nome, c.telefone AS cliente_telefone
  FROM agendamentos a JOIN clientes c ON c.id = a.cliente_id`;

rotas.get("/agenda", async (c) => {
  const dia = await hoje(c.env);
  const de = dataValida(c.req.query("de")) ? c.req.query("de")! : dia;
  let ate = dataValida(c.req.query("ate")) ? c.req.query("ate")! : de;
  if (ate < de) ate = de;
  if (Date.parse(ate) - Date.parse(de) > 42 * 86400000) return erro(c, 400, "Período longo demais.");
  const [itens, semana, folgas] = await Promise.all([
    c.env.DB.prepare(`${SELECT_AGENDAMENTO} WHERE a.profissional_id = ? AND a.data BETWEEN ? AND ? ORDER BY a.data, a.inicio_min`)
      .bind(pid(c), de, ate)
      .all(),
    lerSemana(c),
    c.env.DB.prepare(`SELECT id, de, ate, motivo FROM folgas WHERE profissional_id = ? AND ate >= ? AND de <= ? ORDER BY de`).bind(pid(c), de, ate).all(),
  ]);
  return c.json({ hoje: dia, agoraMin: minutoAgoraRecife(), de, ate, itens: itens.results, semana, folgas: folgas.results });
});

const ocupadosNoDia = (c: C, data: string, ignorar: string | null) => ocupadosDe(c.env, pid(c), data, ignorar);

const intervalosDe = (c: C, data: string) => intervalosDia(c.env, pid(c), data);

// Horários livres para um serviço num dia, de 15 em 15 minutos.
rotas.get("/agenda/livres", async (c) => {
  const data = c.req.query("data");
  const duracao = inteiro(c.req.query("duracao"));
  if (!dataValida(data) || !Number.isInteger(duracao) || duracao < 5 || duracao > 720) return erro(c, 400, "Escolha o dia e o serviço.");
  const ignorar = c.req.query("ignorar") || null;
  const dia = await hoje(c.env);
  if (data < dia) return c.json({ livres: [], folga: false, passado: true });
  const [{ intervalos, folga }, ocupados] = await Promise.all([intervalosDe(c, data), ocupadosNoDia(c, data, ignorar)]);
  const livres = horariosLivres(intervalos, ocupados, duracao, 15, data === dia ? minutoAgoraRecife() : 0);
  return c.json({ livres: livres.map(paraHora), folga, passado: false });
});

/** Confere dia, hora e conflitos. Com `forcar`, aceita encaixe fora do horário (mas nunca em cima de outro). */
async function validarHorario(c: C, data: unknown, horaTexto: unknown, duracao: number, forcar: boolean, ignorar: string | null) {
  if (!dataValida(data)) return { erro: "Escolha o dia." };
  const inicio = paraMinutos(String(horaTexto ?? ""));
  if (inicio === null) return { erro: "Escolha a hora (formato 09:00)." };
  const fim = inicio + duracao;
  if (fim > 1440) return { erro: "O atendimento passaria da meia-noite." };
  const proposta = { inicio, fim };
  const ocupados = await ocupadosNoDia(c, data, ignorar);
  if (ocupados.some((o) => sobrepoe(o, proposta))) return { erro: "Já existe um horário marcado nesse período. Escolha outro horário.", codigo: "conflito" };
  if (!forcar) {
    const { intervalos, folga } = await intervalosDe(c, data);
    if (folga) return { erro: "Esse dia está marcado como folga. Quer marcar mesmo assim?", codigo: "fora_do_horario" };
    if (!dentroDoAtendimento(intervalos, proposta)) return { erro: "Fica fora do seu horário de atendimento. Quer marcar mesmo assim, como encaixe?", codigo: "fora_do_horario" };
  }
  return { data, inicio, fim };
}

rotas.post("/agendamentos", async (c) => {
  const b = await corpo(c);
  const servico = await c.env.DB.prepare(`SELECT id, nome, duracao_min, preco_centavos FROM servicos WHERE id = ? AND profissional_id = ?`)
    .bind(String(b.servicoId ?? ""), pid(c))
    .first<Servico>();
  if (!servico) return erro(c, 400, "Escolha o serviço.");

  let clienteId = typeof b.clienteId === "string" ? b.clienteId : "";
  if (clienteId) {
    const existe = await c.env.DB.prepare(`SELECT 1 FROM clientes WHERE id = ? AND profissional_id = ?`).bind(clienteId, pid(c)).first();
    if (!existe) return erro(c, 400, "Escolha a cliente.");
  } else if (b.novaCliente && typeof b.novaCliente === "object") {
    const r = await criarCliente(c, b.novaCliente as Record<string, unknown>);
    if ("erro" in r) {
      if (!r.existente) return erro(c, r.status, r.erro);
      clienteId = r.existente; // Mesmo WhatsApp: usa a cliente que já existe.
    } else clienteId = r.id;
  } else return erro(c, 400, "Escolha a cliente.");

  const h = await validarHorario(c, b.data, b.hora, servico.duracao_min, b.forcar === true, null);
  if ("erro" in h) return erro(c, 409, h.erro!, h.codigo);
  const id = crypto.randomUUID();
  const agora = agoraIso();
  await c.env.DB.prepare(
    `INSERT INTO agendamentos (id, profissional_id, cliente_id, servico_id, servico_nome, preco_centavos, data, inicio_min, fim_min, status, origem, observacoes, criado_em, atualizado_em)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'marcado', 'profissional', ?, ?, ?)`,
  )
    .bind(id, pid(c), clienteId, servico.id, servico.nome, servico.preco_centavos, h.data, h.inicio, h.fim, textoLongo(b.observacoes, 500) || null, agora, agora)
    .run();
  return c.json({ id }, 201);
});

type Agendamento = { id: string; data: string; inicio_min: number; fim_min: number; status: string; servico_id: string | null };
const lerAgendamento = (c: C) =>
  c.env.DB.prepare(`SELECT id, data, inicio_min, fim_min, status, servico_id FROM agendamentos WHERE id = ? AND profissional_id = ?`)
    .bind(c.req.param("id"), pid(c))
    .first<Agendamento>();

// Remarcar: muda dia, hora e, se quiser, o serviço.
rotas.post("/agendamentos/:id", async (c) => {
  const ag = await lerAgendamento(c);
  if (!ag) return erro(c, 404, "Horário não encontrado.");
  if (ag.status === "cancelado") return erro(c, 409, "Esse horário foi cancelado. Marque um novo.");
  const b = await corpo(c);
  let servico: Servico | null = null;
  if (b.servicoId && b.servicoId !== ag.servico_id) {
    servico = await c.env.DB.prepare(`SELECT id, nome, duracao_min, preco_centavos FROM servicos WHERE id = ? AND profissional_id = ?`)
      .bind(String(b.servicoId), pid(c))
      .first<Servico>();
    if (!servico) return erro(c, 400, "Escolha o serviço.");
  }
  const duracao = servico ? servico.duracao_min : ag.fim_min - ag.inicio_min;
  const h = await validarHorario(c, b.data, b.hora, duracao, b.forcar === true, ag.id);
  if ("erro" in h) return erro(c, 409, h.erro!, h.codigo);
  await c.env.DB.prepare(
    `UPDATE agendamentos SET data = ?, inicio_min = ?, fim_min = ?, servico_id = COALESCE(?, servico_id), servico_nome = COALESCE(?, servico_nome),
       preco_centavos = COALESCE(?, preco_centavos), observacoes = ?, atualizado_em = ? WHERE id = ? AND profissional_id = ?`,
  )
    .bind(h.data, h.inicio, h.fim, servico?.id ?? null, servico?.nome ?? null, servico?.preco_centavos ?? null, textoLongo(b.observacoes, 500) || null, agoraIso(), ag.id, pid(c))
    .run();
  return c.json({ ok: true });
});

rotas.post("/agendamentos/:id/status", async (c) => {
  const ag = await lerAgendamento(c);
  if (!ag) return erro(c, 404, "Horário não encontrado.");
  const status = String((await corpo(c)).status ?? "");
  if (!["marcado", "concluido", "faltou", "cancelado"].includes(status)) return erro(c, 400, "Situação inválida.");
  // Voltar um cancelado para marcado precisa do horário livre.
  if (status === "marcado" && ag.status === "cancelado") {
    const ocupados = await ocupadosNoDia(c, ag.data, ag.id);
    if (ocupados.some((o) => sobrepoe(o, { inicio: ag.inicio_min, fim: ag.fim_min }))) return erro(c, 409, "Esse horário já foi ocupado por outra cliente.");
  }
  await c.env.DB.prepare(`UPDATE agendamentos SET status = ?, atualizado_em = ? WHERE id = ? AND profissional_id = ?`).bind(status, agoraIso(), ag.id, pid(c)).run();
  return c.json({ ok: true });
});

// Resumo para o Início: hoje e os próximos dias, e o que falta configurar.
rotas.get("/resumo", async (c) => {
  const dia = await hoje(c.env);
  const [hojeItens, proximos, servicos, semana, clientes] = await Promise.all([
    c.env.DB.prepare(`${SELECT_AGENDAMENTO} WHERE a.profissional_id = ? AND a.data = ? AND a.status != 'cancelado' ORDER BY a.inicio_min`).bind(pid(c), dia).all(),
    c.env.DB.prepare(`SELECT COUNT(*) AS n FROM agendamentos WHERE profissional_id = ? AND data > ? AND status = 'marcado'`).bind(pid(c), dia).first<{ n: number }>(),
    c.env.DB.prepare(`SELECT COUNT(*) AS n FROM servicos WHERE profissional_id = ? AND ativo = 1`).bind(pid(c)).first<{ n: number }>(),
    c.env.DB.prepare(`SELECT COUNT(*) AS n FROM horarios_semana WHERE profissional_id = ?`).bind(pid(c)).first<{ n: number }>(),
    c.env.DB.prepare(`SELECT COUNT(*) AS n FROM clientes WHERE profissional_id = ?`).bind(pid(c)).first<{ n: number }>(),
  ]);
  const total = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM agendamentos WHERE profissional_id = ?`).bind(pid(c)).first<{ n: number }>();
  return c.json({
    hoje: dia,
    agoraMin: minutoAgoraRecife(),
    diaSemana: diaDaSemana(dia),
    itens: hojeItens.results,
    proximos: proximos?.n ?? 0,
    configuracao: { servicos: servicos?.n ?? 0, horarios: semana?.n ?? 0, clientes: clientes?.n ?? 0, agendamentos: total?.n ?? 0 },
  });
});

export default rotas;
