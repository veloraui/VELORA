// Funções de segurança com a Web Crypto nativa do Workers (sem bibliotecas externas).

type Bytes = Uint8Array<ArrayBuffer>;

const enc = new TextEncoder();

export function bytesAleatorios(n: number): Bytes {
  return crypto.getRandomValues(new Uint8Array(n));
}

export function paraBase64(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

export function deBase64(texto: string): Bytes {
  const s = atob(texto);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

export function paraBase64Url(bytes: Uint8Array): string {
  return paraBase64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function sha256Hex(texto: string): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(texto)));
  return [...h].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Compara sem vazar, pelo tempo de resposta, onde aparece a primeira diferença. */
export function iguaisTempoConstante(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let dif = 0;
  for (let i = 0; i < a.length; i++) dif |= a[i] ^ b[i];
  return dif === 0;
}

// ---------- Senha (PBKDF2-SHA256) ----------

// 100.000 é o máximo de iterações que o Workers aceita para PBKDF2.
const ITERACOES = 100_000;

async function derivar(senha: string, sal: Bytes, iteracoes: number): Promise<Bytes> {
  const chave = await crypto.subtle.importKey("raw", enc.encode(senha), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: sal, iterations: iteracoes },
    chave,
    256,
  );
  return new Uint8Array(bits);
}

export async function gerarHashSenha(senha: string): Promise<string> {
  const sal = bytesAleatorios(16);
  const hash = await derivar(senha, sal, ITERACOES);
  return `pbkdf2-sha256$${ITERACOES}$${paraBase64(sal)}$${paraBase64(hash)}`;
}

export async function conferirSenha(senha: string, guardado: string): Promise<boolean> {
  const [alg, iter, sal, hash] = guardado.split("$");
  if (alg !== "pbkdf2-sha256" || !iter || !sal || !hash) return false;
  const calculado = await derivar(senha, deBase64(sal), Number(iter));
  return iguaisTempoConstante(calculado, deBase64(hash));
}

/** Regras mínimas de senha forte. Devolve a mensagem de erro, ou null se estiver boa. */
export function problemaNaSenha(senha: string): string | null {
  if (senha.length < 12) return "A senha precisa ter pelo menos 12 caracteres.";
  if (senha.length > 200) return "A senha pode ter no máximo 200 caracteres.";
  const tipos = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((r) => r.test(senha)).length;
  if (tipos < 3) return "Use pelo menos 3 destes: letra minúscula, letra maiúscula, número e símbolo.";
  return null;
}

// ---------- 2FA (TOTP, RFC 6238) ----------

const ALFABETO_B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function paraBase32(bytes: Uint8Array): string {
  let bits = 0;
  let valor = 0;
  let out = "";
  for (const b of bytes) {
    valor = ((valor << 8) | b) & 0xffff;
    bits += 8;
    while (bits >= 5) {
      out += ALFABETO_B32[(valor >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALFABETO_B32[(valor << (5 - bits)) & 31];
  return out;
}

export function deBase32(texto: string): Bytes {
  const limpo = texto.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0;
  let valor = 0;
  const out: number[] = [];
  for (const ch of limpo) {
    valor = ((valor << 5) | ALFABETO_B32.indexOf(ch)) & 0xffff;
    bits += 5;
    if (bits >= 8) {
      out.push((valor >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

export const PASSO_TOTP = 30;

export function passoAtual(agoraMs = Date.now()): number {
  return Math.floor(agoraMs / 1000 / PASSO_TOTP);
}

export async function codigoTotp(segredoBase32: string, passo: number): Promise<string> {
  const chave = await crypto.subtle.importKey(
    "raw",
    deBase32(segredoBase32),
    { name: "HMAC", hash: "SHA-1" },
    false,
    ["sign"],
  );
  const contador = new Uint8Array(8);
  new DataView(contador.buffer).setBigUint64(0, BigInt(passo));
  const h = new Uint8Array(await crypto.subtle.sign("HMAC", chave, contador));
  const o = h[h.length - 1] & 0x0f;
  const num = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(num % 1_000_000).padStart(6, "0");
}

/**
 * Confere o código aceitando 1 passo de diferença no relógio (30 s para cada lado).
 * Devolve o passo usado, para impedir que o mesmo código seja usado duas vezes.
 */
export async function conferirTotp(
  segredoBase32: string,
  codigo: string,
  ultimoPassoUsado: number,
  agoraMs = Date.now(),
): Promise<number | null> {
  const limpo = codigo.replace(/\s/g, "");
  if (!/^\d{6}$/.test(limpo)) return null;
  const atual = passoAtual(agoraMs);
  for (const p of [atual - 1, atual, atual + 1]) {
    if (p <= ultimoPassoUsado) continue;
    const esperado = await codigoTotp(segredoBase32, p);
    if (iguaisTempoConstante(enc.encode(esperado), enc.encode(limpo))) return p;
  }
  return null;
}

export function novoSegredoTotp(): string {
  return paraBase32(bytesAleatorios(20));
}

export function linkOtpauth(segredo: string, email: string): string {
  const emissor = "Vélora Admin";
  const rotulo = encodeURIComponent(`${emissor}:${email}`);
  return `otpauth://totp/${rotulo}?secret=${segredo}&issuer=${encodeURIComponent(emissor)}&algorithm=SHA1&digits=6&period=30`;
}

// ---------- Cifra do segredo do 2FA (AES-GCM) ----------

async function chaveAes(chaveBase64: string): Promise<CryptoKey> {
  const bruta = deBase64(chaveBase64 ?? "");
  if (bruta.length !== 32) throw new Error("CHAVE_CRIPTO precisa ter 32 bytes em base64");
  return crypto.subtle.importKey("raw", bruta, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function cifrar(texto: string, chaveBase64: string): Promise<string> {
  const iv = bytesAleatorios(12);
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await chaveAes(chaveBase64), enc.encode(texto));
  return `${paraBase64(iv)}:${paraBase64(new Uint8Array(ct))}`;
}

export async function decifrar(cifrado: string, chaveBase64: string): Promise<string> {
  const [iv, ct] = cifrado.split(":");
  const claro = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: deBase64(iv) },
    await chaveAes(chaveBase64),
    deBase64(ct),
  );
  return new TextDecoder().decode(claro);
}

// ---------- Códigos de recuperação ----------

// Alfabeto Crockford: 32 símbolos (cada byte % 32 é uniforme) e sem I, L, O e U.
// Na hora de conferir, O vira 0 e I/L viram 1, para perdoar confusões de digitação.
const ALFABETO_REC = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

export function normalizarCodigoRecuperacao(codigo: string): string {
  return codigo
    .toUpperCase()
    .replace(/O/g, "0")
    .replace(/[IL]/g, "1")
    .replace(/[^0-9A-Z]/g, "");
}

export function gerarCodigosRecuperacao(qtd = 10): string[] {
  const codigos: string[] = [];
  for (let i = 0; i < qtd; i++) {
    const s = [...bytesAleatorios(10)].map((x) => ALFABETO_REC[x % 32]).join("");
    codigos.push(`${s.slice(0, 5)}-${s.slice(5)}`);
  }
  return codigos;
}

// ---------- Hash do CPF (regra de um teste por CPF) ----------

/**
 * HMAC-SHA256 do CPF com a CHAVE_CRIPTO. Um SHA-256 simples seria fácil de reverter
 * (há só 1 bilhão de CPFs possíveis); com a chave secreta, o hash sozinho não revela o CPF.
 * Atenção: trocar a CHAVE_CRIPTO faz o sistema "esquecer" quem já usou o teste.
 */
export async function hashCpf(cpf: string, chaveBase64: string): Promise<string> {
  const chave = await crypto.subtle.importKey("raw", deBase64(chaveBase64), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
  const h = new Uint8Array(await crypto.subtle.sign("HMAC", chave, enc.encode(`cpf:${cpf}`)));
  return [...h].map((b) => b.toString(16).padStart(2, "0")).join("");
}
