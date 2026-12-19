import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { api, dataRecife, dia, ErroApi, reais } from "../api";
import { SeloStatus } from "../ui";
import { useDiaSimulado, type Config } from "../simulador";

type Item = {
  id: string;
  profissional_id: string;
  nome: string;
  tipo: "automatica" | "manual";
  competencia: string;
  valor_centavos: number;
  vencimento: string;
  status: "pendente" | "paga" | "expirada" | "cancelada";
  paga_em: string | null;
  baixa_manual: number;
  motivo: string | null;
};
type Resposta = {
  de: string;
  ate: string;
  itens: Item[];
  meses: { mes: string; recebido: number; pagamentos: number }[];
  totais: { recebido: number; pendente: number; expirado: number };
};

const NOMES: Record<Item["status"], string> = { pendente: "Pendente", paga: "Paga", expirada: "Expirada", cancelada: "Cancelada" };
const CORES: Record<Item["status"], string> = { pendente: "em_atraso", paga: "ativa", expirada: "cancelada", cancelada: "cancelada" };
const nomeMes = (m: string) => {
  const [a, n] = m.split("-");
  return new Date(Date.UTC(Number(a), Number(n) - 1, 15)).toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });
};

export function Financeiro({ config, aoExpirar }: { config: Config | null; aoExpirar: () => void }) {
  const diaSimulado = useDiaSimulado(config);
  const hoje = diaSimulado ?? config?.hoje ?? new Date().toISOString().slice(0, 10);
  const [de, setDe] = useState(() => hoje.slice(0, 7));
  const [ate, setAte] = useState(() => hoje.slice(0, 7));
  const [status, setStatus] = useState("");
  const [dados, setDados] = useState<Resposta | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  // Com o simulador, o período começa no mês do dia simulado.
  useEffect(() => {
    if (diaSimulado) {
      setDe(diaSimulado.slice(0, 7));
      setAte(diaSimulado.slice(0, 7));
    }
  }, [diaSimulado]);

  const consulta = new URLSearchParams({ de, ate });
  if (status) consulta.set("status", status);
  const q = consulta.toString();

  useEffect(() => {
    api<Resposta>(`/financeiro?${q}`)
      .then((d) => {
        setDados(d);
        setErro(null);
      })
      .catch((e) => (e instanceof ErroApi && e.status === 401 ? aoExpirar() : setErro(e.message)));
  }, [q, aoExpirar]);

  const maiorMes = Math.max(1, ...(dados?.meses.map((m) => m.recebido) ?? [1]));

  return (
    <div className="entrar-suave">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
        <div>
          <h1 className="font-titulo text-4xl sm:text-5xl font-semibold leading-tight">Financeiro</h1>
          <p className="text-marinho/60">Cobranças por período e total recebido por mês, no horário de Recife.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={`/api/financeiro.csv?${q}`} className="vidro inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium hover:bg-white">
            <Download className="w-4 h-4" /> Cobranças (CSV)
          </a>
          <a
            href={`/api/financeiro.csv?${q}&tipo=meses`}
            className="vidro inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium hover:bg-white"
          >
            <Download className="w-4 h-4" /> Total por mês (CSV)
          </a>
        </div>
      </div>

      <section className="vidro rounded-3xl p-4 mb-5 flex flex-wrap items-end gap-3 text-sm">
        <label>
          <span className="block text-xs font-semibold uppercase tracking-wide text-marinho/60 mb-1">De</span>
          <input type="month" value={de} onChange={(e) => e.target.value && setDe(e.target.value)} className="rounded-xl bg-white/80 px-3 py-2 outline-none" />
        </label>
        <label>
          <span className="block text-xs font-semibold uppercase tracking-wide text-marinho/60 mb-1">Até</span>
          <input type="month" value={ate} onChange={(e) => e.target.value && setAte(e.target.value)} className="rounded-xl bg-white/80 px-3 py-2 outline-none" />
        </label>
        <label>
          <span className="block text-xs font-semibold uppercase tracking-wide text-marinho/60 mb-1">Status</span>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-xl bg-white/80 px-3 py-2 outline-none">
            <option value="">Todos</option>
            {Object.entries(NOMES).map(([id, nome]) => (
              <option key={id} value={id}>
                {nome}
              </option>
            ))}
          </select>
        </label>
        <p className="text-xs text-marinho/50 basis-full sm:basis-auto sm:ml-auto max-w-xs">
          O CSV abre certo no Excel em português (separador ; e vírgula decimal). O total por mês ajuda no carnê-leão.
        </p>
      </section>

      {erro && <p className="text-red-800 text-sm mb-4">{erro}</p>}

      <div className="grid gap-4 sm:grid-cols-3 mb-5">
        <section className="vidro-marinho rounded-3xl p-5">
          <p className="text-xs uppercase tracking-wider text-amarelo">Recebido no período</p>
          <p className="text-3xl font-semibold mt-1">{dados ? reais(dados.totais.recebido) : "–"}</p>
        </section>
        <section className="vidro rounded-3xl p-5">
          <p className="text-xs uppercase tracking-wider text-marinho/50">Pix pendentes</p>
          <p className="text-3xl font-semibold mt-1">{dados ? reais(dados.totais.pendente) : "–"}</p>
        </section>
        <section className="vidro rounded-3xl p-5">
          <p className="text-xs uppercase tracking-wider text-marinho/50">Pix expirados sem pagamento</p>
          <p className="text-3xl font-semibold mt-1">{dados ? reais(dados.totais.expirado) : "–"}</p>
        </section>
      </div>

      <div className="grid gap-5 xl:grid-cols-3">
        <section className="vidro rounded-3xl p-5 h-fit">
          <h3 className="font-semibold mb-3">Recebido por mês</h3>
          {dados?.meses.length ? (
            <ul className="space-y-3">
              {dados.meses.map((m) => (
                <li key={m.mes}>
                  <div className="flex justify-between text-sm mb-1">
                    <span className="first-letter:uppercase">{nomeMes(m.mes)}</span>
                    <span className="font-semibold">{reais(m.recebido)}</span>
                  </div>
                  <div className="h-2 rounded-full bg-white/70 overflow-hidden">
                    <div className="h-full rounded-full bg-gradient-to-r from-dourado to-amarelo" style={{ width: `${(m.recebido / maiorMes) * 100}%` }} />
                  </div>
                  <p className="text-xs text-marinho/50 mt-0.5">
                    {m.pagamentos} {m.pagamentos === 1 ? "pagamento" : "pagamentos"}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-marinho/60">Nenhum pagamento no período.</p>
          )}
        </section>

        <section className="vidro rounded-3xl p-2 sm:p-3 xl:col-span-2">
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-separate border-spacing-y-1.5">
              <thead className="text-left text-[11px] uppercase tracking-wide text-marinho/50">
                <tr>
                  <th className="px-3 py-1 font-semibold">Vencimento</th>
                  <th className="px-3 py-1 font-semibold">Profissional</th>
                  <th className="px-3 py-1 font-semibold">Status</th>
                  <th className="px-3 py-1 font-semibold text-right">Valor</th>
                  <th className="px-3 py-1 font-semibold">Paga em</th>
                </tr>
              </thead>
              <tbody>
                {dados?.itens.map((i) => (
                  <tr key={i.id} className="bg-white/60 hover:bg-white/90 transition">
                    <td className="px-3 py-2.5 whitespace-nowrap rounded-l-xl">{dia(i.vencimento)}</td>
                    <td className="px-3 py-2.5">
                      <a href={`#/profissionais/${i.profissional_id}`} className="hover:underline">
                        {i.nome}
                      </a>
                      {(i.tipo === "manual" || i.baixa_manual === 1) && (
                        <span className="block text-xs text-marinho/50">
                          {[i.tipo === "manual" && "cobrança manual", i.baixa_manual === 1 && "marcada como paga"].filter(Boolean).join(" · ")}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <SeloStatus status={CORES[i.status]} nome={NOMES[i.status]} />
                    </td>
                    <td className="px-3 py-2.5 text-right font-medium whitespace-nowrap">{reais(i.valor_centavos)}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap rounded-r-xl text-marinho/70">{i.paga_em ? dataRecife(i.paga_em).slice(0, 17) : "—"}</td>
                  </tr>
                ))}
                {dados && dados.itens.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-marinho/60">
                      Nenhuma cobrança no período.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
