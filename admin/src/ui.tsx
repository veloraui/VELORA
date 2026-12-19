import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from "react";

/** Tela centralizada com um cartão de vidro (login e primeiro acesso). */
export function Cartao({ titulo, subtitulo, children }: { titulo: string; subtitulo?: string; children: ReactNode }) {
  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="vidro entrar-suave w-full max-w-md rounded-3xl p-8 sm:p-10">
        <div className="flex flex-col items-center mb-7 text-center">
          <img src="/icone.png" alt="" className="w-16 h-16 rounded-2xl mb-4 shadow-lg shadow-marinho/30" />
          <h1 className="font-titulo text-4xl font-semibold leading-tight">{titulo}</h1>
          <p className="text-sm text-marinho/60 mt-1">{subtitulo ?? "Painel admin Vélora"}</p>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Campo({ rotulo, ...props }: { rotulo: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block mb-4">
      <span className="block text-xs font-semibold uppercase tracking-wide text-marinho/60 mb-1.5">{rotulo}</span>
      <input
        {...props}
        className="w-full rounded-xl border border-white/80 bg-white/70 px-4 py-2.5 outline-none transition placeholder:text-marinho/30 focus:bg-white focus:border-dourado focus:ring-4 focus:ring-amarelo/30"
      />
    </label>
  );
}

export function Botao({ children, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className="w-full rounded-xl bg-gradient-to-br from-marinho to-marinho-claro text-white font-semibold py-3 shadow-lg shadow-marinho/25 transition hover:shadow-xl hover:shadow-marinho/30 hover:-translate-y-px active:translate-y-0 disabled:opacity-50 disabled:hover:translate-y-0"
    >
      {children}
    </button>
  );
}

export function BotaoLink({ children, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button {...props} type="button" className="text-sm font-medium text-dourado-escuro hover:underline underline-offset-4">
      {children}
    </button>
  );
}

export function Erro({ mensagem }: { mensagem: string | null }) {
  if (!mensagem) return null;
  return (
    <p role="alert" className="mb-4 rounded-xl bg-red-50/90 border border-red-200 text-red-800 text-sm px-4 py-2.5">
      {mensagem}
    </p>
  );
}

/** Anel de progresso (0 a 1), como no cartão de destaque da tela inicial. */
export function Anel({ valor, rotulo, tamanho = 112 }: { valor: number; rotulo: string; tamanho?: number }) {
  const r = 42;
  const volta = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: tamanho, height: tamanho }}>
      <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
        <circle cx="50" cy="50" r={r} fill="none" stroke="rgb(255 255 255 / 0.15)" strokeWidth="9" />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke="url(#ouro)"
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray={volta}
          strokeDashoffset={volta * (1 - Math.min(1, Math.max(0, valor)))}
        />
        <defs>
          <linearGradient id="ouro" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#F5C518" />
            <stop offset="100%" stopColor="#C9A227" />
          </linearGradient>
        </defs>
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-semibold">{Math.round(valor * 100)}%</span>
        <span className="text-[10px] uppercase tracking-wider text-white/60">{rotulo}</span>
      </div>
    </div>
  );
}

const CORES_STATUS: Record<string, string> = {
  em_teste: "bg-sky-100 text-sky-800 ring-sky-200",
  ativa: "bg-emerald-100 text-emerald-800 ring-emerald-200",
  em_atraso: "bg-amber-100 text-amber-900 ring-amber-200",
  suspensa: "bg-red-100 text-red-800 ring-red-200",
  cancelada: "bg-slate-200 text-slate-700 ring-slate-300",
};

export function SeloStatus({ status, nome }: { status: string; nome: string }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 whitespace-nowrap ${CORES_STATUS[status] ?? ""}`}>
      {nome}
    </span>
  );
}

/** Janela sobre a tela, para pedir o motivo de uma ação. Fecha com Esc ou clicando fora. */
export function Janela({ titulo, aoFechar, children }: { titulo: string; aoFechar: () => void; children: ReactNode }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-marinho/40 backdrop-blur-sm p-4"
      onMouseDown={(e) => e.target === e.currentTarget && aoFechar()}
      onKeyDown={(e) => e.key === "Escape" && aoFechar()}
    >
      <div role="dialog" aria-modal="true" aria-label={titulo} className="vidro entrar-suave w-full max-w-md rounded-3xl p-6 bg-white/85">
        <h2 className="font-titulo text-3xl font-semibold mb-4">{titulo}</h2>
        {children}
      </div>
    </div>
  );
}

export function AreaTexto({ rotulo, ...props }: { rotulo: string } & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <label className="block mb-4">
      <span className="block text-xs font-semibold uppercase tracking-wide text-marinho/60 mb-1.5">{rotulo}</span>
      <textarea
        {...props}
        className="w-full rounded-xl border border-white/80 bg-white/70 px-4 py-2.5 outline-none transition placeholder:text-marinho/30 focus:bg-white focus:border-dourado focus:ring-4 focus:ring-amarelo/30"
      />
    </label>
  );
}

export function BotaoSecundario({ children, className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex items-center justify-center gap-2 rounded-xl border border-marinho/15 bg-white/70 px-4 py-2 text-sm font-medium transition hover:bg-white disabled:opacity-50 ${className}`}
    >
      {children}
    </button>
  );
}
