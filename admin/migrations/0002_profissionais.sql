-- Fase 2: profissionais, histórico de status, CPFs que já usaram o teste e anotações internas.
-- Datas sem hora (fim do teste, vencimento) ficam como AAAA-MM-DD no fuso America/Recife.
-- Datas com hora ficam em ISO 8601 (UTC).

CREATE TABLE profissionais (
  id TEXT PRIMARY KEY,
  nome TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  cpf TEXT NOT NULL UNIQUE,            -- só os 11 dígitos
  telefone TEXT,                       -- só dígitos, com DDD
  slug TEXT NOT NULL UNIQUE,           -- <slug>.veloraui.com.br
  status TEXT NOT NULL CHECK (status IN ('em_teste', 'ativa', 'em_atraso', 'suspensa', 'cancelada')),
  origem TEXT NOT NULL CHECK (origem IN ('admin', 'site')),
  fim_do_teste TEXT NOT NULL,          -- AAAA-MM-DD
  dia_ancora INTEGER NOT NULL CHECK (dia_ancora BETWEEN 1 AND 31),
  proximo_vencimento TEXT NOT NULL,    -- AAAA-MM-DD
  suspensa_em TEXT,
  cancelada_em TEXT,
  apagar_em TEXT,
  criada_em TEXT NOT NULL,
  atualizada_em TEXT NOT NULL
);
CREATE INDEX profissionais_status ON profissionais (status);
CREATE INDEX profissionais_nome ON profissionais (nome COLLATE NOCASE);

-- Linha do tempo de status. Só recebe inclusões.
CREATE TABLE historico_status (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  profissional_id TEXT NOT NULL REFERENCES profissionais (id) ON DELETE CASCADE,
  de TEXT,
  para TEXT NOT NULL,
  quando TEXT NOT NULL,
  origem TEXT NOT NULL CHECK (origem IN ('automatico', 'socio', 'webhook')),
  motivo TEXT
);
CREATE INDEX historico_status_profissional ON historico_status (profissional_id, id DESC);

-- Um teste grátis por CPF: guarda só o hash, e continua aqui mesmo depois da exclusão da conta.
CREATE TABLE cpfs_com_teste (
  cpf_hash TEXT PRIMARY KEY,
  primeiro_teste_em TEXT NOT NULL
);

CREATE TABLE anotacoes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  profissional_id TEXT NOT NULL REFERENCES profissionais (id) ON DELETE CASCADE,
  texto TEXT NOT NULL,
  autor TEXT,
  quando TEXT NOT NULL
);
CREATE INDEX anotacoes_profissional ON anotacoes (profissional_id, id DESC);
