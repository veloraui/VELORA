-- Fase 3: cobranças Pix, e-mails enviados e notificações do Mercado Pago.

CREATE TABLE cobrancas (
  id TEXT PRIMARY KEY,
  profissional_id TEXT NOT NULL REFERENCES profissionais (id) ON DELETE CASCADE,
  tipo TEXT NOT NULL CHECK (tipo IN ('automatica', 'manual')),
  competencia TEXT NOT NULL,            -- AAAA-MM do vencimento
  valor_centavos INTEGER NOT NULL CHECK (valor_centavos > 0),
  vencimento TEXT NOT NULL,             -- AAAA-MM-DD (Recife)
  valida_ate TEXT NOT NULL,             -- AAAA-MM-DD: último dia em que o Pix pode ser pago (fim da carência)
  status TEXT NOT NULL CHECK (status IN ('pendente', 'paga', 'expirada', 'cancelada')),
  gateway TEXT NOT NULL CHECK (gateway IN ('simulado', 'mercadopago')),
  id_pagamento_mp TEXT,
  pix_copia_cola TEXT,
  pix_qr_base64 TEXT,
  pix_link TEXT,
  paga_em TEXT,
  baixa_manual INTEGER NOT NULL DEFAULT 0,
  motivo TEXT,
  criada_em TEXT NOT NULL
);
-- Uma cobrança automática por vencimento: rodar a automação de novo não duplica.
CREATE UNIQUE INDEX cobrancas_automatica_unica ON cobrancas (profissional_id, vencimento) WHERE tipo = 'automatica';
CREATE UNIQUE INDEX cobrancas_mp ON cobrancas (id_pagamento_mp) WHERE id_pagamento_mp IS NOT NULL;
CREATE INDEX cobrancas_profissional ON cobrancas (profissional_id, criada_em DESC);
CREATE INDEX cobrancas_status ON cobrancas (status);

-- Cada notificação do Mercado Pago é gravada para ignorar repetições.
CREATE TABLE notificacoes_mp (
  id TEXT PRIMARY KEY,                  -- x-request-id
  recebida_em TEXT NOT NULL,
  tipo TEXT,
  recurso_id TEXT
);

-- E-mails enviados (ou simulados). A chave impede mandar o mesmo aviso duas vezes.
CREATE TABLE emails (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  chave TEXT NOT NULL UNIQUE,           -- ex.: fim_teste_3:<profissional>:<data>
  profissional_id TEXT REFERENCES profissionais (id) ON DELETE CASCADE,
  para TEXT NOT NULL,
  assunto TEXT NOT NULL,
  html TEXT NOT NULL,
  modo TEXT NOT NULL CHECK (modo IN ('simulado', 'resend')),
  status TEXT NOT NULL CHECK (status IN ('enviado', 'falhou')),
  erro TEXT,
  criado_em TEXT NOT NULL
);
CREATE INDEX emails_criado ON emails (id DESC);

-- Registro de cada vez que as automações rodaram.
CREATE TABLE execucoes_automacoes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  dia TEXT NOT NULL,                    -- dia (Recife) usado como "hoje"
  origem TEXT NOT NULL CHECK (origem IN ('cron', 'simulador')),
  inicio TEXT NOT NULL,
  fim TEXT,
  resumo TEXT
);
