import { describe, expect, it } from "vitest";
import {
  cifrar,
  codigoTotp,
  conferirSenha,
  conferirTotp,
  deBase32,
  decifrar,
  gerarCodigosRecuperacao,
  gerarHashSenha,
  normalizarCodigoRecuperacao,
  paraBase32,
  passoAtual,
  problemaNaSenha,
} from "../worker/lib/cripto";

// Segredo do exemplo oficial da RFC 6238 ("12345678901234567890" em ASCII).
const SEGREDO_RFC = paraBase32(new TextEncoder().encode("12345678901234567890"));

describe("TOTP", () => {
  it("bate com os vetores de teste da RFC 6238 (SHA-1, 6 dígitos)", async () => {
    // Os vetores da RFC têm 8 dígitos; os 6 finais são o código de 6 dígitos.
    const casos: [number, string][] = [
      [59, "287082"],
      [1111111109, "081804"],
      [1111111111, "050471"],
      [1234567890, "005924"],
      [2000000000, "279037"],
    ];
    for (const [t, esperado] of casos) {
      expect(await codigoTotp(SEGREDO_RFC, Math.floor(t / 30))).toBe(esperado);
    }
  });

  it("aceita 30 s de diferença no relógio e recusa mais que isso", async () => {
    const agora = 1_800_000_000_000;
    const p = passoAtual(agora);
    expect(await conferirTotp(SEGREDO_RFC, await codigoTotp(SEGREDO_RFC, p - 1), 0, agora)).toBe(p - 1);
    expect(await conferirTotp(SEGREDO_RFC, await codigoTotp(SEGREDO_RFC, p + 1), 0, agora)).toBe(p + 1);
    expect(await conferirTotp(SEGREDO_RFC, await codigoTotp(SEGREDO_RFC, p - 2), 0, agora)).toBeNull();
  });

  it("não aceita o mesmo código duas vezes", async () => {
    const agora = 1_800_000_000_000;
    const p = passoAtual(agora);
    const codigo = await codigoTotp(SEGREDO_RFC, p);
    expect(await conferirTotp(SEGREDO_RFC, codigo, p, agora)).toBeNull();
  });

  it("base32 vai e volta", () => {
    const bytes = crypto.getRandomValues(new Uint8Array(20));
    expect(deBase32(paraBase32(bytes))).toEqual(bytes);
  });
});

describe("senha", () => {
  it("confere a senha certa e recusa a errada", async () => {
    const hash = await gerarHashSenha("Senha-Forte-123");
    expect(hash.startsWith("pbkdf2-sha256$100000$")).toBe(true);
    expect(await conferirSenha("Senha-Forte-123", hash)).toBe(true);
    expect(await conferirSenha("Senha-Forte-124", hash)).toBe(false);
  });

  it("exige senha forte", () => {
    expect(problemaNaSenha("curta1A!")).not.toBeNull();
    expect(problemaNaSenha("somenteletrasminusculas")).not.toBeNull();
    expect(problemaNaSenha("Velora-Admin-2026")).toBeNull();
  });
});

describe("cifra do segredo do 2FA", () => {
  const chave = "10o0TbD+KIFYbWb6qbxFdaF7NhGzgEWbf5DZ5fG1KXM=";
  it("cifra e decifra", async () => {
    const c = await cifrar("SEGREDO", chave);
    expect(c).not.toContain("SEGREDO");
    expect(await decifrar(c, chave)).toBe("SEGREDO");
  });
  it("recusa chave de tamanho errado", async () => {
    await expect(cifrar("x", "YWJj")).rejects.toThrow();
  });
});

describe("códigos de recuperação", () => {
  it("gera 10 códigos diferentes no formato XXXXX-XXXXX", () => {
    const cods = gerarCodigosRecuperacao();
    expect(cods).toHaveLength(10);
    expect(new Set(cods).size).toBe(10);
    for (const c of cods) expect(c).toMatch(/^[0-9A-HJKMNP-TV-Z]{5}-[0-9A-HJKMNP-TV-Z]{5}$/);
  });
  it("perdoa minúsculas, espaços e O/I/L", () => {
    expect(normalizarCodigoRecuperacao("ab1o0-il xyz")).toBe("AB100" + "11XYZ");
  });
});
