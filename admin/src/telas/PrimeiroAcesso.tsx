import { useEffect, useState, type FormEvent } from "react";
import QRCode from "qrcode";
import { api } from "../api";
import { Botao, Campo, Cartao, Erro } from "../ui";

type Etapa = "senha" | "2fa" | "codigos";

export function PrimeiroAcesso({ aoConcluir }: { aoConcluir: () => void }) {
  const [etapa, setEtapa] = useState<Etapa>("senha");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [senha2, setSenha2] = useState("");
  const [segredo, setSegredo] = useState("");
  const [qr, setQr] = useState("");
  const [codigo, setCodigo] = useState("");
  const [codigos, setCodigos] = useState<string[]>([]);
  const [anotou, setAnotou] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviarSenha(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    if (senha !== senha2) return setErro("As duas senhas não são iguais.");
    setEnviando(true);
    try {
      const r = await api<{ segredo: string; otpauth: string }>("/primeiro-acesso/iniciar", {
        corpo: { email, senha },
      });
      setSegredo(r.segredo);
      setQr(await QRCode.toDataURL(r.otpauth, { margin: 1, width: 220, color: { dark: "#0B1F3A" } }));
      setEtapa("2fa");
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  async function confirmar2fa(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    setEnviando(true);
    try {
      const r = await api<{ codigosRecuperacao: string[] }>("/primeiro-acesso/confirmar", { corpo: { codigo } });
      setCodigos(r.codigosRecuperacao);
      setEtapa("codigos");
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  useEffect(() => setErro(null), [etapa]);

  if (etapa === "senha") {
    return (
      <Cartao titulo="Primeiro acesso">
        <p className="text-sm text-marinho/70 mb-5">
          Crie o login único dos sócios. Use o e-mail da empresa e uma senha forte, com pelo menos 12 caracteres.
        </p>
        <form onSubmit={enviarSenha}>
          <Erro mensagem={erro} />
          <Campo rotulo="E-mail da empresa" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <Campo rotulo="Senha" type="password" autoComplete="new-password" required minLength={12} value={senha} onChange={(e) => setSenha(e.target.value)} />
          <Campo rotulo="Repita a senha" type="password" autoComplete="new-password" required value={senha2} onChange={(e) => setSenha2(e.target.value)} />
          <Botao disabled={enviando}>{enviando ? "Salvando…" : "Continuar"}</Botao>
        </form>
      </Cartao>
    );
  }

  if (etapa === "2fa") {
    return (
      <Cartao titulo="Ative o 2FA">
        <ol className="text-sm text-marinho/80 mb-4 list-decimal pl-5 space-y-1">
          <li>Abra um app autenticador no celular (Google Authenticator, Microsoft Authenticator, 1Password…).</li>
          <li>Leia o QR Code abaixo. Cada sócio pode ler no próprio celular.</li>
          <li>Digite o código de 6 dígitos que aparecer.</li>
        </ol>
        {qr && <img src={qr} alt="QR Code do 2FA" className="mx-auto mb-3 w-[220px] h-[220px] rounded-2xl bg-white p-2 shadow-md" />}
        <p className="text-xs text-center text-marinho/60 mb-5">
          Sem câmera? Digite esta chave no app:
          <br />
          <code className="font-mono text-marinho break-all select-all">{segredo.match(/.{1,4}/g)?.join(" ")}</code>
        </p>
        <form onSubmit={confirmar2fa}>
          <Erro mensagem={erro} />
          <Campo rotulo="Código de 6 dígitos" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" required value={codigo} onChange={(e) => setCodigo(e.target.value)} />
          <Botao disabled={enviando}>{enviando ? "Conferindo…" : "Ativar 2FA"}</Botao>
        </form>
      </Cartao>
    );
  }

  return (
    <Cartao titulo="Códigos de recuperação">
      <p className="text-sm text-marinho/80 mb-4">
        Guarde estes 10 códigos num lugar seguro (por exemplo, no gerenciador de senhas). Cada um entra uma vez só, se o
        celular com o 2FA se perder. <strong>Eles não aparecem de novo.</strong>
      </p>
      <ul className="grid grid-cols-2 gap-2 font-mono text-center mb-4 select-all">
        {codigos.map((c) => (
          <li key={c} className="rounded-xl bg-white/70 border border-white py-2 tracking-wider">
            {c}
          </li>
        ))}
      </ul>
      <button
        type="button"
        className="w-full mb-4 text-sm font-medium rounded-xl border border-marinho/15 bg-white/60 py-2.5 hover:bg-white"
        onClick={() => navigator.clipboard?.writeText(codigos.join("\n"))}
      >
        Copiar os códigos
      </button>
      <label className="flex items-center gap-2 text-sm mb-4">
        <input type="checkbox" checked={anotou} onChange={(e) => setAnotou(e.target.checked)} />
        Já guardei os códigos
      </label>
      <Botao disabled={!anotou} onClick={aoConcluir}>
        Entrar no painel
      </Botao>
    </Cartao>
  );
}
