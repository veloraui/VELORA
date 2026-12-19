import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Plus, Search } from "lucide-react";
import { api, dataRecife, dia, ErroApi, NOMES_STATUS, type Status } from "../api";
import { ir } from "../rota";
import { SeloStatus } from "../ui";

type Item = {
  id: string;
  nome: string;
  email: string;
  slug: string;
  status: Status;
  fim_do_teste: string;
  proximo_vencimento: string;
  ultimo_pagamento: string | null;
};
type Resposta = { itens: Item[]; total: number; pagina: number; porPagina: number; porStatus: Record<Status, number> };

const FILTROS: (Status | "")[] = ["", "em_teste", "ativa", "em_atraso", "suspensa", "cancelada"];

export function ListaProfissionais({ aoExpirar }: { aoExpirar: () => void }) {
  const [busca, setBusca] = useState("");
  const [buscaAplicada, setBuscaAplicada] = useState("");
  const [status, setStatus] = useState<Status | "">(() => {
    // O dashboard pode abrir a lista já filtrada.
    const s = sessionStorage.getItem("filtro-status") as Status | null;
    sessionStorage.removeItem("filtro-status");
    return s ?? "";
  });
  const [pagina, setPagina] = useState(1);
  const [dados, setDados] = useState<Resposta | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  // Espera a pessoa parar de digitar antes de buscar.
  useEffect(() => {
    const t = setTimeout(() => {
      setBuscaAplicada(busca);
      setPagina(1);
    }, 250);
    return () => clearTimeout(t);
  }, [busca]);

  useEffect(() => {
    const q = new URLSearchParams({ pagina: String(pagina) });
    if (status) q.set("status", status);
    if (buscaAplicada.trim()) q.set("busca", buscaAplicada.trim());
    api<Resposta>(`/profissionais?${q}`)
      .then((d) => {
        setDados(d);
        setErro(null);
      })
      .catch((e) => (e instanceof ErroApi && e.status === 401 ? aoExpirar() : setErro(e.message)));
  }, [pagina, status, buscaAplicada, aoExpirar]);

  const totalGeral = dados ? Object.values(dados.porStatus).reduce((a, b) => a + b, 0) : 0;
  const paginas = dados ? Math.max(1, Math.ceil(dados.total / dados.porPagina)) : 1;

  return (
    <div className="entrar-suave">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
        <div>
          <h1 className="font-titulo text-4xl sm:text-5xl font-semibold leading-tight">Profissionais</h1>
          <p className="text-marinho/60">
            {dados ? `${totalGeral} ${totalGeral === 1 ? "profissional cadastrada" : "profissionais cadastradas"}` : "…"}
          </p>
        </div>
        <button
          onClick={() => ir("profissionais/novo")}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-br from-marinho to-marinho-claro text-white font-semibold px-5 py-2.5 shadow-lg shadow-marinho/25 transition hover:-translate-y-px"
        >
          <Plus className="w-4 h-4" /> Cadastrar profissional
        </button>
      </div>

      <div className="flex gap-2 mb-4 overflow-x-auto pb-1 -mx-1 px-1">
        {FILTROS.map((f) => {
          const ativo = status === f;
          const n = f ? (dados?.porStatus[f] ?? 0) : totalGeral;
          return (
            <button
              key={f || "todas"}
              onClick={() => {
                setStatus(f);
                setPagina(1);
              }}
              className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-medium transition ${
                ativo ? "bg-marinho text-white shadow-md shadow-marinho/25" : "vidro hover:bg-white/80"
              }`}
            >
              {f ? NOMES_STATUS[f] : "Todas"}
              <span className={`ml-2 text-xs ${ativo ? "text-amarelo" : "text-marinho/50"}`}>{n}</span>
            </button>
          );
        })}
      </div>

      <section className="vidro rounded-3xl p-2 sm:p-3">
        <label className="flex items-center gap-2 rounded-2xl bg-white/70 px-4 py-2.5 m-1 mb-2 focus-within:ring-4 focus-within:ring-amarelo/30">
          <Search className="w-4 h-4 text-marinho/40" />
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por nome, e-mail, CPF, telefone ou endereço"
            className="flex-1 bg-transparent outline-none text-sm placeholder:text-marinho/40"
            aria-label="Buscar profissional"
          />
        </label>
        {erro && <p className="text-red-800 text-sm m-3">{erro}</p>}
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-separate border-spacing-y-1.5">
            <thead className="text-left text-[11px] uppercase tracking-wide text-marinho/50">
              <tr>
                <th className="px-3 py-1 font-semibold">Profissional</th>
                <th className="px-3 py-1 font-semibold hidden md:table-cell">Endereço</th>
                <th className="px-3 py-1 font-semibold">Status</th>
                <th className="px-3 py-1 font-semibold">Fim do teste / vencimento</th>
                <th className="px-3 py-1 font-semibold hidden lg:table-cell">Último pagamento</th>
              </tr>
            </thead>
            <tbody>
              {dados?.itens.map((p) => (
                <tr
                  key={p.id}
                  onClick={() => ir(`profissionais/${p.id}`)}
                  className="bg-white/60 hover:bg-white/95 transition cursor-pointer"
                >
                  <td className="px-3 py-2.5 rounded-l-xl">
                    <a href={`#/profissionais/${p.id}`} className="font-medium hover:underline" onClick={(e) => e.stopPropagation()}>
                      {p.nome}
                    </a>
                    <p className="text-xs text-marinho/55">{p.email}</p>
                  </td>
                  <td className="px-3 py-2.5 text-marinho/70 hidden md:table-cell">{p.slug}</td>
                  <td className="px-3 py-2.5">
                    <SeloStatus status={p.status} nome={NOMES_STATUS[p.status]} />
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap rounded-r-xl lg:rounded-none">
                    {p.status === "em_teste" ? `Teste até ${dia(p.fim_do_teste)}` : `Vence ${dia(p.proximo_vencimento)}`}
                  </td>
                  <td className="px-3 py-2.5 rounded-r-xl hidden lg:table-cell whitespace-nowrap">
                    {p.ultimo_pagamento ? dataRecife(p.ultimo_pagamento).slice(0, 10) : <span className="text-marinho/40">—</span>}
                  </td>
                </tr>
              ))}
              {dados && dados.itens.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-marinho/60">
                    {buscaAplicada || status ? "Nenhuma profissional encontrada." : "Nenhuma profissional cadastrada ainda."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {dados && dados.total > dados.porPagina && (
          <div className="flex items-center justify-end gap-2 p-2 text-sm">
            <button aria-label="Página anterior" disabled={pagina <= 1} onClick={() => setPagina(pagina - 1)} className="rounded-full bg-white/70 p-1.5 disabled:opacity-40">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2">
              Página {pagina} de {paginas}
            </span>
            <button aria-label="Próxima página" disabled={pagina >= paginas} onClick={() => setPagina(pagina + 1)} className="rounded-full bg-white/70 p-1.5 disabled:opacity-40">
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
