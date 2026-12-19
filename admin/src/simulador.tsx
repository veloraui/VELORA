import { useEffect, useState } from "react";
import { FastForward, Play } from "lucide-react";
import { api, dia, ErroApi } from "./api";
import { somarDias } from "../worker/lib/regras";

// Simulador de dias (só no computador): roda as automações diárias como se fosse outro dia,
// para testar teste grátis, cobrança, atraso e suspensão sem esperar.

const CHAVE = "dia-simulado";
const EVENTO = "dia-simulado-mudou";

export type Regras = {
  preco_centavos: number;
  dias_teste: number;
  dias_carencia: number;
  dias_antecedencia: number;
  dias_suspensa_ate_cancelar: number;
  dias_retencao: number;
};
export type Config = { pagamentos: "simulado" | "mercadopago"; emails: "simulado" | "resend"; simulador: boolean; hoje: string; regras: Regras };

export function lerDiaSimulado(hojeReal: string): string {
  const d = localStorage.getItem(CHAVE);
  return d && d > hojeReal ? d : hojeReal;
}

export function useDiaSimulado(config: Config | null): string | null {
  const [d, setD] = useState<string | null>(null);
  useEffect(() => {
    if (!config?.simulador) return setD(null);
    const atualizar = () => setD(lerDiaSimulado(config.hoje));
    atualizar();
    window.addEventListener(EVENTO, atualizar);
    return () => window.removeEventListener(EVENTO, atualizar);
  }, [config]);
  return d;
}

function gravarDia(d: string) {
  localStorage.setItem(CHAVE, d);
  window.dispatchEvent(new Event(EVENTO));
}

type Resumo = {
  dia: string;
  pagamentosConferidos: number;
  emAtraso: number;
  suspensas: number;
  canceladas: number;
  excluidas: number;
  cobrancasGeradas: number;
  cobrancasExpiradas: number;
  emails: number;
  erros: string[];
};

export function CartaoSimulador({ config, aoExpirar }: { config: Config; aoExpirar: () => void }) {
  const diaAtual = useDiaSimulado(config) ?? config.hoje;
  const [resumo, setResumo] = useState<Resumo | null>(null);
  const [rodando, setRodando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function rodar(alvo: string) {
    setRodando(true);
    setErro(null);
    try {
      // Roda dia a dia até o alvo, como o cron faria, para nenhum aviso ser pulado.
      let d = diaAtual < alvo ? somarDias(diaAtual, 1) : alvo;
      let ultimo: Resumo | null = null;
      const total: Resumo = { dia: alvo, pagamentosConferidos: 0, emAtraso: 0, suspensas: 0, canceladas: 0, excluidas: 0, cobrancasGeradas: 0, cobrancasExpiradas: 0, emails: 0, erros: [] };
      for (let i = 0; i < 400; i++) {
        ultimo = await api<Resumo>("/simulador/rodar", { corpo: { dia: d } });
        for (const k of ["emAtraso", "suspensas", "canceladas", "excluidas", "cobrancasGeradas", "cobrancasExpiradas", "emails"] as const) total[k] += ultimo[k];
        total.erros.push(...ultimo.erros);
        gravarDia(d);
        if (d >= alvo) break;
        d = somarDias(d, 1);
      }
      setResumo(ultimo ? total : null);
    } catch (e) {
      if (e instanceof ErroApi && e.status === 401) return aoExpirar();
      setErro((e as Error).message);
    } finally {
      setRodando(false);
    }
  }

  const [destino, setDestino] = useState("");
  const itens = resumo
    ? [
        ["Pix gerados", resumo.cobrancasGeradas],
        ["E-mails", resumo.emails],
        ["Em atraso", resumo.emAtraso],
        ["Suspensas", resumo.suspensas],
        ["Canceladas", resumo.canceladas],
        ["Excluídas de vez", resumo.excluidas],
        ["Pix expirados", resumo.cobrancasExpiradas],
      ]
    : [];

  return (
    <section className="rounded-3xl p-5 border-2 border-dashed border-amarelo/70 bg-amarelo/10 mb-5">
      <div className="flex flex-wrap items-center gap-3 mb-3">
        <div className="mr-auto">
          <h3 className="font-semibold">Simulador de dias</h3>
          <p className="text-xs text-marinho/60">
            Só no computador. Roda as automações diárias (8h de Recife) como se fosse outro dia. Pix e e-mails são de mentira.
          </p>
        </div>
        <span className="rounded-full bg-white/80 px-3 py-1 text-sm">
          Dia simulado: <strong>{dia(diaAtual)}</strong>
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          disabled={rodando}
          onClick={() => rodar(diaAtual)}
          className="inline-flex items-center gap-2 rounded-xl bg-white/80 px-4 py-2 text-sm font-medium hover:bg-white disabled:opacity-50"
        >
          <Play className="w-4 h-4" /> Rodar este dia
        </button>
        <button
          disabled={rodando}
          onClick={() => rodar(somarDias(diaAtual, 1))}
          className="inline-flex items-center gap-2 rounded-xl bg-marinho text-white px-4 py-2 text-sm font-semibold hover:bg-marinho/90 disabled:opacity-50"
        >
          <FastForward className="w-4 h-4" /> Avançar 1 dia
        </button>
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (destino) rodar(destino);
          }}
        >
          <input
            type="date"
            min={diaAtual}
            value={destino}
            onChange={(e) => setDestino(e.target.value)}
            className="rounded-xl bg-white/80 px-3 py-2 text-sm outline-none"
            aria-label="Avançar até o dia"
          />
          <button disabled={rodando || !destino} className="rounded-xl bg-white/80 px-4 py-2 text-sm font-medium hover:bg-white disabled:opacity-50">
            Avançar até
          </button>
        </form>
        {rodando && <span className="text-sm text-marinho/60">Rodando…</span>}
      </div>
      {erro && <p className="mt-3 text-sm text-red-800">{erro}</p>}
      {resumo && (
        <div className="mt-3 flex flex-wrap gap-2 text-sm">
          {itens.map(([rotulo, n]) => (
            <span key={rotulo} className={`rounded-full px-3 py-1 ${Number(n) > 0 ? "bg-white font-medium" : "bg-white/50 text-marinho/50"}`}>
              {rotulo}: {n}
            </span>
          ))}
          {resumo.erros.map((e) => (
            <span key={e} className="rounded-full px-3 py-1 bg-red-50 text-red-800">
              {e}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
