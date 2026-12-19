import { useState, type ComponentType } from "react";
import { Home, LogOut, UserRound, Wallet } from "lucide-react";
import { api, bloqueada, diaLongo, primeiroNome, type Eu } from "../api";
import { Inicio } from "./Inicio";
import { MinhaAssinatura } from "./Assinatura";
import { MeusDados } from "./MeusDados";

type Icone = ComponentType<{ className?: string; strokeWidth?: number }>;
const MENU: { id: string; rotulo: string; icone: Icone }[] = [
  { id: "inicio", rotulo: "Início", icone: Home },
  { id: "assinatura", rotulo: "Assinatura", icone: Wallet },
  { id: "dados", rotulo: "Meus dados", icone: UserRound },
];

/** Moldura das telas de quem entrou: topo, menu (embaixo no celular) e faixas de aviso. */
export function Casca({ eu, aba, aoMudar }: { eu: Eu; aba: string; aoMudar: () => void }) {
  const [saindo, setSaindo] = useState(false);
  const menu = bloqueada(eu.status) ? MENU.filter((m) => m.id !== "inicio") : MENU;
  const atual = menu.some((m) => m.id === aba) ? aba : menu[0].id;

  async function sair() {
    setSaindo(true);
    await api("/sair", { corpo: {} }).catch(() => {});
    window.location.hash = "#/entrar";
    aoMudar();
  }

  return (
    <div className="min-h-screen pb-6 sm:pb-10">
      {eu.somenteLeitura && (
        <div className="sticky top-0 z-40 bg-marinho text-white text-sm px-4 py-2 flex items-center justify-center gap-3">
          Você está vendo a conta de {eu.nome} como admin. Somente leitura.
          <button onClick={sair} className="rounded-full bg-amarelo text-marinho font-semibold px-3 py-0.5">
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
                className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${atual === m.id ? "bg-marinho text-white" : "hover:bg-white/70"}`}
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
        {atual === "inicio" && <Inicio eu={eu} />}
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
              className={`flex-1 flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-medium ${atual === m.id ? "text-marinho" : "text-marinho/50"}`}
            >
              <m.icone className="w-5 h-5" strokeWidth={atual === m.id ? 2.4 : 1.8} />
              {m.rotulo}
            </a>
          ))}
        </div>
      </nav>
    </div>
  );
}
