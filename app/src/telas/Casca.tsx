import { useState, type ComponentType } from "react";
import { CalendarDays, ChevronRight, Clock, Globe, Home, LogOut, Scissors, UserRound, Users, Wallet } from "lucide-react";
import { api, bloqueada, diaLongo, primeiroNome, type Eu } from "../api";
import { Inicio } from "./Inicio";
import { MinhaAssinatura } from "./Assinatura";
import { MeusDados } from "./MeusDados";
import { Agenda } from "./Agenda";
import { Clientes, FichaCliente } from "./Clientes";
import { Servicos, Voltar } from "./Servicos";
import { Horarios } from "./Horarios";
import { Avaliacoes } from "./Avaliacoes";
import { MinhaPagina } from "./MinhaPagina";
import { InstalarApp } from "../instalar";

type Icone = ComponentType<{ className?: string; strokeWidth?: number }>;
const MENU: { id: string; rotulo: string; icone: Icone }[] = [
  { id: "inicio", rotulo: "Início", icone: Home },
  { id: "agenda", rotulo: "Agenda", icone: CalendarDays },
  { id: "clientes", rotulo: "Clientes", icone: Users },
  { id: "conta", rotulo: "Conta", icone: UserRound },
];
// Conta suspensa ou cancelada: só assinatura e dados, para pagar e voltar.
const MENU_BLOQUEADA: typeof MENU = [
  { id: "assinatura", rotulo: "Assinatura", icone: Wallet },
  { id: "dados", rotulo: "Meus dados", icone: UserRound },
];
// Telas que ficam dentro de "Conta".
const DENTRO_DE_CONTA = ["pagina", "servicos", "horarios", "assinatura", "dados"];

/** Moldura das telas de quem entrou: topo, menu (embaixo no celular) e faixas de aviso. */
export function Casca({ eu, aba, rota, aoMudar }: { eu: Eu; aba: string; rota: string[]; aoMudar: () => void }) {
  const [saindo, setSaindo] = useState(false);
  const travada = bloqueada(eu.status);
  const menu = travada ? MENU_BLOQUEADA : MENU;
  const conhecidas = travada ? ["assinatura", "dados"] : [...MENU.map((m) => m.id), ...DENTRO_DE_CONTA, "avaliacoes"];
  const atual = conhecidas.includes(aba) ? aba : menu[0].id;
  const realce = !travada && DENTRO_DE_CONTA.includes(atual) ? "conta" : atual === "avaliacoes" ? "clientes" : atual;
  const ro = eu.somenteLeitura;

  async function sair() {
    setSaindo(true);
    await api("/sair", { corpo: {} }).catch(() => {});
    window.location.hash = ro ? "#/entrar/ver-como-fim" : "#/entrar";
    aoMudar();
  }

  return (
    <div className="min-h-screen pb-6 sm:pb-10">
      {eu.somenteLeitura && (
        <div className="sticky top-0 z-40 bg-marinho text-white text-sm px-4 py-2 flex items-center justify-center gap-3">
          <span>
            Você está vendo a conta de <strong>{eu.nome}</strong> como admin. Somente leitura
            {eu.verComoAte ? `, até ${new Date(eu.verComoAte).toLocaleTimeString("pt-BR", { timeZone: "America/Recife", hour: "2-digit", minute: "2-digit" })}` : ""}.
          </span>
          <button onClick={sair} className="rounded-full bg-amarelo text-marinho font-semibold px-3 py-0.5 shrink-0">
            Sair
          </button>
        </div>
      )}
      <header className="sticky top-0 z-30 vidro !bg-white/95 !rounded-none !border-x-0 !border-t-0">
        <div className="mx-auto max-w-3xl px-4 h-16 flex items-center gap-3">
          <img src="/icone.png" alt="" className="w-9 h-9 rounded-xl shadow shadow-marinho/30" />
          <span className="font-titulo text-2xl font-semibold">Vélora</span>
          <nav className="hidden sm:flex items-center gap-1 ml-6">
            {menu.map((m) => (
              <a
                key={m.id}
                href={`#/${m.id}`}
                className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${realce === m.id ? "bg-marinho text-white" : "hover:bg-white/70"}`}
              >
                {m.rotulo}
              </a>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2 text-sm">
            <span className="hidden sm:inline text-marinho/70">{primeiroNome(eu.nome)}</span>
            <button
              onClick={sair}
              disabled={saindo}
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 hover:bg-white/70 text-marinho/70 hover:text-marinho"
              title="Sair"
            >
              <LogOut className="w-4 h-4" /> <span className="sm:hidden md:inline">Sair</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pt-6 pb-24 sm:pb-0 space-y-5">
        {eu.status === "em_atraso" && atual !== "assinatura" && (
          <a href="#/assinatura" className="block rounded-2xl bg-amber-100/90 border border-amber-300 px-4 py-3 text-sm text-amber-950">
            <strong>Mensalidade em atraso.</strong> Pague pelo Pix para sua conta não ser suspensa. Toque aqui para pagar.
          </a>
        )}
        {!travada && (atual === "assinatura" || atual === "dados") && <Voltar />}
        {atual === "inicio" && <Inicio eu={eu} />}
        {atual === "agenda" && <Agenda eu={eu} rota={rota} key={rota.join("/")} />}
        {atual === "clientes" && (rota[1] ? <FichaCliente id={rota[1]} somenteLeitura={ro} key={rota[1]} /> : <Clientes somenteLeitura={ro} nomeProfissional={eu.nome} />)}
        {atual === "avaliacoes" && <Avaliacoes somenteLeitura={ro} />}
        {atual === "conta" && <Conta eu={eu} />}
        {atual === "servicos" && <Servicos somenteLeitura={ro} />}
        {atual === "horarios" && <Horarios somenteLeitura={ro} />}
        {atual === "pagina" && <MinhaPagina somenteLeitura={ro} />}
        {atual === "assinatura" && <MinhaAssinatura eu={eu} aoMudar={aoMudar} />}
        {atual === "dados" && <MeusDados eu={eu} aoMudar={aoMudar} />}
        <p className="text-center text-xs text-marinho/40 pt-4">Hoje é {diaLongo(eu.hoje)}</p>
      </main>

      <nav className="sm:hidden fixed bottom-0 inset-x-0 z-30 vidro !bg-white/95 !rounded-none !border-x-0 !border-b-0 pb-[env(safe-area-inset-bottom)]">
        <div className="flex">
          {menu.map((m) => (
            <a
              key={m.id}
              href={`#/${m.id}`}
              className={`flex-1 flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-medium ${realce === m.id ? "text-marinho" : "text-marinho/50"}`}
            >
              <m.icone className="w-5 h-5" strokeWidth={realce === m.id ? 2.4 : 1.8} />
              {m.rotulo}
            </a>
          ))}
        </div>
      </nav>
    </div>
  );
}

function Conta({ eu }: { eu: Eu }) {
  const itens: { id: string; rotulo: string; texto: string; icone: Icone }[] = [
    { id: "pagina", rotulo: "Minha página", texto: "Sua página de agendamento online, com a sua marca", icone: Globe },
    { id: "servicos", rotulo: "Serviços", texto: "O que você faz, quanto tempo leva e o preço", icone: Scissors },
    { id: "horarios", rotulo: "Horários", texto: "Dias e horas de atendimento, pausas e folgas", icone: Clock },
    { id: "assinatura", rotulo: "Assinatura", texto: "Plano, Pix da mensalidade e pagamentos", icone: Wallet },
    { id: "dados", rotulo: "Meus dados", texto: "Nome, WhatsApp e senha", icone: UserRound },
  ];
  return (
    <div className="space-y-5 entrar-suave">
      <div>
        <h1 className="font-titulo text-4xl font-semibold">Conta</h1>
        <p className="text-sm text-marinho/60">{eu.email}</p>
      </div>
      <ul className="space-y-2.5">
        {itens.map((i) => (
          <li key={i.id}>
            <a href={`#/${i.id}`} className="vidro rounded-2xl px-4 py-3.5 flex items-center gap-3 hover:bg-white/80 transition">
              <div className="w-10 h-10 rounded-xl bg-marinho/5 flex items-center justify-center shrink-0">
                <i.icone className="w-5 h-5 text-dourado-escuro" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold">{i.rotulo}</p>
                <p className="text-sm text-marinho/60">{i.texto}</p>
              </div>
              <ChevronRight className="w-4 h-4 text-marinho/30" />
            </a>
          </li>
        ))}
      </ul>
      <InstalarApp />
      <p className="text-center text-xs text-marinho/50">
        <a href="#/termos" className="underline">
          Termos de Uso
        </a>{" "}
        ·{" "}
        <a href="#/privacidade" className="underline">
          Política de Privacidade
        </a>
      </p>
    </div>
  );
}
