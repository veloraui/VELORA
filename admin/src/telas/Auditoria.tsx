import { useEffect, useState } from "react";
import { api, dataRecife, ErroApi, type ItemAuditoria } from "../api";

const NOMES: Record<string, string> = {
  conta_criada: "Conta do admin criada",
  login_ok: "Entrou",
  login_falhou: "Tentativa de login errada",
  login_bloqueado: "Login bloqueado por 15 min",
  login_com_codigo_recuperacao: "Entrou com código de recuperação",
  saiu: "Saiu",
};

type Resposta = { itens: ItemAuditoria[]; total: number; pagina: number; porPagina: number };

export function Auditoria({ aoExpirar }: { aoExpirar: () => void }) {
  const [pagina, setPagina] = useState(1);
  const [acao, setAcao] = useState("");
  const [dados, setDados] = useState<Resposta | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    const q = new URLSearchParams({ pagina: String(pagina) });
    if (acao) q.set("acao", acao);
    api<Resposta>(`/auditoria?${q}`)
      .then((d) => {
        setDados(d);
        setErro(null);
      })
      .catch((e) => (e instanceof ErroApi && e.status === 401 ? aoExpirar() : setErro(e.message)));
  }, [pagina, acao, aoExpirar]);

  const paginas = dados ? Math.max(1, Math.ceil(dados.total / dados.porPagina)) : 1;

  return (
    <section className="bg-white rounded-2xl border border-marinho/10 p-4 sm:p-6">
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <h2 className="font-titulo text-3xl font-semibold mr-auto">Auditoria</h2>
        <select
          value={acao}
          onChange={(e) => {
            setAcao(e.target.value);
            setPagina(1);
          }}
          className="rounded-lg border border-marinho/20 px-3 py-1.5 text-sm bg-white"
        >
          <option value="">Todas as ações</option>
          {Object.entries(NOMES).map(([id, nome]) => (
            <option key={id} value={id}>
              {nome}
            </option>
          ))}
        </select>
      </div>
      {erro && <p className="text-red-800 text-sm mb-4">{erro}</p>}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-marinho/60 border-b border-marinho/10">
            <tr>
              <th className="py-2 pr-4 font-medium">Quando (Recife)</th>
              <th className="py-2 pr-4 font-medium">Ação</th>
              <th className="py-2 pr-4 font-medium">Quem</th>
              <th className="py-2 pr-4 font-medium">Motivo</th>
              <th className="py-2 pr-4 font-medium">IP</th>
              <th className="py-2 font-medium">Aparelho</th>
            </tr>
          </thead>
          <tbody>
            {dados?.itens.map((i) => (
              <tr key={i.id} className="border-b border-marinho/5 align-top">
                <td className="py-2 pr-4 whitespace-nowrap">{dataRecife(i.quando)}</td>
                <td className="py-2 pr-4">{NOMES[i.acao] ?? i.acao}</td>
                <td className="py-2 pr-4">{i.email}</td>
                <td className="py-2 pr-4">{i.motivo}</td>
                <td className="py-2 pr-4 font-mono text-xs">{i.ip}</td>
                <td className="py-2 text-xs text-marinho/60 max-w-xs truncate" title={i.aparelho ?? ""}>
                  {i.aparelho}
                </td>
              </tr>
            ))}
            {dados && dados.itens.length === 0 && (
              <tr>
                <td colSpan={6} className="py-6 text-center text-marinho/60">
                  Nada registrado ainda.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {dados && dados.total > dados.porPagina && (
        <div className="flex items-center justify-end gap-3 mt-4 text-sm">
          <button disabled={pagina <= 1} onClick={() => setPagina(pagina - 1)} className="disabled:opacity-40">
            ← Anterior
          </button>
          <span>
            Página {pagina} de {paginas}
          </span>
          <button disabled={pagina >= paginas} onClick={() => setPagina(pagina + 1)} className="disabled:opacity-40">
            Próxima →
          </button>
        </div>
      )}
    </section>
  );
}
