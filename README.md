# VELORA
•  Plataforma completa da Velora para gestão de agendamentos, processamento de pagamentos e captação de leads de clientes.

## Pastas

- [`admin/`](admin/README.md): painel admin (Workers + Hono + D1 + React), com o passo a passo para testar no computador
- [`app/`](app/README.md): app da profissional, no mesmo banco do admin
- [`docs/`](docs/decisoes.md): decisões e planos
- [`brand/`](brand/README.md): identidade visual

## Publicação

O GitHub publica o admin e o app na Cloudflare sozinho, a cada mudança que entra na `main`
(arquivo [`.github/workflows/publicar.yml`](.github/workflows/publicar.yml)): roda os testes,
atualiza o banco D1 `velora-admin` e envia os dois Workers. Também dá para rodar à mão em
**Actions → Publicar → Run workflow**.

Precisa do segredo `CLOUDFLARE_API_TOKEN` em **Settings → Secrets and variables → Actions**.

Os Workers não têm endereço `*.workers.dev`: só respondem pelos domínios `admin.`, `app.` e
`*.veloraui.com.br`, depois que forem ligados.
