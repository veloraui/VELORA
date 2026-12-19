import { useEffect, useState } from "react";
import { api, ErroApi } from "../api";
import { Auditoria } from "./Auditoria";

type Aba = "inicio" | "auditoria";
type Eu = { email: string; emailAccess: string | null; codigosRecuperacaoRestantes: number };

export function Painel({ aoSair }: { aoSair: () => void }) {
  const [aba, setAba] = useState<Aba>("inicio");
  const [eu, setEu] = useState<Eu | null>(null);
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

  const itemMenu = (id: Aba, rotulo: string) => (
    <button
      onClick={() => setAba(id)}
      className={`px-3 py-1.5 rounded-lg text-sm ${aba === id ? "bg-white/15 text-amarelo" : "text-white/80 hover:text-white"}`}
    >
      {rotulo}
    </button>
  );

  return (
    <div className="min-h-screen">
      <header className="bg-marinho text-white">
        <div className="max-w-6xl mx-auto px-4 h-14 flex items-center gap-4">
          <img src="/icone.png" alt="" className="w-8 h-8 rounded-lg" />
          <span className="font-titulo text-xl font-semibold mr-4">Vélora Admin</span>
          <nav className="flex gap-1">
            {itemMenu("inicio", "Início")}
            {itemMenu("auditoria", "Auditoria")}
          </nav>
          <div className="ml-auto flex items-center gap-3 text-sm">
            <span className="text-white/70 hidden sm:inline">{eu?.emailAccess ?? eu?.email}</span>
            <button onClick={sair} className="rounded-lg border border-white/30 px-3 py-1 hover:bg-white/10">
              Sair
            </button>
          </div>
        </div>
      </header>
      <main className="max-w-6xl mx-auto p-4 sm:p-6">
        {aviso && <p className="mb-4 rounded-lg bg-amarelo/30 px-3 py-2 text-sm">{aviso}</p>}
        {eu && eu.codigosRecuperacaoRestantes <= 3 && (
          <p className="mb-4 rounded-lg bg-red-50 text-red-800 px-3 py-2 text-sm">
            Restam só {eu.codigosRecuperacaoRestantes} códigos de recuperação. A opção de gerar novos chega com a tela de
            Configurações.
          </p>
        )}
        {aba === "inicio" ? <Inicio /> : <Auditoria aoExpirar={aoSair} />}
      </main>
    </div>
  );
}

function Inicio() {
  return (
    <section className="bg-white rounded-2xl border border-marinho/10 p-6">
      <h2 className="font-titulo text-3xl font-semibold mb-2">Bem-vindos</h2>
      <p className="text-marinho/80 mb-4">
        A base do painel está no ar: login com senha e 2FA, sessão protegida e auditoria de cada acesso.
      </p>
      <p className="text-sm text-marinho/60">
        Próximas fases: profissionais, cobrança Pix, dashboard, financeiro e configurações.
      </p>
    </section>
  );
}
