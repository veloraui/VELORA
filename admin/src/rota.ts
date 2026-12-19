import { useEffect, useState } from "react";

// Navegação simples pelo endereço depois do #, para o botão Voltar e o recarregar funcionarem.
// Exemplos: #/inicio, #/profissionais, #/profissionais/novo, #/profissionais/<id>, #/auditoria

export function useRota(): string[] {
  const ler = () => (window.location.hash.replace(/^#\/?/, "") || "inicio").split("/").map(decodeURIComponent);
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
