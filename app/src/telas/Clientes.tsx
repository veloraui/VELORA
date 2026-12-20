import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  Cake,
  ChevronRight,
  Download,
  MessageCircle,
  Pencil,
  Plus,
  Search,
  Star,
} from "lucide-react";
import {
  api,
  dia,
  diaCurto,
  formatarTelefone,
  linkWhatsapp,
  mascararTelefone,
  NOMES_STATUS_AGENDAMENTO,
  paraHora,
  primeiroNome,
  reais,
  type StatusAgendamento,
} from "../api";
import {
  AreaTexto,
  Aviso,
  Botao,
  BotaoSecundario,
  Campo,
  Erro,
  Janela,
} from "../ui";
import { ir } from "../rota";
import { Voltar } from "./Servicos";

type ItemLista = {
  id: string;
  nome: string;
  telefone: string;
  aniversario: string | null;
  ultima_visita: string | null;
  atendimentos: number;
};
type Cliente = {
  id: string;
  nome: string;
  telefone: string;
  email: string | null;
  aniversario: string | null;
  observacoes: string | null;
  criado_em: string;
};
type Historico = {
  id: string;
  servico_nome: string;
  preco_centavos: number;
  data: string;
  inicio_min: number;
  status: StatusAgendamento;
};

const FILTROS = [
  { id: "", rotulo: "Todas" },
  { id: "aniversario", rotulo: "Aniversariantes do mês" },
  { id: "sumidas", rotulo: "Sumidas há 60 dias" },
  { id: "novas", rotulo: "Novas (30 dias)" },
];
const mensagemFiltro = (filtro: string, nome: string, profissional: string) =>
  filtro === "aniversario"
    ? `Oi, ${primeiroNome(nome)}! Feliz aniversário! Que tal se presentear com um horário este mês? Beijo, ${primeiroNome(profissional)}`
    : filtro === "sumidas"
      ? `Oi, ${primeiroNome(nome)}! Estou com saudade de você por aqui. Quer marcar um horário? ${primeiroNome(profissional)}`
      : undefined;

export function Clientes({
  somenteLeitura,
  nomeProfissional,
}: {
  somenteLeitura: boolean;
  nomeProfissional: string;
}) {
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState("");
  const [itens, setItens] = useState<ItemLista[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [nova, setNova] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      api<{ itens: ItemLista[] }>(
        `/clientes?busca=${encodeURIComponent(busca)}&filtro=${filtro}`,
      )
        .then((r) => setItens(r.itens))
        .catch((e) => setErro((e as Error).message));
    }, 200);
    return () => clearTimeout(t);
  }, [busca, filtro]);

  return (
    <div className="space-y-5 entrar-suave">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-titulo text-4xl font-semibold">Clientes</h1>
        {!somenteLeitura && (
          <BotaoSecundario onClick={() => setNova(true)}>
            <Plus className="w-4 h-4" /> Nova cliente
          </BotaoSecundario>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <a
          href="#/avaliacoes"
          className="inline-flex items-center gap-1.5 rounded-xl border border-marinho/15 bg-white/70 px-3 py-1.5 text-sm font-medium hover:bg-white"
        >
          <Star className="w-4 h-4 text-dourado" /> Avaliações
        </a>
        {!somenteLeitura && (
          <a
            href="/api/contatos.csv"
            download
            className="inline-flex items-center gap-1.5 rounded-xl border border-marinho/15 bg-white/70 px-3 py-1.5 text-sm font-medium hover:bg-white"
          >
            <Download className="w-4 h-4" /> Exportar contatos (Excel)
          </a>
        )}
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
        {FILTROS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFiltro(f.id)}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium transition ${filtro === f.id ? "bg-marinho text-white" : "bg-white/60 hover:bg-white"}`}
          >
            {f.rotulo}
          </button>
        ))}
      </div>
      <label className="flex items-center gap-2 rounded-xl border border-white/80 bg-white/70 px-4 py-2.5 focus-within:bg-white focus-within:border-dourado focus-within:ring-4 focus-within:ring-amarelo/30">
        <Search className="w-4 h-4 text-marinho/40" />
        <input
          className="flex-1 bg-transparent outline-none"
          placeholder="Buscar por nome ou WhatsApp"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
      </label>
      <Erro mensagem={erro} />
      {itens && itens.length === 0 && (
        <Aviso tom="neutro">
          {busca || filtro
            ? "Nenhuma cliente encontrada."
            : "Suas clientes aparecem aqui. Cadastre aqui ou direto na hora de marcar um horário."}
        </Aviso>
      )}
      <ul className="space-y-2">
        {itens?.map((c) => (
          <li key={c.id}>
            <div className="vidro rounded-2xl flex items-center hover:bg-white/80 transition">
              <a
                href={`#/clientes/${c.id}`}
                className="flex-1 min-w-0 px-4 py-3 flex items-center gap-3"
              >
                <Avatar nome={c.nome} />
                <div className="flex-1 min-w-0">
                  <p className="font-semibold truncate">{c.nome}</p>
                  <p className="text-sm text-marinho/60 truncate">
                    {filtro === "aniversario" && c.aniversario
                      ? `Aniversário dia ${c.aniversario.slice(3)}`
                      : `${formatarTelefone(c.telefone)}${c.ultima_visita ? ` · última visita ${dia(c.ultima_visita)}` : ""}`}
                  </p>
                </div>
                {!mensagemFiltro(filtro, c.nome, nomeProfissional) && (
                  <ChevronRight className="w-4 h-4 text-marinho/30" />
                )}
              </a>
              {mensagemFiltro(filtro, c.nome, nomeProfissional) && (
                <a
                  href={linkWhatsapp(
                    c.telefone,
                    mensagemFiltro(filtro, c.nome, nomeProfissional),
                  )}
                  target="_blank"
                  rel="noreferrer"
                  title="Mandar mensagem pronta no WhatsApp"
                  className="mr-3 w-10 h-10 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0 hover:bg-emerald-700"
                >
                  <MessageCircle className="w-5 h-5" />
                </a>
              )}
            </div>
          </li>
        ))}
      </ul>
      {nova && (
        <JanelaCliente
          cliente={null}
          aoFechar={() => setNova(false)}
          aoSalvar={(id) => ir(`clientes/${id}`)}
        />
      )}
    </div>
  );
}

export function Avatar({ nome }: { nome: string }) {
  const iniciais = nome
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
  return (
    <div className="w-10 h-10 rounded-full bg-gradient-to-br from-dourado to-amarelo text-marinho font-semibold flex items-center justify-center shrink-0">
      {iniciais}
    </div>
  );
}

export function FichaCliente({
  id,
  somenteLeitura,
}: {
  id: string;
  somenteLeitura: boolean;
}) {
  const [d, setD] = useState<{
    cliente: Cliente;
    historico: Historico[];
    resumo: { atendimentos: number; totalCentavos: number; faltas: number };
  } | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [editar, setEditar] = useState(false);
  const carregar = useCallback(() => {
    api<NonNullable<typeof d>>(`/clientes/${encodeURIComponent(id)}`)
      .then(setD)
      .catch((e) => setErro((e as Error).message));
  }, [id]);
  useEffect(carregar, [carregar]);

  if (erro) return <Erro mensagem={erro} />;
  if (!d) return <p className="text-marinho/60">Carregando…</p>;
  const c = d.cliente;
  const [mes, diaAniv] = c.aniversario ? c.aniversario.split("-") : [];

  return (
    <div className="space-y-5 entrar-suave">
      <Voltar para="clientes" rotulo="Clientes" />
      <div className="flex items-center gap-4">
        <Avatar nome={c.nome} />
        <div className="flex-1 min-w-0">
          <h1 className="font-titulo text-3xl sm:text-4xl font-semibold leading-tight">
            {c.nome}
          </h1>
          <p className="text-sm text-marinho/60">
            Cliente desde {dia(c.criado_em.slice(0, 10))}
          </p>
        </div>
        {!somenteLeitura && (
          <button
            aria-label="Editar"
            onClick={() => setEditar(true)}
            className="p-2 rounded-full hover:bg-white/70"
          >
            <Pencil className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Numero rotulo="Atendimentos" valor={String(d.resumo.atendimentos)} />
        <Numero rotulo="Total gasto" valor={reais(d.resumo.totalCentavos)} />
        <Numero rotulo="Faltas" valor={String(d.resumo.faltas)} />
      </div>

      <section className="vidro rounded-3xl p-5 space-y-3 text-sm">
        <a
          href={linkWhatsapp(c.telefone, `Oi, ${primeiroNome(c.nome)}!`)}
          target="_blank"
          rel="noreferrer"
          className="flex items-center justify-center gap-2 rounded-xl bg-emerald-600 text-white font-semibold py-3 hover:bg-emerald-700"
        >
          <MessageCircle className="w-5 h-5" /> WhatsApp{" "}
          {formatarTelefone(c.telefone)}
        </a>
        {c.email && (
          <p>
            <span className="text-marinho/60">E-mail:</span> {c.email}
          </p>
        )}
        {c.aniversario && (
          <p className="flex items-center gap-1.5">
            <Cake className="w-4 h-4 text-dourado-escuro" /> Aniversário em{" "}
            {diaAniv}/{mes}
          </p>
        )}
        {c.observacoes && (
          <p className="whitespace-pre-line">
            <span className="text-marinho/60">Observações:</span>{" "}
            {c.observacoes}
          </p>
        )}
      </section>

      <section className="vidro rounded-3xl p-5">
        <div className="flex items-center justify-between mb-2">
          <h2 className="font-semibold">Histórico</h2>
          {!somenteLeitura && (
            <a
              href={`#/agenda/novo/${c.id}`}
              className="text-sm font-medium text-dourado-escuro hover:underline underline-offset-4"
            >
              + Marcar horário
            </a>
          )}
        </div>
        {d.historico.length === 0 ? (
          <p className="text-sm text-marinho/60">Nenhum atendimento ainda.</p>
        ) : (
          <ul className="divide-y divide-marinho/10 text-sm">
            {d.historico.map((h) => (
              <li key={h.id} className="flex justify-between gap-3 py-2.5">
                <span>
                  <strong>{h.servico_nome}</strong>
                  <span className="block text-xs text-marinho/55">
                    {diaCurto(h.data)} às {paraHora(h.inicio_min)} ·{" "}
                    {NOMES_STATUS_AGENDAMENTO[h.status]}
                  </span>
                </span>
                <span
                  className={
                    h.status === "concluido"
                      ? "font-semibold"
                      : h.status === "marcado"
                        ? "text-marinho/60"
                        : "text-marinho/40 line-through"
                  }
                >
                  {reais(h.preco_centavos)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      {editar && (
        <JanelaCliente
          cliente={c}
          aoFechar={() => setEditar(false)}
          aoSalvar={() => {
            setEditar(false);
            carregar();
          }}
        />
      )}
    </div>
  );
}

function Numero({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="vidro rounded-2xl px-3 py-3 text-center">
      <p className="font-semibold text-lg leading-tight">{valor}</p>
      <p className="text-[11px] uppercase tracking-wide text-marinho/55">
        {rotulo}
      </p>
    </div>
  );
}

function JanelaCliente({
  cliente,
  aoFechar,
  aoSalvar,
}: {
  cliente: Cliente | null;
  aoFechar: () => void;
  aoSalvar: (id: string) => void;
}) {
  const [nome, setNome] = useState(cliente?.nome ?? "");
  const [telefone, setTelefone] = useState(
    cliente ? formatarTelefone(cliente.telefone) : "",
  );
  const [email, setEmail] = useState(cliente?.email ?? "");
  const [aniversario, setAniversario] = useState(
    cliente?.aniversario
      ? cliente.aniversario.split("-").reverse().join("/")
      : "",
  );
  const [observacoes, setObservacoes] = useState(cliente?.observacoes ?? "");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    const m = /^(\d{1,2})\/(\d{1,2})$/.exec(aniversario.trim());
    if (aniversario.trim() && !m)
      return setErro("Aniversário no formato dia/mês, por exemplo 25/03.");
    setEnviando(true);
    setErro(null);
    try {
      const corpo = {
        nome,
        telefone,
        email,
        observacoes,
        aniversario: m
          ? `${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`
          : "",
      };
      const r = await api<{ id?: string }>(
        cliente ? `/clientes/${cliente.id}` : "/clientes",
        { corpo },
      );
      aoSalvar(r.id ?? cliente!.id);
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Janela
      titulo={cliente ? "Editar cliente" : "Nova cliente"}
      aoFechar={aoFechar}
    >
      <form onSubmit={salvar}>
        <Erro mensagem={erro} />
        <Campo
          rotulo="Nome"
          required
          autoFocus
          value={nome}
          onChange={(e) => setNome(e.target.value)}
        />
        <Campo
          rotulo="WhatsApp"
          inputMode="tel"
          required
          placeholder="(81) 99999-9999"
          value={telefone}
          onChange={(e) => setTelefone(mascararTelefone(e.target.value))}
        />
        <div className="grid grid-cols-2 gap-3">
          <Campo
            rotulo="E-mail (opcional)"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Campo
            rotulo="Aniversário (opcional)"
            placeholder="25/03"
            inputMode="numeric"
            value={aniversario}
            onChange={(e) => setAniversario(e.target.value)}
          />
        </div>
        <AreaTexto
          rotulo="Observações (opcional)"
          rows={2}
          placeholder="Ex.: alergia a amônia, prefere manhã"
          value={observacoes}
          onChange={(e) => setObservacoes(e.target.value)}
        />
        <div className="flex gap-3">
          <BotaoSecundario onClick={aoFechar} className="flex-1">
            Cancelar
          </BotaoSecundario>
          <div className="flex-1">
            <Botao disabled={enviando}>
              {enviando ? "Salvando…" : "Salvar"}
            </Botao>
          </div>
        </div>
      </form>
    </Janela>
  );
}
