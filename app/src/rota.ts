import { useEffect, useState } from "react";

// Navegação simples pelo endereço depois do #, para o botão Voltar e o recarregar funcionarem.
// Exemplos: #/entrar, #/cadastro, #/inicio, #/assinatura, #/dados, #/redefinir/<token>

export function useRota(): string[] {
  const ler = () => (window.location.hash.replace(/^#\/?/, "") || "").split("/").map(decodeURIComponent);
  const [partes, setPartes] = useState(ler);
  useEffect(() => {
    const mudou = () => {
      setPartes(ler());
      window.scrollTo({ top: 0 });
    };
    window.addEventListener("hashchange", mudou);
    return () => window.removeEventListener("hashchange", mudou);
  }, []);
  return partes;
}

export const ir = (caminho: string) => {
  window.location.hash = `#/${caminho}`;
};
