import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Download } from "lucide-react";
import { api, dataRecife, ErroApi, type ItemAuditoria } from "../api";

export const NOMES_ACOES: Record<string, string> = {
  conta_criada: "Conta do admin criada",
  login_ok: "Entrou",
  login_falhou: "Tentativa de login errada",
  login_bloqueado: "Login bloqueado por 15 min",
  login_com_codigo_recuperacao: "Entrou com código de recuperação",
  saiu: "Saiu",
  profissional_cadastrada: "Profissional cadastrada",
  profissional_editada: "Dados da profissional editados",
  profissional_suspensa: "Profissional suspensa",
  profissional_reativada: "Profissional reativada",
  anotacao_criada: "Anotação criada",
  cobranca_gerada: "Cobrança Pix gerada",
  pagamento_confirmado: "Pagamento confirmado",
  status_automatico: "Status mudou (automático)",
  automacoes_rodadas: "Automações diárias rodaram",
  conta_excluida: "Conta excluída de vez",
  configuracoes_alteradas: "Configurações alteradas",
  senha_trocada: "Senha do admin trocada",
  dois_fatores_refeito: "2FA refeito",
  codigos_recuperacao_novos: "Novos códigos de recuperação",
  teste_estendido: "Teste estendido",
  cortesia_dada: "Cortesia dada",
  pagamento_marcado: "Marcado como pago",
  cancelamento_agendado: "Cancelamento agendado",
  cancelamento_desfeito: "Cancelamento desfeito",
  redefinicao_senha_enviada: "Link de senha enviado",
  senha_redefinida: "Profissional trocou a senha",
  ver_como_iniciado: "Ver como a profissional (início)",
  ver_como_encerrado: "Ver como a profissional (fim)",
};

export function corAcao(acao: string): string {
  if (["login_bloqueado", "profissional_suspensa", "conta_excluida", "cancelamento_agendado"].includes(acao)) return "bg-red-500";
  if (acao === "pagamento_confirmado" || acao === "pagamento_marcado") return "bg-emerald-500";
  if (["configuracoes_alteradas", "senha_trocada", "dois_fatores_refeito", "codigos_recuperacao_novos"].includes(acao)) return "bg-violet-500";
  if (["teste_estendido", "cortesia_dada", "cancelamento_desfeito"].includes(acao)) return "bg-dourado";
  if (acao === "status_automatico" || acao === "automacoes_rodadas" || acao === "cobranca_gerada") return "bg-sky-500";
  if (acao.startsWith("profissional_") || acao === "anotacao_criada") return "bg-dourado";
  if (acao === "login_falhou") return "bg-amber-500";
  if (acao === "saiu") return "bg-slate-400";
  return "bg-emerald-500";
}

type Resposta = { itens: ItemAuditoria[]; total: number; pagina: number; porPagina: number };

/** Resume o navegador e o sistema a partir do User-Agent, para caber na tabela. */
function aparelhoCurto(ua: string | null): string {
  if (!ua) return "";
  const nav = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Navegador";
  const so = /iPhone|iPad/.test(ua) ? "iPhone" : /Android/.test(ua) ? "Android" : /Mac OS X/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : /Linux/.test(ua) ? "Linux" : "";
  return so ? `${nav} no ${so}` : nav;
}

export function Auditoria({ aoExpirar }: { aoExpirar: () => void }) {
  const [pagina, setPagina] = useState(1);
  const [acao, setAcao] = useState("");
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");
  const [dados, setDados] = useState<Resposta | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    const q = new URLSearchParams({ pagina: String(pagina) });
    if (acao) q.set("acao", acao);
    if (de) q.set("de", de);
    if (ate) q.set("ate", ate);
    api<Resposta>(`/auditoria?${q}`)
      .then((d) => {
        setDados(d);
        setErro(null);
      })
      .catch((e) => (e instanceof ErroApi && e.status === 401 ? aoExpirar() : setErro(e.message)));
  }, [pagina, acao, de, ate, aoExpirar]);
  const filtrosCsv = new URLSearchParams();
  if (acao) filtrosCsv.set("acao", acao);
  if (de) filtrosCsv.set("de", de);
  if (ate) filtrosCsv.set("ate", ate);

  const paginas = dados ? Math.max(1, Math.ceil(dados.total / dados.porPagina)) : 1;

  return (
    <div className="entrar-suave">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
        <div>
          <h1 className="font-titulo text-4xl sm:text-5xl font-semibold leading-tight">Auditoria</h1>
          <p className="text-marinho/60">
            Cada acesso fica registrado e não pode ser alterado nem apagado.
            {dados ? ` ${dados.total} ${dados.total === 1 ? "registro" : "registros"}.` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
        <input
          type="date"
          aria-label="De"
          value={de}
          onChange={(e) => {
            setDe(e.target.value);
            setPagina(1);
          }}
          className="vidro rounded-full px-4 py-2 text-sm outline-none"
        />
        <span className="text-sm text-marinho/50">até</span>
        <input
          type="date"
          aria-label="Até"
          value={ate}
          onChange={(e) => {
            setAte(e.target.value);
            setPagina(1);
          }}
          className="vidro rounded-full px-4 py-2 text-sm outline-none"
        />
        <select
          value={acao}
          onChange={(e) => {
            setAcao(e.target.value);
            setPagina(1);
          }}
          className="vidro rounded-full px-4 py-2 text-sm outline-none focus:ring-4 focus:ring-amarelo/30"
        >
          <option value="">Todas as ações</option>
          {Object.entries(NOMES_ACOES).map(([id, nome]) => (
            <option key={id} value={id}>
              {nome}
            </option>
          ))}
        </select>
        <a href={`/api/auditoria.csv?${filtrosCsv}`} className="vidro inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium hover:bg-white">
          <Download className="w-4 h-4" /> CSV
        </a>
        </div>
      </div>

      <section className="vidro rounded-3xl p-2 sm:p-3">
        {erro && <p className="text-red-800 text-sm m-3">{erro}</p>}
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-separate border-spacing-y-1.5">
            <thead className="text-left text-[11px] uppercase tracking-wide text-marinho/50">
              <tr>
                <th className="px-3 py-1 font-semibold">Quando (Recife)</th>
                <th className="px-3 py-1 font-semibold">Ação</th>
                <th className="px-3 py-1 font-semibold">Quem</th>
                <th className="px-3 py-1 font-semibold">Motivo</th>
                <th className="px-3 py-1 font-semibold">IP</th>
                <th className="px-3 py-1 font-semibold">Aparelho</th>
              </tr>
            </thead>
            <tbody>
              {dados?.itens.map((i) => (
                <tr key={i.id} className="bg-white/60 hover:bg-white/90 transition">
                  <td className="px-3 py-2.5 whitespace-nowrap rounded-l-xl">{dataRecife(i.quando)}</td>
                  <td className="px-3 py-2.5">
                    <span className="inline-flex items-center gap-2 whitespace-nowrap">
                      <span className={`w-2 h-2 rounded-full ${corAcao(i.acao)}`} />
                      {NOMES_ACOES[i.acao] ?? i.acao}
                    </span>
                  </td>
                  <td className="px-3 py-2.5">{i.email}</td>
                  <td className="px-3 py-2.5 text-marinho/70">
                    {i.motivo}
                    {i.profissional_id && (
                      <a href={`#/profissionais/${i.profissional_id}`} className="block text-xs text-dourado-escuro hover:underline">
                        Ver profissional
                      </a>
                    )}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-xs">{i.ip}</td>
                  <td className="px-3 py-2.5 text-xs text-marinho/60 whitespace-nowrap rounded-r-xl" title={i.aparelho ?? ""}>
                    {aparelhoCurto(i.aparelho)}
                  </td>
                </tr>
              ))}
              {dados && dados.itens.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-marinho/60">
                    Nada registrado ainda.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {dados && dados.total > dados.porPagina && (
          <div className="flex items-center justify-end gap-2 p-2 text-sm">
            <button
              aria-label="Página anterior"
              disabled={pagina <= 1}
              onClick={() => setPagina(pagina - 1)}
              className="rounded-full bg-white/70 p-1.5 disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2">
              Página {pagina} de {paginas}
            </span>
            <button
              aria-label="Próxima página"
              disabled={pagina >= paginas}
              onClick={() => setPagina(pagina + 1)}
              className="rounded-full bg-white/70 p-1.5 disabled:opacity-40"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
