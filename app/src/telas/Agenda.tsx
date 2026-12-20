import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import {
  CalendarOff,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  MessageCircle,
  Plus,
  RotateCcw,
  Star,
  UserX,
  X,
} from "lucide-react";
import { Estrelas } from "./Avaliacoes";
import {
  api,
  diaCurto,
  diaDaSemana,
  diaLongo,
  DIAS,
  DIAS_CURTOS,
  duracao,
  ErroApi,
  formatarTelefone,
  linkWhatsapp,
  mascararTelefone,
  NOMES_STATUS_AGENDAMENTO,
  paraHora,
  paraMinutos,
  primeiroNome,
  reais,
  somarDias,
  type Agendamento,
  type Eu,
  type Folga,
  type IntervaloSemana,
  type Servico,
  type StatusAgendamento,
} from "../api";
import { ir } from "../rota";
import {
  AreaTexto,
  Aviso,
  Botao,
  BotaoSecundario,
  Campo,
  Erro,
  Janela,
} from "../ui";

type Resposta = {
  hoje: string;
  agoraMin: number;
  de: string;
  ate: string;
  itens: Agendamento[];
  semana: IntervaloSemana[];
  folgas: Folga[];
};

const COR_STATUS: Record<StatusAgendamento, string> = {
  marcado: "bg-dourado",
  concluido: "bg-emerald-500",
  faltou: "bg-amber-500",
  cancelado: "bg-slate-300",
};

const mesAno = (iso: string) => {
  const t = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  }).format(new Date(`${iso}T12:00:00Z`));
  return t.charAt(0).toUpperCase() + t.slice(1);
};

/** Segunda-feira da semana de uma data. */
const inicioDaSemana = (iso: string) =>
  somarDias(iso, -((diaDaSemana(iso) + 6) % 7));

export function mensagemConfirmacao(
  a: Pick<Agendamento, "cliente_nome" | "servico_nome" | "data" | "inicio_min">,
  profissional: string,
) {
  return `Oi, ${primeiroNome(a.cliente_nome)}! Confirmando seu horário de ${a.servico_nome} ${DIAS[diaDaSemana(a.data)].toLowerCase()}, ${diaLongo(a.data)}, às ${paraHora(a.inicio_min)}. Até lá! ${primeiroNome(profissional)}`;
}

export function mensagemPesquisa(
  cliente: string,
  profissional: string,
  link: string,
) {
  return `Oi, ${primeiroNome(cliente)}! Obrigada pela visita. Você pode me contar como foi? Leva 10 segundos: ${link} ${primeiroNome(profissional)}`;
}

export function Agenda({ eu, rota }: { eu: Eu; rota: string[] }) {
  const novoComCliente = rota[1] === "novo" ? (rota[2] ?? "") : null;
  const dataRota =
    rota[1] && /^\d{4}-\d{2}-\d{2}$/.test(rota[1]) ? rota[1] : null;
  const [data, setData] = useState(dataRota ?? eu.hoje);
  const [modo, setModo] = useState<"dia" | "semana">("dia");
  const [r, setR] = useState<Resposta | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aberto, setAberto] = useState<Agendamento | null>(null);
  const [marcar, setMarcar] = useState<{
    data: string;
    hora?: string;
    clienteId?: string;
    remarcar?: Agendamento;
  } | null>(
    novoComCliente !== null
      ? { data: eu.hoje, clienteId: novoComCliente || undefined }
      : null,
  );

  const segunda = inicioDaSemana(data);
  const carregar = useCallback(() => {
    api<Resposta>(`/agenda?de=${segunda}&ate=${somarDias(segunda, 6)}`)
      .then((x) => {
        setR(x);
        setErro(null);
      })
      .catch((e) => setErro((e as Error).message));
  }, [segunda]);
  useEffect(carregar, [carregar]);

  const dias = useMemo(
    () => Array.from({ length: 7 }, (_, i) => somarDias(segunda, i)),
    [segunda],
  );
  const porDia = useMemo(() => {
    const m = new Map<string, Agendamento[]>();
    for (const a of r?.itens ?? [])
      m.set(a.data, [...(m.get(a.data) ?? []), a]);
    return m;
  }, [r]);

  const fecharTudo = () => {
    setAberto(null);
    setMarcar(null);
    if (novoComCliente !== null) ir("agenda");
    carregar();
  };

  return (
    <div className="space-y-4 entrar-suave">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-titulo text-4xl font-semibold">Agenda</h1>
        {!eu.somenteLeitura && (
          <button
            onClick={() => setMarcar({ data: data < eu.hoje ? eu.hoje : data })}
            className="inline-flex items-center gap-1.5 rounded-full bg-marinho text-white text-sm font-semibold px-4 py-2 shadow-lg shadow-marinho/25 hover:-translate-y-px transition"
          >
            <Plus className="w-4 h-4" /> Marcar
          </button>
        )}
      </div>

      <div className="vidro rounded-2xl p-2">
        <div className="flex items-center justify-between px-1 pb-2">
          <button
            aria-label="Semana anterior"
            className="p-1.5 rounded-full hover:bg-white/70"
            onClick={() => setData(somarDias(data, -7))}
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2 text-sm">
            <span className="font-semibold">{mesAno(data)}</span>
            {data !== eu.hoje && (
              <button
                className="rounded-full bg-amarelo/40 px-2.5 py-0.5 text-xs font-semibold"
                onClick={() => setData(eu.hoje)}
              >
                Hoje
              </button>
            )}
          </div>
          <button
            aria-label="Próxima semana"
            className="p-1.5 rounded-full hover:bg-white/70"
            onClick={() => setData(somarDias(data, 7))}
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
        <div className="grid grid-cols-7 gap-1">
          {dias.map((d) => {
            const n = (porDia.get(d) ?? []).filter(
              (a) => a.status !== "cancelado",
            ).length;
            const sel = d === data && modo === "dia";
            return (
              <button
                key={d}
                onClick={() => {
                  setData(d);
                  setModo("dia");
                }}
                className={`rounded-xl py-1.5 flex flex-col items-center transition ${sel ? "bg-marinho text-white" : d === eu.hoje ? "bg-amarelo/30" : "hover:bg-white/70"}`}
              >
                <span
                  className={`text-[10px] uppercase ${sel ? "text-white/70" : "text-marinho/50"}`}
                >
                  {DIAS_CURTOS[diaDaSemana(d)]}
                </span>
                <span className="font-semibold">{Number(d.slice(8, 10))}</span>
                <span
                  className={`h-1.5 w-1.5 rounded-full mt-0.5 ${n ? (sel ? "bg-amarelo" : "bg-dourado") : "bg-transparent"}`}
                />
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex gap-1 rounded-full bg-white/60 p-1 w-fit text-sm">
        {(["dia", "semana"] as const).map((m) => (
          <button
            key={m}
            onClick={() => setModo(m)}
            className={`rounded-full px-4 py-1 font-medium ${modo === m ? "bg-white shadow" : "text-marinho/60"}`}
          >
            {m === "dia" ? "Dia" : "Semana"}
          </button>
        ))}
      </div>

      <Erro mensagem={erro} />
      {r && r.semana.length === 0 && (
        <Aviso>
          Você ainda não definiu seus horários de atendimento.{" "}
          <a
            href="#/horarios"
            className="font-semibold underline underline-offset-4"
          >
            Definir horários
          </a>
        </Aviso>
      )}

      {r &&
        (modo === "dia" ? (
          <Dia
            data={data}
            r={r}
            itens={porDia.get(data) ?? []}
            aoAbrir={setAberto}
            aoLivre={(hora) => !eu.somenteLeitura && setMarcar({ data, hora })}
          />
        ) : (
          <div className="space-y-4">
            {dias.map((d) => (
              <section key={d}>
                <button
                  className="font-semibold text-sm mb-1.5 hover:underline"
                  onClick={() => {
                    setData(d);
                    setModo("dia");
                  }}
                >
                  {DIAS[diaDaSemana(d)]}, {diaLongo(d)}
                </button>
                {folgaDe(r.folgas, d) ? (
                  <p className="text-sm text-marinho/50">
                    Folga
                    {folgaDe(r.folgas, d)?.motivo
                      ? `: ${folgaDe(r.folgas, d)?.motivo}`
                      : ""}
                  </p>
                ) : (porDia.get(d) ?? []).length === 0 ? (
                  <p className="text-sm text-marinho/40">Nada marcado</p>
                ) : (
                  <ul className="space-y-1.5">
                    {(porDia.get(d) ?? []).map((a) => (
                      <CartaoAgendamento key={a.id} a={a} aoAbrir={setAberto} />
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>
        ))}

      {aberto && (
        <JanelaDetalhe
          a={aberto}
          eu={eu}
          aoFechar={() => setAberto(null)}
          aoMudar={fecharTudo}
          aoRemarcar={() => {
            setMarcar({
              data: aberto.data,
              hora: paraHora(aberto.inicio_min),
              remarcar: aberto,
            });
            setAberto(null);
          }}
        />
      )}
      {marcar && (
        <JanelaMarcar inicial={marcar} eu={eu} aoFechar={fecharTudo} />
      )}
    </div>
  );
}

const folgaDe = (folgas: Folga[], d: string) =>
  folgas.find((f) => f.de <= d && d <= f.ate);

function CartaoAgendamento({
  a,
  aoAbrir,
}: {
  a: Agendamento;
  aoAbrir: (a: Agendamento) => void;
}) {
  return (
    <li>
      <button
        onClick={() => aoAbrir(a)}
        className={`vidro w-full rounded-2xl pl-3 pr-4 py-3 flex items-center gap-3 text-left hover:bg-white/80 transition ${a.status === "cancelado" ? "opacity-60" : ""}`}
      >
        <span
          className={`w-1 self-stretch rounded-full ${COR_STATUS[a.status]}`}
        />
        <div className="w-14 shrink-0">
          <p className="font-semibold leading-tight">
            {paraHora(a.inicio_min)}
          </p>
          <p className="text-xs text-marinho/50">{paraHora(a.fim_min)}</p>
        </div>
        <div className="flex-1 min-w-0">
          <p
            className={`font-semibold truncate ${a.status === "cancelado" ? "line-through" : ""}`}
          >
            {a.cliente_nome}
          </p>
          <p className="text-sm text-marinho/60 truncate">
            {a.servico_nome}
            {a.status !== "marcado" &&
              ` · ${NOMES_STATUS_AGENDAMENTO[a.status]}`}
          </p>
        </div>
        <span className="text-sm font-medium text-marinho/70">
          {reais(a.preco_centavos)}
        </span>
      </button>
    </li>
  );
}

/** Lista do dia: horários marcados e os espaços livres dentro do horário de atendimento. */
function Dia({
  data,
  r,
  itens,
  aoAbrir,
  aoLivre,
}: {
  data: string;
  r: Resposta;
  itens: Agendamento[];
  aoAbrir: (a: Agendamento) => void;
  aoLivre: (hora: string) => void;
}) {
  const folga = folgaDe(r.folgas, data);
  const intervalos = folga
    ? []
    : r.semana
        .filter((h) => h.dia === diaDaSemana(data))
        .sort((a, b) => a.inicio - b.inicio);
  const ativos = itens.filter((a) => a.status !== "cancelado");
  const corte = data === r.hoje ? r.agoraMin : data < r.hoje ? 1440 : 0;

  // Espaços livres: partes dos intervalos sem nada marcado (só os de 15 minutos ou mais, e que ainda não passaram).
  const livres: { inicio: number; fim: number }[] = [];
  for (const iv of intervalos) {
    let cursor = Math.max(iv.inicio, corte);
    for (const a of ativos
      .filter((x) => x.fim_min > iv.inicio && x.inicio_min < iv.fim)
      .sort((x, y) => x.inicio_min - y.inicio_min)) {
      if (a.inicio_min - cursor >= 15)
        livres.push({ inicio: cursor, fim: a.inicio_min });
      cursor = Math.max(cursor, a.fim_min);
    }
    if (iv.fim - cursor >= 15) livres.push({ inicio: cursor, fim: iv.fim });
  }
  const linhas = [
    ...itens.map((a) => ({ t: a.inicio_min, a })),
    ...livres.map((l) => ({ t: l.inicio, l })),
  ].sort((x, y) => x.t - y.t || ("a" in x ? -1 : 1));
  const total = ativos.reduce((s, a) => s + a.preco_centavos, 0);

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between">
        <h2 className="font-semibold">
          {DIAS[diaDaSemana(data)]}, {diaLongo(data)}
        </h2>
        {ativos.length > 0 && (
          <span className="text-sm text-marinho/60">
            {ativos.length} {ativos.length === 1 ? "cliente" : "clientes"} ·{" "}
            {reais(total)}
          </span>
        )}
      </div>
      {folga && (
        <Aviso tom="neutro">
          <span className="inline-flex items-center gap-1.5">
            <CalendarOff className="w-4 h-4" /> Folga
            {folga.motivo ? `: ${folga.motivo}` : ""}
          </span>
        </Aviso>
      )}
      {!folga &&
        intervalos.length === 0 &&
        r.semana.length > 0 &&
        itens.length === 0 && (
          <p className="text-sm text-marinho/50">Você não atende neste dia.</p>
        )}
      <ul className="space-y-1.5">
        {linhas.map((x) =>
          "a" in x && x.a ? (
            <CartaoAgendamento key={x.a.id} a={x.a} aoAbrir={aoAbrir} />
          ) : (
            "l" in x &&
            x.l && (
              <li key={`l${x.l.inicio}`}>
                <button
                  onClick={() => aoLivre(paraHora(x.l!.inicio))}
                  className="w-full rounded-2xl border-2 border-dashed border-marinho/15 px-4 py-2.5 flex items-center gap-3 text-left text-sm text-marinho/55 hover:border-dourado hover:text-marinho transition"
                >
                  <span className="w-14 shrink-0 font-medium">
                    {paraHora(x.l.inicio)}
                  </span>
                  <span className="flex-1">
                    Livre até {paraHora(x.l.fim)} (
                    {duracao(x.l.fim - x.l.inicio)})
                  </span>
                  <Plus className="w-4 h-4" />
                </button>
              </li>
            )
          ),
        )}
      </ul>
      {!folga && intervalos.length > 0 && linhas.length === 0 && (
        <p className="text-sm text-marinho/50">
          O horário deste dia já passou.
        </p>
      )}
    </div>
  );
}

function JanelaDetalhe({
  a,
  eu,
  aoFechar,
  aoMudar,
  aoRemarcar,
}: {
  a: Agendamento;
  eu: Eu;
  aoFechar: () => void;
  aoMudar: () => void;
  aoRemarcar: () => void;
}) {
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [confirmarCancelar, setConfirmarCancelar] = useState(false);
  // Depois de "Atendida", a janela continua aberta para oferecer a pesquisa de satisfação.
  const [statusAtual, setStatusAtual] = useState<StatusAgendamento>(a.status);
  const [mudou, setMudou] = useState(false);
  const [pesquisaEnviada, setPesquisaEnviada] = useState(
    a.pesquisa_enviada > 0,
  );
  const fechar = () => (mudou ? aoMudar() : aoFechar());

  async function pedirAvaliacao() {
    // A aba do WhatsApp abre já no clique (senão o navegador bloqueia) e recebe o link quando ele chega.
    const aba = window.open("about:blank", "_blank");
    setOcupado(true);
    setErro(null);
    try {
      const r = await api<{ link: string }>(`/agendamentos/${a.id}/pesquisa`, {
        corpo: {},
      });
      const url = linkWhatsapp(
        a.cliente_telefone,
        mensagemPesquisa(a.cliente_nome, eu.nome, r.link),
      );
      if (aba) aba.location.href = url;
      else window.location.href = url;
      setPesquisaEnviada(true);
      setMudou(true);
    } catch (e) {
      aba?.close();
      setErro((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  async function status(s: StatusAgendamento) {
    setOcupado(true);
    setErro(null);
    try {
      await api(`/agendamentos/${a.id}/status`, { corpo: { status: s } });
      if (s === "concluido") {
        setStatusAtual("concluido");
        setMudou(true);
        setOcupado(false);
      } else aoMudar();
    } catch (e) {
      setErro((e as Error).message);
      setOcupado(false);
    }
  }
  const passou = a.data < eu.hoje;
  const ro = eu.somenteLeitura;

  return (
    <Janela titulo={a.cliente_nome} aoFechar={fechar}>
      <Erro mensagem={erro} />
      <div className="space-y-1 text-sm mb-4">
        <p className="font-semibold text-base">{a.servico_nome}</p>
        <p className="flex items-center gap-1.5 text-marinho/70">
          <Clock className="w-4 h-4" /> {diaCurto(a.data)},{" "}
          {paraHora(a.inicio_min)} às {paraHora(a.fim_min)} ·{" "}
          {reais(a.preco_centavos)}
        </p>
        <p className="text-marinho/70">
          Situação: {NOMES_STATUS_AGENDAMENTO[statusAtual]}
          {statusAtual === "cancelado" && a.cancelado_pela_cliente
            ? " pela cliente, na sua página"
            : ""}
        </p>
        {a.origem === "cliente" && (
          <p className="text-dourado-escuro font-medium">
            Marcado pela cliente na sua página
          </p>
        )}
        {a.observacoes && (
          <p className="whitespace-pre-line pt-1">{a.observacoes}</p>
        )}
      </div>
      <div className="space-y-2">
        {statusAtual === "marcado" && (
          <a
            href={linkWhatsapp(
              a.cliente_telefone,
              mensagemConfirmacao(a, eu.nome),
            )}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-center gap-2 rounded-xl bg-emerald-600 text-white font-semibold py-3 hover:bg-emerald-700"
          >
            <MessageCircle className="w-5 h-5" /> Confirmar pelo WhatsApp
          </a>
        )}
        {statusAtual === "concluido" &&
          (a.pesquisa_nota ? (
            <p className="text-center text-sm">
              Avaliação da cliente: <Estrelas nota={a.pesquisa_nota} />
            </p>
          ) : (
            !ro && (
              <div className="rounded-2xl bg-amarelo/15 border border-amarelo/50 px-4 py-3 text-sm">
                <p className="mb-2">
                  {pesquisaEnviada
                    ? "Pesquisa enviada. Se ela não recebeu, mande de novo:"
                    : `Peça para ${primeiroNome(a.cliente_nome)} avaliar o atendimento. Leva 10 segundos.`}
                </p>
                <button
                  type="button"
                  disabled={ocupado}
                  onClick={pedirAvaliacao}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 text-white font-semibold py-2.5 hover:bg-emerald-700 disabled:opacity-50"
                >
                  <Star className="w-4 h-4" />{" "}
                  {pesquisaEnviada
                    ? "Mandar a pesquisa de novo"
                    : "Pedir avaliação pelo WhatsApp"}
                </button>
              </div>
            )
          ))}
        {statusAtual !== "marcado" && (
          <a
            href={linkWhatsapp(a.cliente_telefone)}
            target="_blank"
            rel="noreferrer"
            className="block text-center text-sm font-medium text-emerald-700 hover:underline"
          >
            WhatsApp {formatarTelefone(a.cliente_telefone)}
          </a>
        )}
        {!ro && statusAtual === "marcado" && (
          <div className="grid grid-cols-2 gap-2">
            <BotaoSecundario
              disabled={ocupado}
              onClick={() => status("concluido")}
            >
              <Check className="w-4 h-4" /> Atendida
            </BotaoSecundario>
            <BotaoSecundario
              disabled={ocupado}
              onClick={() => status("faltou")}
            >
              <UserX className="w-4 h-4" /> Faltou
            </BotaoSecundario>
            {!passou && (
              <BotaoSecundario disabled={ocupado} onClick={aoRemarcar}>
                <RotateCcw className="w-4 h-4" /> Remarcar
              </BotaoSecundario>
            )}
            <BotaoSecundario
              disabled={ocupado}
              onClick={() => setConfirmarCancelar(true)}
              className="!text-red-700 !border-red-200"
            >
              <X className="w-4 h-4" /> Cancelar
            </BotaoSecundario>
          </div>
        )}
        {!ro && statusAtual !== "marcado" && (
          <BotaoSecundario
            disabled={ocupado}
            onClick={() => status("marcado")}
            className="w-full"
          >
            <RotateCcw className="w-4 h-4" /> Voltar para Marcado
          </BotaoSecundario>
        )}
        {confirmarCancelar && (
          <Aviso tom="vermelho">
            <p className="mb-2">
              Cancelar o horário de {primeiroNome(a.cliente_nome)}? O espaço
              fica livre na agenda.
            </p>
            <div className="flex gap-3">
              <button
                className="font-semibold underline underline-offset-4"
                disabled={ocupado}
                onClick={() => status("cancelado")}
              >
                Sim, cancelar
              </button>
              <button
                className="underline underline-offset-4"
                onClick={() => setConfirmarCancelar(false)}
              >
                Não
              </button>
            </div>
          </Aviso>
        )}
      </div>
    </Janela>
  );
}

type ClienteBusca = { id: string; nome: string; telefone: string };

function JanelaMarcar({
  inicial,
  eu,
  aoFechar,
}: {
  inicial: {
    data: string;
    hora?: string;
    clienteId?: string;
    remarcar?: Agendamento;
  };
  eu: Eu;
  aoFechar: () => void;
}) {
  const rem = inicial.remarcar;
  const [servicos, setServicos] = useState<Servico[] | null>(null);
  const [servicoId, setServicoId] = useState(rem?.servico_id ?? "");
  const [cliente, setCliente] = useState<ClienteBusca | null>(
    rem
      ? {
          id: rem.cliente_id,
          nome: rem.cliente_nome,
          telefone: rem.cliente_telefone,
        }
      : null,
  );
  const [busca, setBusca] = useState("");
  const [achadas, setAchadas] = useState<ClienteBusca[]>([]);
  const [nova, setNova] = useState<{ nome: string; telefone: string } | null>(
    null,
  );
  const [data, setData] = useState(inicial.data);
  const [hora, setHora] = useState(inicial.hora ?? "");
  const [livres, setLivres] = useState<string[] | null>(null);
  const [observacoes, setObservacoes] = useState(rem?.observacoes ?? "");
  const [erro, setErro] = useState<string | null>(null);
  const [perguntarEncaixe, setPerguntarEncaixe] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [feito, setFeito] = useState<Agendamento | null>(null);

  useEffect(() => {
    api<{ itens: Servico[] }>("/servicos").then((r) => {
      const ativos = r.itens.filter((s) => s.ativo || s.id === rem?.servico_id);
      setServicos(ativos);
      if (!rem && ativos.length === 1) setServicoId(ativos[0].id);
    });
    if (inicial.clienteId)
      api<{ cliente: ClienteBusca }>(`/clientes/${inicial.clienteId}`)
        .then((r) => setCliente(r.cliente))
        .catch(() => {});
  }, [inicial.clienteId, rem]);

  useEffect(() => {
    if (cliente || nova || busca.trim().length < 2) return setAchadas([]);
    const t = setTimeout(() => {
      api<{ itens: ClienteBusca[] }>(
        `/clientes?busca=${encodeURIComponent(busca)}`,
      ).then((r) => setAchadas(r.itens.slice(0, 6)));
    }, 200);
    return () => clearTimeout(t);
  }, [busca, cliente, nova]);

  const servico = servicos?.find((s) => s.id === servicoId) ?? null;
  const duracaoMin =
    servico?.duracao_min ?? (rem ? rem.fim_min - rem.inicio_min : null);
  useEffect(() => {
    if (!duracaoMin || !data) return setLivres(null);
    api<{ livres: string[] }>(
      `/agenda/livres?data=${data}&duracao=${duracaoMin}${rem ? `&ignorar=${rem.id}` : ""}`,
    )
      .then((r) => setLivres(r.livres))
      .catch(() => setLivres([]));
  }, [data, duracaoMin, rem]);

  async function salvar(forcar = false) {
    setErro(null);
    setPerguntarEncaixe(null);
    if (!servicoId) return setErro("Escolha o serviço.");
    if (!rem && !cliente && !nova)
      return setErro("Escolha a cliente ou cadastre uma nova.");
    if (paraMinutos(hora) === null) return setErro("Escolha a hora.");
    setEnviando(true);
    try {
      if (rem) {
        await api(`/agendamentos/${rem.id}`, {
          corpo: { data, hora, servicoId, observacoes, forcar },
        });
        aoFechar();
        return;
      }
      await api<{ id: string }>("/agendamentos", {
        corpo: {
          servicoId,
          data,
          hora,
          observacoes,
          forcar,
          ...(cliente ? { clienteId: cliente.id } : { novaCliente: nova }),
        },
      });
      setFeito({
        cliente_nome: cliente?.nome ?? nova!.nome,
        cliente_telefone: (cliente?.telefone ?? nova!.telefone).replace(
          /\D/g,
          "",
        ),
        servico_nome: servico!.nome,
        data,
        inicio_min: paraMinutos(hora)!,
      } as Agendamento);
    } catch (e) {
      if (e instanceof ErroApi && e.codigo === "fora_do_horario")
        setPerguntarEncaixe(e.message);
      else setErro((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  if (feito)
    return (
      <Janela titulo="Horário marcado!" aoFechar={aoFechar}>
        <p className="text-sm text-marinho/75 mb-4">
          {feito.cliente_nome}, {feito.servico_nome}, {diaCurto(feito.data)} às{" "}
          {paraHora(feito.inicio_min)}.
        </p>
        <a
          href={linkWhatsapp(
            feito.cliente_telefone,
            mensagemConfirmacao(feito, eu.nome),
          )}
          target="_blank"
          rel="noreferrer"
          className="flex items-center justify-center gap-2 rounded-xl bg-emerald-600 text-white font-semibold py-3 mb-3 hover:bg-emerald-700"
        >
          <MessageCircle className="w-5 h-5" /> Mandar confirmação no WhatsApp
        </a>
        <BotaoSecundario onClick={aoFechar} className="w-full">
          Fechar
        </BotaoSecundario>
      </Janela>
    );

  return (
    <Janela titulo={rem ? "Remarcar" : "Marcar horário"} aoFechar={aoFechar}>
      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          salvar();
        }}
        className="max-h-[70vh] overflow-y-auto -mx-1 px-1"
      >
        <Erro mensagem={erro} />
        {servicos && servicos.length === 0 && (
          <div className="mb-4">
            <Aviso>
              Cadastre pelo menos um serviço antes.{" "}
              <a
                href="#/servicos"
                onClick={aoFechar}
                className="font-semibold underline underline-offset-4"
              >
                Cadastrar serviços
              </a>
            </Aviso>
          </div>
        )}

        {/* Cliente */}
        <span className="block text-xs font-semibold uppercase tracking-wide text-marinho/60 mb-1.5">
          Cliente
        </span>
        {cliente ? (
          <div className="mb-4 flex items-center justify-between rounded-xl bg-white/80 border border-white px-4 py-2.5">
            <span>
              <strong>{cliente.nome}</strong>{" "}
              <span className="text-sm text-marinho/60">
                {formatarTelefone(cliente.telefone)}
              </span>
            </span>
            {!rem && (
              <button
                type="button"
                className="text-sm text-dourado-escuro font-medium"
                onClick={() => setCliente(null)}
              >
                Trocar
              </button>
            )}
          </div>
        ) : nova ? (
          <div className="mb-1">
            <Campo
              rotulo="Nome da nova cliente"
              required
              value={nova.nome}
              onChange={(e) => setNova({ ...nova, nome: e.target.value })}
            />
            <Campo
              rotulo="WhatsApp dela"
              inputMode="tel"
              required
              placeholder="(81) 99999-9999"
              value={nova.telefone}
              onChange={(e) =>
                setNova({ ...nova, telefone: mascararTelefone(e.target.value) })
              }
            />
            <button
              type="button"
              className="text-sm text-dourado-escuro font-medium mb-4"
              onClick={() => setNova(null)}
            >
              ← Buscar cliente já cadastrada
            </button>
          </div>
        ) : (
          <div className="mb-4">
            <input
              autoFocus
              placeholder="Buscar por nome ou WhatsApp"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              className="w-full rounded-xl border border-white/80 bg-white/70 px-4 py-2.5 outline-none focus:bg-white focus:border-dourado focus:ring-4 focus:ring-amarelo/30"
            />
            {achadas.length > 0 && (
              <ul className="mt-1 rounded-xl bg-white shadow divide-y divide-marinho/5 overflow-hidden">
                {achadas.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      className="w-full text-left px-4 py-2 hover:bg-marfim"
                      onClick={() => setCliente(c)}
                    >
                      {c.nome}{" "}
                      <span className="text-sm text-marinho/50">
                        {formatarTelefone(c.telefone)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <button
              type="button"
              className="mt-2 text-sm text-dourado-escuro font-medium"
              onClick={() =>
                setNova({
                  nome: /\d/.test(busca) ? "" : busca,
                  telefone: /\d/.test(busca) ? mascararTelefone(busca) : "",
                })
              }
            >
              + Cadastrar nova cliente
            </button>
          </div>
        )}

        {/* Serviço */}
        <label className="block mb-4">
          <span className="block text-xs font-semibold uppercase tracking-wide text-marinho/60 mb-1.5">
            Serviço
          </span>
          <select
            value={servicoId}
            onChange={(e) => setServicoId(e.target.value)}
            className="w-full rounded-xl border border-white/80 bg-white/70 px-3 py-2.5 outline-none focus:bg-white focus:border-dourado focus:ring-4 focus:ring-amarelo/30"
          >
            <option value="">Escolha…</option>
            {servicos?.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nome} · {duracao(s.duracao_min)} · {reais(s.preco_centavos)}
              </option>
            ))}
          </select>
        </label>

        {/* Dia e hora */}
        <div className="grid grid-cols-2 gap-3">
          <Campo
            rotulo="Dia"
            type="date"
            min={eu.hoje}
            required
            value={data}
            onChange={(e) => setData(e.target.value)}
          />
          <Campo
            rotulo="Hora"
            type="time"
            step={300}
            required
            value={hora}
            onChange={(e) => setHora(e.target.value)}
          />
        </div>
        {livres && (
          <div className="mb-4 -mt-1">
            <p className="text-xs text-marinho/60 mb-1.5">
              {livres.length
                ? "Horários livres:"
                : "Nenhum horário livre neste dia para esse serviço (dá para marcar um encaixe na hora acima)."}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {livres.slice(0, 40).map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => setHora(h)}
                  className={`rounded-full px-3 py-1 text-sm border transition ${h === hora ? "bg-marinho text-white border-marinho" : "bg-white/70 border-marinho/10 hover:border-dourado"}`}
                >
                  {h}
                </button>
              ))}
            </div>
          </div>
        )}
        <AreaTexto
          rotulo="Observação (opcional)"
          rows={2}
          value={observacoes}
          onChange={(e) => setObservacoes(e.target.value)}
        />

        {perguntarEncaixe ? (
          <Aviso>
            <p className="mb-2">{perguntarEncaixe}</p>
            <div className="flex gap-3">
              <button
                type="button"
                disabled={enviando}
                className="font-semibold underline underline-offset-4"
                onClick={() => salvar(true)}
              >
                Marcar mesmo assim
              </button>
              <button
                type="button"
                className="underline underline-offset-4"
                onClick={() => setPerguntarEncaixe(null)}
              >
                Escolher outro horário
              </button>
            </div>
          </Aviso>
        ) : (
          <div className="flex gap-3">
            <BotaoSecundario onClick={aoFechar} className="flex-1">
              Cancelar
            </BotaoSecundario>
            <div className="flex-1">
              <Botao disabled={enviando}>
                {enviando ? "Salvando…" : rem ? "Remarcar" : "Marcar"}
              </Botao>
            </div>
          </div>
        )}
      </form>
    </Janela>
  );
}
