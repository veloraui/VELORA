import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  CalendarCheck,
  CalendarDays,
  Check,
  AtSign,
  Clock,
  LogOut,
  MapPin,
  MessageCircle,
  X,
} from "lucide-react";
import {
  api,
  diaCurto,
  diaLongo,
  duracao,
  formatarTelefone,
  linkWhatsapp,
  mascararTelefone,
  paraHora,
  primeiroNome,
  reais,
} from "../api";
import { AreaTexto, Aviso, Caixa, Campo, Erro, Janela } from "../ui";
import { Estrelas, notaEmTexto } from "./Avaliacoes";
import { Privacidade, Termos } from "./Legal";

// Fase C: a página pública da profissional. A cliente escolhe serviço, dia e horário,
// entra com o Google (WhatsApp obrigatório) e confirma. Também vê e cancela os horários dela.

type ServicoPublico = {
  id: string;
  nome: string;
  duracao_min: number;
  preco_centavos: number;
};
type Meu = {
  id: string;
  data: string;
  inicio_min: number;
  fim_min: number;
  servico_nome: string;
  preco_centavos: number;
  podeCancelar: boolean;
};
type Dados = {
  slug: string;
  nome: string;
  apresentacao: string | null;
  endereco: string | null;
  instagram: string | null;
  cor: string;
  foto: string | null;
  telefone: string | null;
  disponivel: boolean;
  motivo: "conta" | "pausada" | "configurando" | null;
  servicos: ServicoPublico[];
  antecedenciaHoras: number;
  cancelarAteHoras: number;
  google: "google" | "simulado" | "desligado";
  conta: { nome: string; email: string; telefone: string | null } | null;
  meus: Meu[];
  avaliacoes: {
    total: number;
    media: number | null;
    destaques: {
      nota: number;
      comentario: string;
      nome: string;
      quando: string;
    }[];
  };
};
type Dia = { data: string; horarios: string[] };
type Escolha = { servicoId: string; data: string | null; hora: string | null };
type Marcado = {
  data: string;
  hora: string;
  servico: string;
  precoCentavos: number;
  duracaoMin: number;
};

const chaveEscolha = (slug: string) => `velora_escolha_${slug}`;
const periodo = (h: string) =>
  h < "12:00" ? "Manhã" : h < "18:00" ? "Tarde" : "Noite";

export function PaginaPublica({
  slug,
  base,
  sub,
}: {
  slug: string;
  base: string;
  sub: string[];
}) {
  const [d, setD] = useState<Dados | null>(null);
  const [falha, setFalha] = useState<string | null>(null);
  const [escolha, setEscolha] = useState<Escolha | null>(null);
  const [marcado, setMarcado] = useState<Marcado | null>(null);

  const carregar = useCallback(
    () =>
      api<Dados>(`/p/${slug}`)
        .then((x) => {
          setD(x);
          document.title = `${x.nome} · Agendamento online`;
        })
        .catch((e) => setFalha((e as Error).message)),
    [slug],
  );
  useEffect(() => {
    carregar();
    // Volta do login do Google: retoma o serviço, dia e horário que ela tinha escolhido.
    const guardada = sessionStorage.getItem(chaveEscolha(slug));
    if (guardada) {
      try {
        setEscolha(JSON.parse(guardada) as Escolha);
      } catch {
        /* ignora */
      }
    }
  }, [carregar, slug]);
  useEffect(() => {
    if (escolha)
      sessionStorage.setItem(chaveEscolha(slug), JSON.stringify(escolha));
    else sessionStorage.removeItem(chaveEscolha(slug));
  }, [escolha, slug]);

  if (falha)
    return (
      <Simples titulo="Página não encontrada">
        Confira o endereço que você recebeu.
      </Simples>
    );
  if (!d) return <p className="p-8 text-center text-marinho/60">Carregando…</p>;

  if (sub[0] === "termos") return <Termos voltar={base} />;
  if (sub[0] === "privacidade") return <Privacidade voltar={base} />;
  if (sub[0] === "pesquisa" && sub[1])
    return <PesquisaCliente d={d} token={sub[1]} base={base} />;
  if (sub[0] === "google-simulado")
    return (
      <GoogleSimuladoCliente
        cor={d.cor}
        aoEntrar={() => {
          window.location.hash = base;
          carregar();
        }}
        base={base}
      />
    );

  const servico = d.servicos.find((s) => s.id === escolha?.servicoId) ?? null;
  const sair = async () => {
    await api("/cliente/sair", { corpo: {} }).catch(() => {});
    carregar();
  };

  return (
    <div className="min-h-screen pb-16">
      <div
        className="h-40 sm:h-48"
        style={{ background: `linear-gradient(135deg, ${d.cor}, ${d.cor}cc)` }}
      />
      <main className="mx-auto max-w-xl px-4 -mt-24 space-y-5">
        <Cabecalho d={d} />

        {(sub[0] === "erro-google" || sub[0] === "google-desligado") && (
          <Aviso tom="vermelho">
            {sub[0] === "erro-google"
              ? "Não deu para entrar com o Google. Tente de novo."
              : "O login com Google ainda não está disponível."}
          </Aviso>
        )}

        {d.conta && d.meus.length > 0 && !marcado && (
          <MeusHorarios d={d} aoMudar={carregar} />
        )}

        {marcado ? (
          <Sucesso d={d} m={marcado} aoNovo={() => setMarcado(null)} />
        ) : !d.disponivel ? (
          <Indisponivel d={d} />
        ) : (
          <>
            <Passo numero={1} titulo="Escolha o serviço" cor={d.cor}>
              <ul className="space-y-2">
                {d.servicos.map((s) => {
                  const ativo = s.id === escolha?.servicoId;
                  return (
                    <li key={s.id}>
                      <button
                        type="button"
                        onClick={() =>
                          setEscolha({
                            servicoId: s.id,
                            data: null,
                            hora: null,
                          })
                        }
                        className={`w-full text-left rounded-2xl px-4 py-3 flex items-center gap-3 transition border ${ativo ? "bg-white shadow-md" : "bg-white/60 border-white/80 hover:bg-white"}`}
                        style={ativo ? { borderColor: d.cor } : undefined}
                      >
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold">{s.nome}</p>
                          <p className="text-sm text-marinho/60">
                            {duracao(s.duracao_min)}
                          </p>
                        </div>
                        <span className="font-semibold">
                          {s.preco_centavos ? reais(s.preco_centavos) : ""}
                        </span>
                        <span
                          className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 ${ativo ? "text-white" : "border-marinho/20"}`}
                          style={
                            ativo
                              ? { background: d.cor, borderColor: d.cor }
                              : undefined
                          }
                        >
                          {ativo && <Check className="w-3.5 h-3.5" />}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </Passo>

            {servico && escolha && (
              <EscolherHorario
                d={d}
                servico={servico}
                escolha={escolha}
                aoMudar={setEscolha}
              />
            )}

            {servico && escolha?.data && escolha.hora && (
              <Confirmar
                d={d}
                servico={servico}
                data={escolha.data}
                hora={escolha.hora}
                aoRecarregar={carregar}
                aoOcupado={() => setEscolha({ ...escolha, hora: null })}
                aoMarcar={(m) => {
                  setMarcado(m);
                  setEscolha(null);
                  carregar();
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              />
            )}
          </>
        )}

        {!marcado && d.avaliacoes.destaques.length > 0 && (
          <section className="vidro rounded-3xl p-5">
            <h2 className="font-titulo text-2xl font-semibold mb-3">
              O que as clientes dizem
            </h2>
            <ul className="space-y-3">
              {d.avaliacoes.destaques.map((x, i) => (
                <li key={i} className="rounded-2xl bg-white/75 px-4 py-3">
                  <Estrelas nota={x.nota} />
                  <p className="text-sm mt-1.5">“{x.comentario}”</p>
                  <p className="text-xs text-marinho/50 mt-1">{x.nome}</p>
                </li>
              ))}
            </ul>
          </section>
        )}

        <footer className="text-center text-xs text-marinho/45 pt-4 space-y-2">
          {d.conta && (
            <p>
              Você entrou como {d.conta.email}.{" "}
              <button
                onClick={sair}
                className="inline-flex items-center gap-1 underline"
              >
                <LogOut className="w-3 h-3" /> Sair
              </button>
            </p>
          )}
          <p>
            Agenda online por{" "}
            <strong className="font-titulo text-sm">Vélora</strong>
          </p>
          <p>
            <a href={`${base.replace(/\/$/, "")}/termos`} className="underline">
              Termos de Uso
            </a>{" "}
            ·{" "}
            <a href={`${base.replace(/\/$/, "")}/privacidade`} className="underline">
              Privacidade
            </a>
          </p>
          {d.google === "simulado" && (
            <p className="inline-block rounded-full bg-amarelo/90 text-marinho px-3 py-1 font-semibold">
              Teste local · Google de mentira
            </p>
          )}
        </footer>
      </main>
    </div>
  );
}

function Cabecalho({ d }: { d: Dados }) {
  return (
    <section className="vidro !bg-white/85 rounded-3xl p-6 text-center entrar-suave">
      {d.foto ? (
        <img
          src={d.foto}
          alt=""
          className="w-24 h-24 rounded-3xl object-cover mx-auto -mt-16 shadow-xl ring-4 ring-white"
        />
      ) : (
        <div
          className="w-24 h-24 rounded-3xl mx-auto -mt-16 shadow-xl ring-4 ring-white flex items-center justify-center text-white text-5xl font-titulo font-semibold"
          style={{ background: d.cor }}
        >
          {d.nome.trim()[0]?.toUpperCase()}
        </div>
      )}
      <h1 className="font-titulo text-4xl font-semibold mt-3 leading-tight">
        {d.nome}
      </h1>
      {d.apresentacao && (
        <p className="text-marinho/70 mt-2 whitespace-pre-line">
          {d.apresentacao}
        </p>
      )}
      <div className="flex flex-wrap justify-center gap-x-4 gap-y-2 mt-4 text-sm">
        {d.endereco && (
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(d.endereco)}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-marinho/70 hover:text-marinho"
          >
            <MapPin className="w-4 h-4" /> {d.endereco}
          </a>
        )}
        {d.instagram && (
          <a
            href={`https://instagram.com/${d.instagram}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-marinho/70 hover:text-marinho"
          >
            <AtSign className="w-4 h-4" /> {d.instagram}
          </a>
        )}
        {d.telefone && (
          <a
            href={linkWhatsapp(d.telefone)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-emerald-700 hover:underline"
          >
            <MessageCircle className="w-4 h-4" /> WhatsApp
          </a>
        )}
      </div>
    </section>
  );
}

function Passo({
  numero,
  titulo,
  cor,
  children,
}: {
  numero: number;
  titulo: string;
  cor: string;
  children: ReactNode;
}) {
  return (
    <section className="vidro rounded-3xl p-5 entrar-suave">
      <h2 className="flex items-center gap-3 font-titulo text-2xl font-semibold mb-4">
        <span
          className="w-8 h-8 rounded-full text-white text-base font-sans flex items-center justify-center"
          style={{ background: cor }}
        >
          {numero}
        </span>
        {titulo}
      </h2>
      {children}
    </section>
  );
}

function EscolherHorario({
  d,
  servico,
  escolha,
  aoMudar,
}: {
  d: Dados;
  servico: ServicoPublico;
  escolha: Escolha;
  aoMudar: (e: Escolha) => void;
}) {
  const [dias, setDias] = useState<Dia[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    setDias(null);
    api<{ dias: Dia[] }>(`/p/${d.slug}/horarios?servico=${servico.id}`)
      .then((r) => {
        setDias(r.dias);
        // Primeiro dia com horário livre, se ela ainda não escolheu (ou se o escolhido lotou).
        const atual = r.dias.find((x) => x.data === escolha.data);
        if (!atual || atual.horarios.length === 0) {
          const primeiro = r.dias.find((x) => x.horarios.length > 0);
          aoMudar({ ...escolha, data: primeiro?.data ?? null, hora: null });
        } else if (escolha.hora && !atual.horarios.includes(escolha.hora))
          aoMudar({ ...escolha, hora: null });
      })
      .catch((e) => setErro((e as Error).message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d.slug, servico.id]);

  const dia = dias?.find((x) => x.data === escolha.data);
  const grupos = useMemo(() => {
    const g: Record<string, string[]> = {};
    for (const h of dia?.horarios ?? []) (g[periodo(h)] ??= []).push(h);
    return Object.entries(g);
  }, [dia]);

  return (
    <Passo numero={2} titulo="Escolha o dia e o horário" cor={d.cor}>
      <Erro mensagem={erro} />
      {!dias ? (
        <p className="text-sm text-marinho/60">Procurando horários livres…</p>
      ) : !dias.some((x) => x.horarios.length) ? (
        <p className="text-sm text-marinho/70">
          Não há horários livres para {servico.nome} nos próximos dias.
          {d.telefone && " Fale com ela pelo WhatsApp para ver um encaixe."}
        </p>
      ) : (
        <>
          <div className="flex gap-2 overflow-x-auto pb-2 -mx-1 px-1 snap-x">
            {dias.map((x) => {
              const ativo = x.data === escolha.data;
              const vazio = x.horarios.length === 0;
              const [sem, dm] = diaCurto(x.data).split(", ");
              return (
                <button
                  key={x.data}
                  type="button"
                  disabled={vazio}
                  onClick={() =>
                    aoMudar({ ...escolha, data: x.data, hora: null })
                  }
                  className={`snap-start shrink-0 w-16 rounded-2xl py-2.5 text-center transition border ${ativo ? "text-white shadow-md" : vazio ? "opacity-35 border-transparent" : "bg-white/70 border-white/80 hover:bg-white"}`}
                  style={
                    ativo
                      ? { background: d.cor, borderColor: d.cor }
                      : undefined
                  }
                >
                  <span className="block text-[11px] uppercase tracking-wide opacity-80">
                    {sem}
                  </span>
                  <span className="block font-semibold">{dm.slice(0, 2)}</span>
                  <span className="block text-[11px] opacity-70">
                    {dm.slice(3)}
                  </span>
                </button>
              );
            })}
          </div>
          {dia && (
            <div className="mt-4 space-y-3">
              <p className="text-sm font-medium">
                {diaLongoComSemana(dia.data)}
              </p>
              {grupos.map(([nome, hs]) => (
                <div key={nome}>
                  <p className="text-xs font-semibold uppercase tracking-wide text-marinho/50 mb-1.5">
                    {nome}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {hs.map((h) => {
                      const ativo = h === escolha.hora;
                      return (
                        <button
                          key={h}
                          type="button"
                          onClick={() => aoMudar({ ...escolha, hora: h })}
                          className={`rounded-xl px-3.5 py-2 text-sm font-semibold transition border ${ativo ? "text-white shadow" : "bg-white/70 border-white/80 hover:bg-white"}`}
                          style={
                            ativo
                              ? { background: d.cor, borderColor: d.cor }
                              : undefined
                          }
                        >
                          {h}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </Passo>
  );
}

const DIAS_LONGOS = [
  "Domingo",
  "Segunda-feira",
  "Terça-feira",
  "Quarta-feira",
  "Quinta-feira",
  "Sexta-feira",
  "Sábado",
];
const diaLongoComSemana = (iso: string) =>
  `${DIAS_LONGOS[new Date(`${iso}T12:00:00Z`).getUTCDay()]}, ${diaLongo(iso)}`;

function Confirmar({
  d,
  servico,
  data,
  hora,
  aoRecarregar,
  aoOcupado,
  aoMarcar,
}: {
  d: Dados;
  servico: ServicoPublico;
  data: string;
  hora: string;
  aoRecarregar: () => void;
  aoOcupado: () => void;
  aoMarcar: (m: Marcado) => void;
}) {
  const [obs, setObs] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function confirmar() {
    setEnviando(true);
    setErro(null);
    try {
      aoMarcar(
        await api<Marcado>(`/p/${d.slug}/agendar`, {
          corpo: { servicoId: servico.id, data, hora, observacoes: obs },
        }),
      );
    } catch (e) {
      const err = e as Error & { codigo?: string };
      setErro(err.message);
      if (err.codigo === "ocupado") aoOcupado();
      if (err.codigo === "entrar" || err.codigo === "whatsapp") aoRecarregar();
    } finally {
      setEnviando(false);
    }
  }

  const fimMin =
    Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3)) + servico.duracao_min;
  const resumo = (
    <div className="rounded-2xl bg-white/80 px-4 py-3 mb-4 text-sm space-y-1">
      <p className="font-semibold text-base">{servico.nome}</p>
      <p className="flex items-center gap-1.5 text-marinho/70">
        <CalendarDays className="w-4 h-4" /> {diaLongoComSemana(data)}
      </p>
      <p className="flex items-center gap-1.5 text-marinho/70">
        <Clock className="w-4 h-4" /> {hora} às {paraHora(fimMin)}
        {servico.preco_centavos ? ` · ${reais(servico.preco_centavos)}` : ""}
      </p>
    </div>
  );

  return (
    <Passo numero={3} titulo="Confirme" cor={d.cor}>
      {resumo}
      <Erro mensagem={erro} />
      {!d.conta ? (
        <div className="space-y-3">
          <p className="text-sm text-marinho/70">
            Para confirmar, entre com a sua conta Google. É rápido e você não
            precisa criar senha.
          </p>
          <BotaoGoogleCliente slug={d.slug} />
          <p className="text-xs text-marinho/50 text-center">
            Ao entrar, você aceita os{" "}
            <a href="/#/termos" target="_blank" rel="noreferrer" className="underline">
              Termos de Uso
            </a>{" "}
            e a{" "}
            <a href="/#/privacidade" target="_blank" rel="noreferrer" className="underline">
              Política de Privacidade
            </a>
            .
          </p>
        </div>
      ) : !d.conta.telefone ? (
        <InformarWhatsappCliente d={d} aoSalvar={aoRecarregar} />
      ) : (
        <>
          <AreaTexto
            rotulo="Quer avisar algo? (opcional)"
            rows={2}
            maxLength={300}
            value={obs}
            onChange={(e) => setObs(e.target.value)}
            placeholder="Ex.: é a primeira vez, tenho alergia a…"
          />
          <button
            type="button"
            disabled={enviando}
            onClick={confirmar}
            className="w-full rounded-xl text-white font-semibold py-3.5 shadow-lg transition hover:-translate-y-px disabled:opacity-50"
            style={{ background: d.cor }}
          >
            {enviando
              ? "Confirmando…"
              : `Confirmar horário, ${primeiroNome(d.conta.nome)}`}
          </button>
          <p className="text-xs text-marinho/55 mt-3 text-center">
            Confirmação pelo WhatsApp {formatarTelefone(d.conta.telefone)}.
            {d.cancelarAteHoras > 0
              ? ` Dá para cancelar aqui até ${d.cancelarAteHoras}h antes.`
              : ""}
          </p>
        </>
      )}
    </Passo>
  );
}

function BotaoGoogleCliente({ slug }: { slug: string }) {
  return (
    <a
      href={`/api/cliente/google/entrar?volta=${slug}`}
      className="w-full flex items-center justify-center gap-3 rounded-xl border border-marinho/15 bg-white py-3 font-semibold shadow-sm transition hover:shadow-md hover:-translate-y-px"
    >
      <svg viewBox="0 0 48 48" className="w-5 h-5" aria-hidden="true">
        <path
          fill="#FFC107"
          d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
        />
        <path
          fill="#FF3D00"
          d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
        />
        <path
          fill="#4CAF50"
          d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"
        />
        <path
          fill="#1976D2"
          d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
        />
      </svg>
      Entrar com Google
    </a>
  );
}

function InformarWhatsappCliente({
  d,
  aoSalvar,
}: {
  d: Dados;
  aoSalvar: () => void;
}) {
  const [nome, setNome] = useState(d.conta?.nome ?? "");
  const [tel, setTel] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  async function enviar(e: FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setErro(null);
    try {
      await api("/cliente/dados", { corpo: { nome, telefone: tel } });
      aoSalvar();
    } catch (err) {
      setErro((err as Error).message);
      setEnviando(false);
    }
  }
  return (
    <form onSubmit={enviar}>
      <p className="text-sm text-marinho/70 mb-4">
        Falta só o seu WhatsApp, para {primeiroNome(d.nome)} confirmar e lembrar
        você do horário.
      </p>
      <Erro mensagem={erro} />
      <Campo
        rotulo="Seu nome"
        value={nome}
        onChange={(e) => setNome(e.target.value)}
        required
        maxLength={120}
      />
      <Campo
        rotulo="Seu WhatsApp"
        inputMode="tel"
        placeholder="(81) 99999-9999"
        value={tel}
        onChange={(e) => setTel(mascararTelefone(e.target.value))}
        required
      />
      <button
        type="submit"
        disabled={enviando}
        className="w-full rounded-xl text-white font-semibold py-3 shadow-lg disabled:opacity-50"
        style={{ background: d.cor }}
      >
        {enviando ? "Salvando…" : "Continuar"}
      </button>
    </form>
  );
}

function Sucesso({
  d,
  m,
  aoNovo,
}: {
  d: Dados;
  m: Marcado;
  aoNovo: () => void;
}) {
  const fim =
    Number(m.hora.slice(0, 2)) * 60 + Number(m.hora.slice(3)) + m.duracaoMin;
  const mensagem = `Oi! Acabei de marcar ${m.servico} pela sua página, ${diaLongoComSemana(m.data).toLowerCase()} às ${m.hora}.`;
  return (
    <section className="vidro rounded-3xl p-6 text-center entrar-suave">
      <div
        className="w-16 h-16 rounded-full mx-auto flex items-center justify-center text-white shadow-lg"
        style={{ background: d.cor }}
      >
        <CalendarCheck className="w-8 h-8" />
      </div>
      <h2 className="font-titulo text-3xl font-semibold mt-4">
        Horário marcado!
      </h2>
      <p className="mt-2 text-marinho/75">
        <strong>{m.servico}</strong>
        <br />
        {diaLongoComSemana(m.data)}, {m.hora} às {paraHora(fim)}
        {m.precoCentavos ? ` · ${reais(m.precoCentavos)}` : ""}
      </p>
      {d.endereco && (
        <p className="text-sm text-marinho/60 mt-2">{d.endereco}</p>
      )}
      <div className="space-y-2 mt-5">
        {d.telefone && (
          <a
            href={linkWhatsapp(d.telefone, mensagem)}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-center gap-2 rounded-xl bg-emerald-600 text-white font-semibold py-3 hover:bg-emerald-700"
          >
            <MessageCircle className="w-5 h-5" /> Avisar {primeiroNome(d.nome)}{" "}
            no WhatsApp
          </a>
        )}
        <button
          type="button"
          onClick={aoNovo}
          className="w-full rounded-xl border border-marinho/15 bg-white/70 py-3 font-medium hover:bg-white"
        >
          Marcar outro horário
        </button>
      </div>
    </section>
  );
}

function MeusHorarios({ d, aoMudar }: { d: Dados; aoMudar: () => void }) {
  const [cancelar, setCancelar] = useState<Meu | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  async function confirmarCancelamento() {
    if (!cancelar) return;
    setEnviando(true);
    setErro(null);
    try {
      await api(`/p/${d.slug}/cancelar/${cancelar.id}`, { corpo: {} });
      setCancelar(null);
      aoMudar();
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }
  return (
    <section className="vidro rounded-3xl p-5 entrar-suave">
      <h2 className="font-titulo text-2xl font-semibold mb-3">Seus horários</h2>
      <ul className="space-y-2">
        {d.meus.map((a) => (
          <li
            key={a.id}
            className="rounded-2xl bg-white/75 px-4 py-3 flex items-center gap-3"
          >
            <span
              className="w-1.5 self-stretch rounded-full"
              style={{ background: d.cor }}
            />
            <div className="flex-1 min-w-0">
              <p className="font-semibold">{a.servico_nome}</p>
              <p className="text-sm text-marinho/65">
                {diaCurto(a.data)} · {paraHora(a.inicio_min)} às{" "}
                {paraHora(a.fim_min)}
              </p>
            </div>
            {a.podeCancelar ? (
              <button
                type="button"
                onClick={() => setCancelar(a)}
                className="text-sm font-medium text-red-700 hover:underline"
              >
                Cancelar
              </button>
            ) : (
              d.telefone && (
                <a
                  href={linkWhatsapp(d.telefone)}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs text-emerald-700 hover:underline text-right"
                >
                  Para mudar,
                  <br />
                  chame no WhatsApp
                </a>
              )
            )}
          </li>
        ))}
      </ul>
      {cancelar && (
        <Janela titulo="Cancelar horário?" aoFechar={() => setCancelar(null)}>
          <p className="text-sm mb-4">
            {cancelar.servico_nome}, {diaCurto(cancelar.data)} às{" "}
            {paraHora(cancelar.inicio_min)}. O horário fica livre para outra
            cliente.
          </p>
          <Erro mensagem={erro} />
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setCancelar(null)}
              className="rounded-xl border border-marinho/15 bg-white/70 py-2.5 font-medium"
            >
              Manter
            </button>
            <button
              type="button"
              disabled={enviando}
              onClick={confirmarCancelamento}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-red-600 text-white py-2.5 font-semibold disabled:opacity-50"
            >
              <X className="w-4 h-4" /> Cancelar
            </button>
          </div>
        </Janela>
      )}
    </section>
  );
}

function Indisponivel({ d }: { d: Dados }) {
  const texto =
    d.motivo === "pausada"
      ? "O agendamento online está pausado no momento."
      : d.motivo === "configurando"
        ? "A agenda online está sendo preparada."
        : "O agendamento online não está disponível no momento.";
  return (
    <section className="vidro rounded-3xl p-6 text-center">
      <p className="font-semibold">{texto}</p>
      {d.telefone ? (
        <a
          href={linkWhatsapp(d.telefone)}
          target="_blank"
          rel="noreferrer"
          className="mt-4 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 text-white font-semibold px-5 py-3 hover:bg-emerald-700"
        >
          <MessageCircle className="w-5 h-5" /> Marcar pelo WhatsApp
        </a>
      ) : null}
    </section>
  );
}

function Simples({
  titulo,
  children,
}: {
  titulo: string;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="vidro rounded-3xl p-8 max-w-md text-center">
        <h1 className="font-titulo text-3xl font-semibold mb-2">{titulo}</h1>
        <p className="text-marinho/70">{children}</p>
      </div>
    </div>
  );
}

/** Pesquisa de satisfação: a cliente chega pelo link do WhatsApp, sem precisar entrar. */
function PesquisaCliente({
  d,
  token,
  base,
}: {
  d: Dados;
  token: string;
  base: string;
}) {
  type Info = {
    servico: string;
    data: string;
    cliente: string;
    respondida: boolean;
    expirada: boolean;
  };
  const [info, setInfo] = useState<Info | null>(null);
  const [falha, setFalha] = useState<string | null>(null);
  const [nota, setNota] = useState(0);
  const [comentario, setComentario] = useState("");
  const [publicar, setPublicar] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [feito, setFeito] = useState(false);

  useEffect(() => {
    api<Info>(`/p/${d.slug}/pesquisa/${token}`)
      .then(setInfo)
      .catch((e) => setFalha((e as Error).message));
  }, [d.slug, token]);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setErro(null);
    try {
      await api(`/p/${d.slug}/pesquisa/${token}`, {
        corpo: { nota, comentario, publicar },
      });
      setFeito(true);
    } catch (err) {
      setErro((err as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  const NOMES = [
    "",
    "Ruim",
    "Poderia ser melhor",
    "Bom",
    "Muito bom",
    "Perfeito!",
  ];
  let corpoPesquisa: ReactNode;
  if (falha) corpoPesquisa = <p className="text-marinho/70">{falha}</p>;
  else if (!info)
    corpoPesquisa = <p className="text-marinho/60">Carregando…</p>;
  else if (feito || info.respondida)
    corpoPesquisa = (
      <>
        <h2 className="font-titulo text-3xl font-semibold">
          Obrigada, {info.cliente}!
        </h2>
        <p className="text-marinho/70 mt-2">Sua opinião ajuda muito.</p>
        <a
          href={base}
          className="mt-5 inline-block rounded-xl text-white font-semibold px-6 py-3"
          style={{ background: d.cor }}
        >
          Marcar o próximo horário
        </a>
      </>
    );
  else if (info.expirada)
    corpoPesquisa = (
      <p className="text-marinho/70">
        O prazo para responder esta pesquisa acabou.
      </p>
    );
  else
    corpoPesquisa = (
      <form onSubmit={enviar} className="text-left">
        <h2 className="font-titulo text-3xl font-semibold text-center">
          Como foi, {info.cliente}?
        </h2>
        <p className="text-sm text-marinho/60 text-center mt-1">
          {info.servico} · {diaLongoComSemana(info.data)}
        </p>
        <div
          className="flex justify-center gap-2 my-5"
          role="radiogroup"
          aria-label="Nota"
        >
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={nota === n}
              aria-label={`${n} estrelas`}
              onClick={() => setNota(n)}
              className="p-1 transition hover:scale-110"
            >
              <svg
                viewBox="0 0 24 24"
                className={`w-11 h-11 ${n <= nota ? "fill-amarelo stroke-dourado" : "fill-none stroke-marinho/25"}`}
                strokeWidth="1.5"
              >
                <path
                  d="M12 2.5l2.9 6 6.6.8-4.9 4.5 1.3 6.5L12 17l-5.9 3.3 1.3-6.5L2.5 9.3l6.6-.8z"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          ))}
        </div>
        <p className="text-center text-sm font-medium h-5 mb-3">
          {NOMES[nota]}
        </p>
        <Erro mensagem={erro} />
        <AreaTexto
          rotulo="Quer deixar um comentário? (opcional)"
          rows={3}
          maxLength={600}
          value={comentario}
          onChange={(e) => setComentario(e.target.value)}
        />
        {comentario.trim() && (
          <Caixa marcado={publicar} aoMudar={setPublicar}>
            Pode mostrar meu comentário na página de {d.nome} (só com meu
            primeiro nome).
          </Caixa>
        )}
        <button
          type="submit"
          disabled={!nota || enviando}
          className="w-full rounded-xl text-white font-semibold py-3 shadow-lg disabled:opacity-40"
          style={{ background: d.cor }}
        >
          {enviando ? "Enviando…" : "Enviar"}
        </button>
      </form>
    );

  return (
    <div className="min-h-screen pb-16">
      <div
        className="h-40 sm:h-48"
        style={{ background: `linear-gradient(135deg, ${d.cor}, ${d.cor}cc)` }}
      />
      <main className="mx-auto max-w-xl px-4 -mt-24 space-y-5">
        <Cabecalho d={d} />
        <section className="vidro rounded-3xl p-6 text-center entrar-suave">
          {corpoPesquisa}
        </section>
      </main>
    </div>
  );
}

/** Só no computador: o "Google de mentira" da cliente. */
function GoogleSimuladoCliente({
  cor,
  aoEntrar,
  base,
}: {
  cor: string;
  aoEntrar: () => void;
  base: string;
}) {
  const [email, setEmail] = useState("cliente@exemplo.com");
  const [nome, setNome] = useState("Maria Cliente");
  const [erro, setErro] = useState<string | null>(null);
  async function enviar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    try {
      await api("/cliente/google/simulado", { corpo: { email, nome } });
      aoEntrar();
    } catch (err) {
      setErro((err as Error).message);
    }
  }
  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <form onSubmit={enviar} className="vidro rounded-3xl p-8 w-full max-w-md">
        <h1 className="font-titulo text-3xl font-semibold mb-1">
          Google de mentira
        </h1>
        <p className="text-sm text-marinho/60 mb-5">
          Só no teste local. Em produção aqui abre a tela de verdade do Google.
        </p>
        <Erro mensagem={erro} />
        <Campo
          rotulo="E-mail da conta Google"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <Campo
          rotulo="Nome"
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          required
        />
        <button
          type="submit"
          className="w-full rounded-xl text-white font-semibold py-3"
          style={{ background: cor }}
        >
          Entrar como cliente
        </button>
        <a
          href={base}
          className="block text-center text-sm mt-4 text-marinho/60 hover:underline"
        >
          Voltar
        </a>
      </form>
    </div>
  );
}
