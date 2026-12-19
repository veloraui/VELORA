import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";

export function Cartao({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-sm border border-marinho/10 p-8">
        <div className="flex flex-col items-center mb-6">
          <img src="/icone.png" alt="" className="w-14 h-14 rounded-xl mb-3" />
          <h1 className="font-titulo text-3xl font-semibold">{titulo}</h1>
          <p className="text-sm text-marinho/60">Painel admin Vélora</p>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Campo({ rotulo, ...props }: { rotulo: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block mb-4">
      <span className="block text-sm font-medium mb-1">{rotulo}</span>
      <input
        {...props}
        className="w-full rounded-lg border border-marinho/20 px-3 py-2 outline-none focus:border-marinho focus:ring-2 focus:ring-amarelo/60"
      />
    </label>
  );
}

export function Botao({ children, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className="w-full rounded-lg bg-marinho text-white font-semibold py-2.5 hover:bg-marinho/90 disabled:opacity-60"
    >
      {children}
    </button>
  );
}

export function BotaoLink({ children, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button {...props} type="button" className="text-sm text-dourado-escuro underline underline-offset-2 bg-white">
      {children}
    </button>
  );
}

export function Erro({ mensagem }: { mensagem: string | null }) {
  if (!mensagem) return null;
  return (
    <p role="alert" className="mb-4 rounded-lg bg-red-50 text-red-800 text-sm px-3 py-2">
      {mensagem}
    </p>
  );
}
