-- App da profissional, Fase D: pesquisa de satisfação depois do atendimento.
-- A profissional manda o link pelo WhatsApp; a cliente responde sem precisar entrar (o link é a chave).
-- Guarda só o hash do token. Uma pesquisa por atendimento.
CREATE TABLE pesquisas (
  id TEXT PRIMARY KEY,
  profissional_id TEXT NOT NULL REFERENCES profissionais (id) ON DELETE CASCADE,
  agendamento_id TEXT NOT NULL UNIQUE REFERENCES agendamentos (id) ON DELETE CASCADE,
  cliente_id TEXT NOT NULL REFERENCES clientes (id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  criada_em TEXT NOT NULL,
  expira_em TEXT NOT NULL,                 -- 30 dias para responder
  nota INTEGER CHECK (nota BETWEEN 1 AND 5),
  comentario TEXT,
  cliente_permite_publicar INTEGER NOT NULL DEFAULT 0,
  mostrar_na_pagina INTEGER NOT NULL DEFAULT 0, -- a profissional escolhe (só se a cliente permitiu)
  respondida_em TEXT
);
CREATE INDEX pesquisas_profissional ON pesquisas (profissional_id, respondida_em);
