-- Fase 1: conta do admin, 2FA, sessões e auditoria.
-- Datas em ISO 8601 (UTC). As telas mostram no fuso America/Recife.

-- Login único dos sócios: só existe uma linha (id = 1).
CREATE TABLE conta_admin (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  email TEXT NOT NULL,
  senha_hash TEXT NOT NULL,
  totp_segredo_cifrado TEXT NOT NULL,
  totp_ativo INTEGER NOT NULL DEFAULT 0,
  totp_ultimo_passo INTEGER NOT NULL DEFAULT 0,
  falhas_seguidas INTEGER NOT NULL DEFAULT 0,
  bloqueada_ate TEXT,
  criada_em TEXT NOT NULL,
  atualizada_em TEXT NOT NULL
);

-- 10 códigos de recuperação, guardados só como hash. Cada um vale uma vez.
CREATE TABLE codigos_recuperacao (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  hash TEXT NOT NULL UNIQUE,
  usado_em TEXT
);

-- Sessões: o cookie leva o token, o banco guarda só o hash dele.
CREATE TABLE sessoes (
  token_hash TEXT PRIMARY KEY,
  criada_em TEXT NOT NULL,
  ultimo_uso_em TEXT NOT NULL,
  expira_em TEXT NOT NULL,
  ip TEXT,
  aparelho TEXT
);

-- Auditoria: só recebe inclusões. Os gatilhos abaixo impedem alterar ou apagar.
CREATE TABLE auditoria (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  quando TEXT NOT NULL,
  email TEXT,
  acao TEXT NOT NULL,
  profissional_id TEXT,
  antes TEXT,
  depois TEXT,
  motivo TEXT,
  ip TEXT,
  aparelho TEXT
);
CREATE INDEX auditoria_quando ON auditoria (quando DESC);

CREATE TRIGGER auditoria_sem_alteracao BEFORE UPDATE ON auditoria
BEGIN
  SELECT RAISE(ABORT, 'A auditoria não pode ser alterada');
END;

CREATE TRIGGER auditoria_sem_exclusao BEFORE DELETE ON auditoria
BEGIN
  SELECT RAISE(ABORT, 'A auditoria não pode ser apagada');
END;
