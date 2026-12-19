import { defineConfig } from "vitest/config";

// Testes rodam sem o plugin da Cloudflare (só funções puras de cripto).
export default defineConfig({ test: { include: ["tests/**/*.test.ts"] } });
