import { useEffect, useState, type ComponentType } from "react";
import {
  Activity,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogIn,
  LogOut,
  Mail,
  Menu,
  ScrollText,
  Settings,
  ShieldCheck,
  Users,
  Wallet,
} from "lucide-react";
import { api, dataRecife, ErroApi } from "../api";
import { Anel } from "../ui";
import { Auditoria, corAcao, NOMES_ACOES } from "./Auditoria";
import { ListaProfissionais } from "./Profissionais";
import { NovaProfissional } from "./NovaProfissional";
import { Ficha } from "./Ficha";
import { ir, useRota } from "../rota";
import { Emails } from "./Emails";
import { CartaoSimulador, type Config } from "../simulador";

type Aba = "inicio" | "profissionais" | "emails" | "auditoria";
type Eu = { email: string; emailAccess: string | null; codigosRecuperacaoRestantes: number };
type Resumo = {
  entradas: number;
  erros: number;
  bloqueios: number;
  sessoes: number;
  recentes: { id: number; quando: string; acao: string; ip: string | null }[];
};
type Icone = ComponentType<{ className?: string; strokeWidth?: number }>;

const MENU: { id: Aba | null; rotulo: string; icone: Icone }[] = [
  { id: "inicio", rotulo: "Início", icone: LayoutDashboard },
  { id: "profissionais", rotulo: "Profissionais", icone: Users },
  { id: null, rotulo: "Financeiro", icone: Wallet },
  { id: "emails", rotulo: "E-mails", icone: Mail },
  { id: "auditoria", rotulo: "Auditoria", icone: ScrollText },
  { id: null, rotulo: "Configurações", icone: Settings },
];

export function Painel({ aoSair }: { aoSair: () => void }) {
  const rota = useRota();
  const aba = (["inicio", "profissionais", "emails", "auditoria"].includes(rota[0]) ? rota[0] : "inicio") as Aba;
  const [menuAberto, setMenuAberto] = useState(false);
  const [eu, setEu] = useState<Eu | null>(null);
  const [config, setConfig] = useState<Config | null>(null);
  useEffect(() => {
    api<Config>("/config").then(setConfig).catch(() => {});
  }, []);
  const [aviso] = useState(() => sessionStorage.getItem("aviso"));
  useEffect(() => sessionStorage.removeItem("aviso"), []);

  useEffect(() => {
    api<Eu>("/eu")
      .then(setEu)
      .catch((e) => e instanceof ErroApi && e.status === 401 && aoSair());
  }, [aoSair]);

  async function sair() {
    await api("/sair", { metodo: "POST", corpo: {} }).catch(() => {});
    aoSair();
  }

  const email = eu?.emailAccess ?? eu?.email ?? "";

  return (
    <div className="min-h-screen lg:flex lg:gap-6 lg:p-6">
      {/* Barra do celular */}
      <header className="lg:hidden vidro sticky top-0 z-30 flex items-center gap-3 px-4 h-14">
        <button aria-label="Abrir menu" onClick={() => setMenuAberto(!menuAberto)} className="p-1.5 -ml-1.5 rounded-lg">
          <Menu className="w-5 h-5" />
        </button>
        <img src="/icone.png" alt="" className="w-8 h-8 rounded-lg" />
        <span className="font-titulo text-xl font-semibold">Vélora Admin</span>
      </header>

      {/* Menu lateral de vidro */}
      <aside
        className={`${menuAberto ? "flex" : "hidden"} lg:flex vidro fixed lg:sticky z-20 top-14 lg:top-6 left-0 right-0 lg:w-64 lg:shrink-0 lg:h-[calc(100vh-3rem)] flex-col rounded-b-3xl lg:rounded-3xl p-4 lg:p-5`}
      >
        <div className="hidden lg:flex items-center gap-3 px-2 mb-8">
          <img src="/icone.png" alt="" className="w-10 h-10 rounded-xl shadow-md shadow-marinho/30" />
          <div>
            <p className="font-titulo text-2xl font-semibold leading-none">Vélora</p>
            <p className="text-[11px] uppercase tracking-[0.2em] text-dourado-escuro">Admin</p>
          </div>
        </div>
        <nav className="flex flex-col gap-1">
          {MENU.map(({ id, rotulo, icone: I }) => {
            const ativo = id === aba;
            return (
              <button
                key={rotulo}
                disabled={!id}
                onClick={() => {
                  if (id) ir(id);
                  setMenuAberto(false);
                }}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  ativo
                    ? "bg-marinho text-white shadow-lg shadow-marinho/25"
                    : id
                      ? "text-marinho/75 hover:bg-white/70"
                      : "text-marinho/35 cursor-default"
                }`}
              >
                <I className={`w-[18px] h-[18px] ${ativo ? "text-amarelo" : ""}`} strokeWidth={2} />
                {rotulo}
                {!id && <span className="ml-auto text-[9px] uppercase tracking-wide whitespace-nowrap">em breve</span>}
              </button>
            );
          })}
        </nav>
        <div className="mt-6 lg:mt-auto rounded-2xl bg-white/60 p-3">
          <p className="text-[11px] uppercase tracking-wide text-marinho/50">Conectado como</p>
          <p className="text-sm font-medium truncate mb-3" title={email}>
            {email}
          </p>
          <button
            onClick={sair}
            className="w-full flex items-center justify-center gap-2 rounded-xl border border-marinho/15 bg-white/70 py-2 text-sm font-medium hover:bg-white"
          >
            <LogOut className="w-4 h-4" /> Sair
          </button>
        </div>
      </aside>

      <main className="flex-1 min-w-0 p-4 lg:p-0">
        {aviso && <p className="vidro entrar-suave mb-4 rounded-2xl px-4 py-3 text-sm">{aviso}</p>}
        {eu && eu.codigosRecuperacaoRestantes <= 3 && (
          <p className="mb-4 rounded-2xl bg-red-50/90 border border-red-200 text-red-800 px-4 py-3 text-sm">
            Restam só {eu.codigosRecuperacaoRestantes} códigos de recuperação. Gerar novos chega com a tela de
            Configurações.
          </p>
        )}
        {aba === "inicio" && <Inicio eu={eu} config={config} aoExpirar={aoSair} irParaAuditoria={() => ir("auditoria")} />}
        {aba === "emails" && <Emails aoExpirar={aoSair} />}
        {aba === "auditoria" && <Auditoria aoExpirar={aoSair} />}
        {aba === "profissionais" &&
          (rota[1] === "novo" ? (
            <NovaProfissional aoExpirar={aoSair} />
          ) : rota[1] ? (
            <Ficha key={rota[1]} id={rota[1]} config={config} aoExpirar={aoSair} />
          ) : (
            <ListaProfissionais aoExpirar={aoSair} />
          ))}
      </main>
    </div>
  );
}

function saudacao(): string {
  const hora = Number(
    new Intl.DateTimeFormat("en-US", { timeZone: "America/Recife", hour: "numeric", hourCycle: "h23" }).format(new Date()),
  );
  return hora < 12 ? "Bom dia" : hora < 18 ? "Boa tarde" : "Boa noite";
}

const hoje = () =>
  new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Recife", weekday: "long", day: "numeric", month: "long" }).format(
    new Date(),
  );

const PROXIMAS_FASES = [
  "Dashboard, financeiro e configurações",
  "Ver como a profissional",
];

function Inicio({
  eu,
  config,
  aoExpirar,
  irParaAuditoria,
}: {
  eu: Eu | null;
  config: Config | null;
  aoExpirar: () => void;
  irParaAuditoria: () => void;
}) {
  const [resumo, setResumo] = useState<Resumo | null>(null);

  useEffect(() => {
    api<Resumo>("/resumo")
      .then(setResumo)
      .catch((e) => e instanceof ErroApi && e.status === 401 && aoExpirar());
  }, [aoExpirar]);

  const fasesProntas = 3;
  const numeros: { rotulo: string; valor: number | string; detalhe: string; icone: Icone; destaque?: boolean }[] = [
    { rotulo: "Entradas", valor: resumo?.entradas ?? "–", detalhe: "últimos 7 dias", icone: LogIn },
    { rotulo: "Tentativas erradas", valor: resumo?.erros ?? "–", detalhe: "últimos 7 dias", icone: Activity },
    {
      rotulo: "Bloqueios",
      valor: resumo?.bloqueios ?? "–",
      detalhe: "após 5 erros seguidos",
      icone: Lock,
      destaque: (resumo?.bloqueios ?? 0) > 0,
    },
    {
      rotulo: "Códigos de recuperação",
      valor: eu?.codigosRecuperacaoRestantes ?? "–",
      detalhe: "restantes, de 10",
      icone: KeyRound,
    },
  ];

  return (
    <div className="entrar-suave">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
        <div>
          <h1 className="font-titulo text-4xl sm:text-5xl font-semibold leading-tight">{saudacao()}, sócios</h1>
          <p className="text-marinho/60 first-letter:uppercase">{hoje()} · horário de Recife</p>
        </div>
        <div className="vidro rounded-full px-4 py-2 text-sm flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-500" />
          {resumo ? `${resumo.sessoes} ${resumo.sessoes === 1 ? "sessão ativa" : "sessões ativas"}` : "…"}
        </div>
      </div>

      {config?.simulador && <CartaoSimulador config={config} aoExpirar={aoExpirar} />}

      <div className="grid gap-5 xl:grid-cols-3 mb-5">
        <section className="vidro-marinho rounded-3xl p-6 sm:p-7 xl:col-span-2 flex flex-col sm:flex-row gap-6 items-start sm:items-center">
          <div className="flex-1">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-amarelo mb-4">
              <ShieldCheck className="w-3.5 h-3.5" /> Fases 1, 2 e 3 prontas
            </span>
            <h2 className="font-titulo text-3xl sm:text-4xl font-semibold leading-tight mb-2">
              O painel está <em className="text-amarelo">protegido</em>
            </h2>
            <p className="text-sm text-white/70 max-w-md mb-5">
              Login único com senha forte e 2FA, sessão de até 8 horas e cada acesso registrado na auditoria.
            </p>
            <div className="flex flex-wrap gap-6 text-sm">
              <div>
                <p className="text-2xl font-semibold">2FA</p>
                <p className="text-white/60 text-xs">obrigatório</p>
              </div>
              <div>
                <p className="text-2xl font-semibold">8 h</p>
                <p className="text-white/60 text-xs">sessão máxima</p>
              </div>
              <div>
                <p className="text-2xl font-semibold">15 min</p>
                <p className="text-white/60 text-xs">bloqueio após 5 erros</p>
              </div>
            </div>
          </div>
          <div className="self-center"><Anel valor={fasesProntas / 5} rotulo={`${fasesProntas} de 5 fases`} tamanho={128} /></div>
        </section>

        <section className="vidro rounded-3xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold">Atividade recente</h3>
            <button onClick={irParaAuditoria} className="text-xs font-medium text-dourado-escuro hover:underline">
              Ver tudo
            </button>
          </div>
          <ul className="space-y-2">
            {resumo?.recentes.map((r) => (
              <li key={r.id} className="flex items-center gap-3 rounded-xl bg-white/60 px-3 py-2">
                <span className={`w-2 h-2 rounded-full shrink-0 ${corAcao(r.acao)}`} />
                <span className="text-sm flex-1 truncate">{NOMES_ACOES[r.acao] ?? r.acao}</span>
                <span className="text-[11px] text-marinho/50 whitespace-nowrap">{dataRecife(r.quando).slice(0, 17)}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="grid gap-4 grid-cols-2 xl:grid-cols-4 mb-5">
        {numeros.map(({ rotulo, valor, detalhe, icone: I, destaque }) => (
          <section
            key={rotulo}
            className={`rounded-3xl p-5 transition hover:-translate-y-0.5 ${destaque ? "vidro-marinho" : "vidro"}`}
          >
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center mb-4 ${destaque ? "bg-white/10" : "bg-white/80"}`}>
              <I className={`w-[18px] h-[18px] ${destaque ? "text-amarelo" : "text-dourado-escuro"}`} />
            </div>
            <p className="text-3xl font-semibold">{valor}</p>
            <p className="text-sm font-medium">{rotulo}</p>
            <p className={`text-xs ${destaque ? "text-white/60" : "text-marinho/50"}`}>{detalhe}</p>
          </section>
        ))}
      </div>

      <section className="vidro rounded-3xl p-5">
        <h3 className="font-semibold mb-3">Próximas fases</h3>
        <div className="grid gap-2 sm:grid-cols-2 text-sm">
          {PROXIMAS_FASES.map((f, i) => (
            <div key={f} className="rounded-xl bg-white/60 px-3 py-2.5 flex gap-2">
              <span className="font-semibold text-dourado-escuro">{i + 4}</span>
              <span className="text-marinho/75">{f}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
