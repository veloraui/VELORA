import { createPortal } from "react-dom";
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from "react";

/** Tela centralizada com um cartão de vidro (entrar, cadastro, senha). */
export function Cartao({ titulo, subtitulo, children }: { titulo: string; subtitulo?: ReactNode; children: ReactNode }) {
  return (
    <div className="min-h-screen flex items-center justify-center p-4 py-10">
      <div className="vidro entrar-suave w-full max-w-md rounded-3xl p-8 sm:p-10">
        <div className="flex flex-col items-center mb-7 text-center">
          <img src="/icone.png" alt="Vélora" className="w-16 h-16 rounded-2xl mb-4 shadow-lg shadow-marinho/30" />
          <h1 className="font-titulo text-4xl font-semibold leading-tight">{titulo}</h1>
          {subtitulo && <p className="text-sm text-marinho/60 mt-1">{subtitulo}</p>}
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
  // Vai direto no <body>: dentro de um cartão com animação, o "fixed" ficaria preso ao cartão.
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-marinho/40 backdrop-blur-sm p-4"
      onMouseDown={(e) => e.target === e.currentTarget && aoFechar()}
      onKeyDown={(e) => e.key === "Escape" && aoFechar()}
    >
      <div role="dialog" aria-modal="true" aria-label={titulo} className="vidro entrar-suave w-full max-w-md rounded-3xl p-6 bg-white/85">
        <h2 className="font-titulo text-3xl font-semibold mb-4">{titulo}</h2>
        {children}
      </div>
    </div>,
    document.body,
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

export function Aviso({ children, tom = "amarelo" }: { children: ReactNode; tom?: "amarelo" | "vermelho" | "verde" | "neutro" }) {
  const cores = {
    amarelo: "bg-amarelo/20 border-amarelo/60",
    vermelho: "bg-red-50/90 border-red-200 text-red-900",
    verde: "bg-emerald-50/90 border-emerald-200 text-emerald-900",
    neutro: "bg-white/70 border-slate-200",
  }[tom];
  return <div className={`rounded-2xl border px-4 py-3 text-sm ${cores}`}>{children}</div>;
}

/** Botão branco "Entrar com Google", no padrão visual do Google. */
export function BotaoGoogle({ texto = "Entrar com Google" }: { texto?: string }) {
  return (
    <a
      href="/api/google/entrar"
      className="w-full flex items-center justify-center gap-3 rounded-xl border border-marinho/15 bg-white py-3 font-semibold shadow-sm transition hover:shadow-md hover:-translate-y-px"
    >
      <svg viewBox="0 0 48 48" className="w-5 h-5" aria-hidden="true">
        <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
        <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
        <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
        <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
      </svg>
      {texto}
    </a>
  );
}

export function Separador({ texto }: { texto: string }) {
  return (
    <div className="flex items-center gap-3 my-5 text-xs uppercase tracking-wider text-marinho/40">
      <span className="h-px flex-1 bg-marinho/15" />
      {texto}
      <span className="h-px flex-1 bg-marinho/15" />
    </div>
  );
}

export function Caixa({ marcado, aoMudar, children }: { marcado: boolean; aoMudar: (v: boolean) => void; children: ReactNode }) {
  return (
    <label className="flex items-start gap-3 mb-5 text-sm text-marinho/80 cursor-pointer">
      <input
        type="checkbox"
        checked={marcado}
        onChange={(e) => aoMudar(e.target.checked)}
        className="mt-0.5 w-4 h-4 rounded accent-marinho shrink-0"
      />
      <span>{children}</span>
    </label>
  );
}
