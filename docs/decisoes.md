# Vélora · Decisões do projeto

Registro das decisões de produto, negócio e infraestrutura. Atualizado em 19/12/2026.
Fase atual: **planejamento** (nenhuma programação iniciada).

## 1. O produto

SaaS **multi-tenant** de gestão para profissionais de beleza (cabeleireiras, cabeleireiros,
nail designers e outros). Cada profissional aluga o app, que fica com a marca dela.

| Nível | Quem é | O que faz |
|---|---|---|
| Admin geral | Os sócios do Vélora | Cadastram profissionais, cobram mensalidades, acompanham o negócio |
| Profissional | Cliente do Vélora | Agenda, clientes, contatos, pesquisas de satisfação, Pix, personalização |
| Cliente final | Cliente da profissional | Agenda horário, paga via Pix, responde à pesquisa |

## 2. Infraestrutura

| Item | Decisão |
|---|---|
| Código | GitHub `veloraui/velora` |
| Hospedagem | Cloudflare |
| Domínio | `veloraui.com.br` (Registro.br, DNS na Cloudflare) |
| Formato do app | PWA, instalável no celular sem loja de apps |

### Endereços

| Endereço | Para quem |
|---|---|
| `veloraui.com.br` | Site público de apresentação e vendas |
| `app.veloraui.com.br` | App das profissionais |
| `admin.veloraui.com.br` | Painel admin, protegido também pelo Cloudflare Access |
| `<slug>.veloraui.com.br` | Página de agendamento de cada profissional |

### Stack proposta (a confirmar no início da programação)

| Camada | Tecnologia |
|---|---|
| Front-end | React + TypeScript + Tailwind, como PWA |
| Back-end | Cloudflare Workers + Hono |
| Banco de dados | Cloudflare D1 |
| Arquivos (logos, fotos) | Cloudflare R2 |
| Tarefas agendadas | Cloudflare Cron Triggers |
| E-mail | Resend (a confirmar) |
| WhatsApp | API oficial da Meta (fase posterior) |

## 3. Cobrança das profissionais

| Item | Decisão |
|---|---|
| Gateway | Mercado Pago, conta **pessoa física** |
| Meio de pagamento | **Somente Pix** (sem cartão) |
| Plano | Único, **R$ 69,90/mês**, com todos os recursos |
| Teste grátis | **10 dias**, sem pagamento no cadastro, **um por CPF** |
| Vencimento | Mensal, **na data em que o teste terminou**. Nos dias 29 a 31, meses curtos usam o último dia do mês |
| Carência | **5 dias** após o vencimento, depois a conta é suspensa |
| Reativação | Imediata ao pagar (confirmação automática do Mercado Pago) |
| Cadastro | Pela própria profissional no site **e** pelos sócios no admin |
| Fim do teste sem pagamento | Entra na carência de 5 dias, como qualquer vencimento |
| Conta suspensa | Não gera novas cobranças. Volta pagando **uma** mensalidade, e o dia do pagamento vira o novo dia de vencimento |
| Suspensa → Cancelada | Após **30 dias** suspensa |
| Cancelamento a pedido | A profissional pode pedir. Usa até o fim do período já pago e depois a conta é cancelada |
| Volta após cancelar | Possível nos 120 dias de retenção, pagando uma mensalidade |

Ciclo de vida: `Em teste` → `Ativa` → `Em atraso` (carência) → `Suspensa` → `Cancelada`.

Fluxo da mensalidade: a cobrança Pix (QR Code + copia e cola) é gerada alguns dias antes do
vencimento e enviada por e-mail. O Mercado Pago avisa o sistema quando é paga.

## 4. Pix das clientes para as profissionais

- Cada profissional conecta a **própria conta Mercado Pago** (OAuth, modelo marketplace).
- O dinheiro cai **direto na conta da profissional**, nunca na conta do Vélora.
- O código de pagamentos fica isolado, para permitir trocar de gateway no futuro (ex.: Asaas).

## 5. Painel admin

- **Acesso:** um único login compartilhado pelos sócios, com e-mail da empresa e **2FA obrigatório**.
  O Cloudflare Access também usa só o e-mail da empresa, sem logins individuais.
- **Telas do MVP:** login, dashboard, lista de profissionais, ficha da profissional, financeiro
  (com exportação CSV), configurações e auditoria.
- **Depois:** comunicados para todas as profissionais e central de suporte.
- **Ações na ficha:** suspender/reativar, estender teste, dar cortesia, gerar cobrança manual,
  marcar como pago manualmente (com motivo), enviar redefinição de senha, anotações internas.
- **"Ver como a profissional":** somente leitura por padrão, faixa de aviso visível, cada acesso
  registrado na auditoria e previsto nos Termos de Uso. Sem aviso à profissional no MVP.
- **Automações diárias:** aviso de fim de teste, geração de cobranças, mudança para atraso,
  suspensão após a carência, reativação ao pagar.

## 6. Dados e LGPD

- Isolamento total entre profissionais.
- Nunca armazenar dados de cartão.
- Após o cancelamento, os dados ficam guardados por **120 dias** e depois são **apagados de vez**.
- Após a exclusão, ficam só os registros de pagamento sem dados pessoais, para a contabilidade
  (prazo a confirmar com o contador).
- Documentos necessários: Termos de Uso, Política de Privacidade e contrato com as profissionais.

## 7. Identidade visual

Arquivos e resumo em [`brand/`](../brand/README.md). Cores principais: Azul Marinho `#0B1F3A`,
Dourado `#C9A227`, Amarelo Vélora `#F5C518`, Marfim `#F7F4EC`. Fontes: Cormorant Garamond
(títulos) e Inter (interface).

- O app da profissional e o admin usam a identidade Vélora.
- A página de agendamento usa a marca da profissional, com "feito com Vélora" no rodapé.

## 8. Plano detalhado

- Painel admin: [`docs/painel-admin.md`](painel-admin.md)
- App da profissional: [`docs/app-profissional.md`](app-profissional.md)

## 9. Pendências

- [ ] Domínio ativo na Cloudflare (nameservers em propagação)
- [ ] Logos em SVG, logo horizontal e logo para fundo escuro
- [ ] Conversar com um contador (recebimento na pessoa física, carnê-leão)
- [ ] Acordo simples por escrito entre os sócios
- [ ] Termos de Uso e Política de Privacidade
- [x] Planejar o app da profissional ([`docs/app-profissional.md`](app-profissional.md))
