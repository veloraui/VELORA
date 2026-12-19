import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { api, dataRecife, ErroApi } from "../api";

type Item = {
  id: number;
  para: string;
  assunto: string;
  modo: "simulado" | "resend";
  status: "enviado" | "falhou";
  erro: string | null;
  criado_em: string;
  profissional_id: string | null;
  profissional: string | null;
};
type Resposta = { itens: Item[]; total: number; pagina: number; porPagina: number; modo: "simulado" | "resend" };

export function Emails({ aoExpirar }: { aoExpirar: () => void }) {
  const [pagina, setPagina] = useState(1);
  const [dados, setDados] = useState<Resposta | null>(null);
  const [aberto, setAberto] = useState<{ id: number; html: string } | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    api<Resposta>(`/emails?pagina=${pagina}`)
      .then(setDados)
      .catch((e) => (e instanceof ErroApi && e.status === 401 ? aoExpirar() : setErro(e.message)));
  }, [pagina, aoExpirar]);

  async function abrir(id: number) {
    const r = await api<{ html: string }>(`/emails/${id}`).catch(() => null);
    if (r) setAberto({ id, html: r.html });
  }

  const paginas = dados ? Math.max(1, Math.ceil(dados.total / dados.porPagina)) : 1;

  return (
    <div className="entrar-suave">
      <div className="mb-6">
        <h1 className="font-titulo text-4xl sm:text-5xl font-semibold leading-tight">E-mails</h1>
        <p className="text-marinho/60">
          {dados?.modo === "simulado"
            ? "Modo de teste: os e-mails não saem do computador, ficam só aqui para você conferir."
            : "E-mails enviados às profissionais pelo Resend."}
        </p>
      </div>
      <div className="grid gap-5 xl:grid-cols-[1fr_minmax(0,36rem)]">
        <section className="vidro rounded-3xl p-2 sm:p-3 h-fit">
          {erro && <p className="text-red-800 text-sm m-3">{erro}</p>}
          <ul className="space-y-1.5">
            {dados?.itens.map((e) => (
              <li key={e.id}>
                <button
                  onClick={() => abrir(e.id)}
                  className={`w-full text-left rounded-xl px-4 py-3 transition ${aberto?.id === e.id ? "bg-white" : "bg-white/60 hover:bg-white/90"}`}
                >
                  <div className="flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${e.status === "falhou" ? "bg-red-500" : "bg-emerald-500"}`} />
                    <span className="font-medium truncate flex-1">{e.assunto}</span>
                    <span className="text-[11px] text-marinho/50 whitespace-nowrap">{dataRecife(e.criado_em).slice(0, 17)}</span>
                  </div>
                  <p className="text-xs text-marinho/55 truncate pl-4">
                    Para {e.profissional ?? e.para} · {e.para}
                    {e.erro && <span className="text-red-700"> · {e.erro}</span>}
                  </p>
                </button>
              </li>
            ))}
            {dados && dados.itens.length === 0 && <li className="py-8 text-center text-marinho/60">Nenhum e-mail ainda.</li>}
          </ul>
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
        {aberto && (
          <section className="vidro rounded-3xl p-3 h-fit xl:sticky xl:top-6">
            <div className="flex justify-end mb-2">
              <button aria-label="Fechar e-mail" onClick={() => setAberto(null)} className="rounded-full bg-white/70 p-1.5">
                <X className="w-4 h-4" />
              </button>
            </div>
            {/* sandbox vazio: o HTML do e-mail não roda scripts nem abre nada. */}
            <iframe title="E-mail" sandbox="" srcDoc={aberto.html} className="w-full h-[640px] rounded-2xl bg-white" />
          </section>
        )}
      </div>
    </div>
  );
}
