import { useCallback, useEffect, useState } from "react";
import { api, type Estado } from "./api";
import { Login } from "./telas/Login";
import { PrimeiroAcesso } from "./telas/PrimeiroAcesso";
import { Painel } from "./telas/Painel";

export function App() {
  const [estado, setEstado] = useState<Estado | null>(null);
  const [falha, setFalha] = useState<string | null>(null);

  const carregar = useCallback(() => {
    api<Estado>("/estado")
      .then((e) => {
        setEstado(e);
        setFalha(null);
      })
      .catch((e: Error) => setFalha(e.message));
  }, []);

  useEffect(carregar, [carregar]);

  if (falha) return <p className="p-8 text-center">{falha}</p>;
  if (!estado) return <p className="p-8 text-center text-marinho/60">Carregando…</p>;

  const faixaLocal =
    estado.ambiente === "local" ? (
      <div className="bg-amarelo text-marinho text-xs text-center py-1 font-medium">
        Modo de teste local: o Cloudflare Access está desligado.
      </div>
    ) : null;

  return (
    <>
      {faixaLocal}
      {!estado.configurada ? (
        <PrimeiroAcesso aoConcluir={carregar} />
      ) : !estado.logado ? (
        <Login aoEntrar={carregar} />
      ) : (
        <Painel aoSair={carregar} />
      )}
    </>
  );
}
