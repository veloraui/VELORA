export class ErroApi extends Error {
  constructor(
    mensagem: string,
    public status: number,
  ) {
    super(mensagem);
  }
}

export async function api<T>(caminho: string, opcoes: { metodo?: "GET" | "POST"; corpo?: unknown } = {}): Promise<T> {
  const resp = await fetch(`/api${caminho}`, {
    method: opcoes.metodo ?? (opcoes.corpo ? "POST" : "GET"),
    headers: opcoes.corpo ? { "Content-Type": "application/json" } : undefined,
    body: opcoes.corpo ? JSON.stringify(opcoes.corpo) : undefined,
    credentials: "same-origin",
  });
  const dados = (await resp.json().catch(() => ({}))) as { erro?: string };
  if (!resp.ok) throw new ErroApi(dados.erro ?? "Algo deu errado. Tente de novo.", resp.status);
  return dados as T;
}

export type Estado = { configurada: boolean; logado: boolean; ambiente: "local" | "producao" };

export type ItemAuditoria = {
  id: number;
  quando: string;
  email: string | null;
  acao: string;
  profissional_id: string | null;
  antes: string | null;
  depois: string | null;
  motivo: string | null;
  ip: string | null;
  aparelho: string | null;
};

const formatoData = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Recife",
  dateStyle: "short",
  timeStyle: "medium",
});

export const dataRecife = (iso: string) => formatoData.format(new Date(iso));
