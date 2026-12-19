import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { ArrowLeft, Ban, CalendarDays, CreditCard, ExternalLink, Eye, IdCard, Mail, Pencil, Phone, RotateCcw, StickyNote } from "lucide-react";
import { api, dataRecife, dia, ErroApi, formatarCpf, formatarTelefone, NOMES_STATUS, type Status } from "../api";
import { AreaTexto, Botao, BotaoSecundario, Campo, Erro, Janela, SeloStatus } from "../ui";
import { CamposDados, type Dados } from "./NovaProfissional";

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
  criada_em: string;
};
type Historico = { id: number; de: Status | null; para: Status; quando: string; origem: string; motivo: string | null };
type Anotacao = { id: number; texto: string; autor: string | null; quando: string };
type Resposta = { profissional: Profissional; historico: Historico[]; anotacoes: Anotacao[] };

const ORIGENS: Record<string, string> = { socio: "pelos sócios", automatico: "automático", webhook: "pagamento" };

export function Ficha({ id, aoExpirar }: { id: string; aoExpirar: () => void }) {
  const [dados, setDados] = useState<Resposta | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [janela, setJanela] = useState<"editar" | "suspender" | "reativar" | null>(null);

  const carregar = useCallback(() => {
    api<Resposta>(`/profissionais/${encodeURIComponent(id)}`)
      .then((d) => {
        setDados(d);
        setErro(null);
      })
      .catch((e) => (e instanceof ErroApi && e.status === 401 ? aoExpirar() : setErro(e.message)));
  }, [id, aoExpirar]);
  useEffect(carregar, [carregar]);

  const voltar = (
    <a href="#/profissionais" className="inline-flex items-center gap-1.5 text-sm text-marinho/60 hover:text-marinho mb-3">
      <ArrowLeft className="w-4 h-4" /> Profissionais
    </a>
  );
  if (erro) return <div>{voltar}<p className="vidro rounded-2xl p-6">{erro}</p></div>;
  if (!dados) return <p className="text-marinho/60">Carregando…</p>;
  const p = dados.profissional;
  const fechar = () => setJanela(null);
  const concluir = () => {
    setJanela(null);
    carregar();
  };

  return (
    <div className="entrar-suave">
      {voltar}
      <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-titulo text-4xl sm:text-5xl font-semibold leading-tight">{p.nome}</h1>
            <SeloStatus status={p.status} nome={NOMES_STATUS[p.status]} />
          </div>
          <p className="text-marinho/60">
            Cadastrada em {dataRecife(p.criada_em).slice(0, 10)} {p.origem === "admin" ? "pelos sócios" : "pelo site"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <BotaoSecundario onClick={() => setJanela("editar")}>
            <Pencil className="w-4 h-4" /> Editar
          </BotaoSecundario>
          {p.status === "suspensa" ? (
            <BotaoSecundario onClick={() => setJanela("reativar")} className="!border-emerald-300 !text-emerald-800">
              <RotateCcw className="w-4 h-4" /> Reativar
            </BotaoSecundario>
          ) : p.status !== "cancelada" ? (
            <BotaoSecundario onClick={() => setJanela("suspender")} className="!border-red-200 !text-red-700">
              <Ban className="w-4 h-4" /> Suspender
            </BotaoSecundario>
          ) : null}
          <BotaoSecundario disabled title="Chega quando o app da profissional existir (Fase 5)">
            <Eye className="w-4 h-4" /> Ver como a profissional
          </BotaoSecundario>
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-3">
        <div className="space-y-5 xl:col-span-2">
          <div className="grid gap-5 md:grid-cols-2 items-start">
            <section className="vidro rounded-3xl p-5">
              <h3 className="font-semibold mb-3">Dados</h3>
              <ul className="space-y-2.5 text-sm">
                <Linha icone={<Mail className="w-4 h-4" />} rotulo="E-mail">
                  <a href={`mailto:${p.email}`} className="hover:underline">{p.email}</a>
                </Linha>
                <Linha icone={<Phone className="w-4 h-4" />} rotulo="WhatsApp">
                  {p.telefone ? (
                    <a href={`https://wa.me/55${p.telefone}`} target="_blank" rel="noreferrer" className="hover:underline">
                      {formatarTelefone(p.telefone)}
                    </a>
                  ) : (
                    "—"
                  )}
                </Linha>
                <Linha icone={<IdCard className="w-4 h-4" />} rotulo="CPF">{formatarCpf(p.cpf)}</Linha>
                <Linha icone={<ExternalLink className="w-4 h-4" />} rotulo="Página">
                  <a href={`https://${p.slug}.veloraui.com.br`} target="_blank" rel="noreferrer" className="hover:underline">
                    {p.slug}.veloraui.com.br
                  </a>
                </Linha>
              </ul>
            </section>

            <section className="vidro-marinho rounded-3xl p-5">
              <h3 className="font-semibold mb-3 flex items-center gap-2">
                <CalendarDays className="w-4 h-4 text-amarelo" /> Plano
              </h3>
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-white/60 text-xs">Fim do teste</dt>
                  <dd className="font-semibold text-lg">{dia(p.fim_do_teste)}</dd>
                </div>
                <div>
                  <dt className="text-white/60 text-xs">Próximo vencimento</dt>
                  <dd className="font-semibold text-lg">{dia(p.proximo_vencimento)}</dd>
                </div>
                <div>
                  <dt className="text-white/60 text-xs">Vence todo dia</dt>
                  <dd className="font-semibold">{p.dia_ancora}</dd>
                </div>
                <div>
                  <dt className="text-white/60 text-xs">Mensalidade</dt>
                  <dd className="font-semibold">R$ 69,90 via Pix</dd>
                </div>
              </dl>
            </section>
          </div>

          <section className="vidro rounded-3xl p-5">
            <h3 className="font-semibold mb-1 flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-dourado-escuro" /> Cobranças
            </h3>
            <p className="text-sm text-marinho/60">
              O histórico de cobranças Pix, a cobrança manual, a cortesia e o "marcar como pago" chegam com a Fase 3.
            </p>
          </section>

          <Anotacoes id={p.id} anotacoes={dados.anotacoes} aoSalvar={carregar} aoExpirar={aoExpirar} />
        </div>

        <section className="vidro rounded-3xl p-5 h-fit">
          <h3 className="font-semibold mb-4">Linha do tempo</h3>
          <ol className="relative border-l-2 border-dourado/30 ml-2 space-y-5">
            {dados.historico.map((h) => (
              <li key={h.id} className="pl-5 relative">
                <span className="absolute -left-[7px] top-1 w-3 h-3 rounded-full bg-dourado ring-4 ring-white/80" />
                <div className="flex flex-wrap items-center gap-1.5 text-sm">
                  {h.de && (
                    <>
                      <SeloStatus status={h.de} nome={NOMES_STATUS[h.de]} />
                      <span className="text-marinho/40">→</span>
                    </>
                  )}
                  <SeloStatus status={h.para} nome={NOMES_STATUS[h.para]} />
                </div>
                <p className="text-xs text-marinho/55 mt-1">
                  {dataRecife(h.quando).slice(0, 17)} · {ORIGENS[h.origem] ?? h.origem}
                </p>
                {h.motivo && <p className="text-sm mt-1">{h.motivo}</p>}
              </li>
            ))}
          </ol>
        </section>
      </div>

      {janela === "editar" && <JanelaEditar p={p} aoFechar={fechar} aoConcluir={concluir} aoExpirar={aoExpirar} />}
      {(janela === "suspender" || janela === "reativar") && (
        <JanelaMotivo acao={janela} p={p} aoFechar={fechar} aoConcluir={concluir} aoExpirar={aoExpirar} />
      )}
    </div>
  );
}

function Linha({ icone, rotulo, children }: { icone: ReactNode; rotulo: string; children: ReactNode }) {
  return (
    <li className="flex items-start gap-3 rounded-xl bg-white/60 px-3 py-2">
      <span className="text-dourado-escuro mt-0.5">{icone}</span>
      <span className="flex-1 min-w-0">
        <span className="block text-[11px] uppercase tracking-wide text-marinho/50">{rotulo}</span>
        <span className="block truncate">{children}</span>
      </span>
    </li>
  );
}

function Anotacoes({ id, anotacoes, aoSalvar, aoExpirar }: { id: string; anotacoes: Anotacao[]; aoSalvar: () => void; aoExpirar: () => void }) {
  const [texto, setTexto] = useState("");
  const [autor, setAutor] = useState(() => localStorage.getItem("autor-anotacao") ?? "");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setErro(null);
    try {
      await api(`/profissionais/${encodeURIComponent(id)}/anotacoes`, { corpo: { texto, autor } });
      localStorage.setItem("autor-anotacao", autor);
      setTexto("");
      aoSalvar();
    } catch (e) {
      if (e instanceof ErroApi && e.status === 401) return aoExpirar();
      setErro((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section className="vidro rounded-3xl p-5">
      <h3 className="font-semibold mb-3 flex items-center gap-2">
        <StickyNote className="w-4 h-4 text-dourado-escuro" /> Anotações internas
      </h3>
      <form onSubmit={salvar} className="mb-4">
        <Erro mensagem={erro} />
        <AreaTexto rotulo="Nova anotação" rows={3} required value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Só os sócios veem." />
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-48 [&>label]:mb-0">
            <Campo rotulo="Quem escreve (opcional)" value={autor} onChange={(e) => setAutor(e.target.value)} placeholder="Seu nome" />
          </div>
          <div className="w-40">
            <Botao disabled={enviando || !texto.trim()}>{enviando ? "Salvando…" : "Salvar"}</Botao>
          </div>
        </div>
      </form>
      <ul className="space-y-2">
        {anotacoes.map((a) => (
          <li key={a.id} className="rounded-xl bg-white/60 px-4 py-3">
            <p className="text-sm whitespace-pre-wrap">{a.texto}</p>
            <p className="text-xs text-marinho/50 mt-1">
              {dataRecife(a.quando).slice(0, 17)}
              {a.autor ? ` · ${a.autor}` : ""}
            </p>
          </li>
        ))}
        {anotacoes.length === 0 && <li className="text-sm text-marinho/50">Nenhuma anotação ainda.</li>}
      </ul>
    </section>
  );
}

function JanelaEditar({ p, aoFechar, aoConcluir, aoExpirar }: { p: Profissional; aoFechar: () => void; aoConcluir: () => void; aoExpirar: () => void }) {
  const [dados, setDados] = useState<Dados>({
    nome: p.nome,
    email: p.email,
    telefone: p.telefone ? formatarTelefone(p.telefone) : "",
    slug: p.slug,
  });
  const [slugManual, setSlugManual] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setErro(null);
    try {
      await api(`/profissionais/${encodeURIComponent(p.id)}/editar`, { corpo: dados });
      aoConcluir();
    } catch (e) {
      if (e instanceof ErroApi && e.status === 401) return aoExpirar();
      setErro((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Janela titulo="Editar dados" aoFechar={aoFechar}>
      <form onSubmit={salvar}>
        <Erro mensagem={erro} />
        <CamposDados dados={dados} mudar={setDados} slugManual={slugManual} setSlugManual={setSlugManual} ignorarId={p.id} />
        <p className="text-xs text-marinho/55 -mt-1 mb-4">O CPF não pode ser alterado, por causa da regra de um teste por CPF.</p>
        <div className="flex gap-3">
          <BotaoSecundario onClick={aoFechar} className="flex-1">
            Cancelar
          </BotaoSecundario>
          <div className="flex-1">
            <Botao disabled={enviando}>{enviando ? "Salvando…" : "Salvar"}</Botao>
          </div>
        </div>
      </form>
    </Janela>
  );
}

function JanelaMotivo({
  acao,
  p,
  aoFechar,
  aoConcluir,
  aoExpirar,
}: {
  acao: "suspender" | "reativar";
  p: Profissional;
  aoFechar: () => void;
  aoConcluir: () => void;
  aoExpirar: () => void;
}) {
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function confirmar(e: FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setErro(null);
    try {
      await api(`/profissionais/${encodeURIComponent(p.id)}/${acao}`, { corpo: { motivo } });
      aoConcluir();
    } catch (e) {
      if (e instanceof ErroApi && e.status === 401) return aoExpirar();
      setErro((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Janela titulo={acao === "suspender" ? "Suspender conta" : "Reativar conta"} aoFechar={aoFechar}>
      <p className="text-sm text-marinho/75 mb-4">
        {acao === "suspender"
          ? `${p.nome} perde o acesso ao app e a página de agendamento sai do ar até a conta ser reativada.`
          : `${p.nome} volta ao status de antes da suspensão.`}{" "}
        O motivo fica na linha do tempo e na auditoria.
      </p>
      <form onSubmit={confirmar}>
        <Erro mensagem={erro} />
        <AreaTexto
          rotulo="Motivo"
          rows={3}
          required
          autoFocus
          minLength={3}
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          placeholder={acao === "suspender" ? "Ex.: pedido da profissional (Ana)" : "Ex.: pagou por fora, conferido por Ana"}
        />
        <div className="flex gap-3">
          <BotaoSecundario onClick={aoFechar} className="flex-1">
            Cancelar
          </BotaoSecundario>
          <div className="flex-1">
            <Botao disabled={enviando || motivo.trim().length < 3}>{enviando ? "Salvando…" : acao === "suspender" ? "Suspender" : "Reativar"}</Botao>
          </div>
        </div>
      </form>
    </Janela>
  );
}
