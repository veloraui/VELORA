-- "Ver como a profissional" (Fase 5 do admin / Fase E do app).
-- O admin cria um código de uso único, válido por 60 segundos, e abre o app com ele.
-- O app troca o código por uma sessão somente leitura de 15 minutos. Guarda só o hash do código.
CREATE TABLE codigos_ver_como (
  codigo_hash TEXT PRIMARY KEY,
  profissional_id TEXT NOT NULL REFERENCES profissionais (id) ON DELETE CASCADE,
  admin_email TEXT NOT NULL,
  motivo TEXT NOT NULL,
  criado_em TEXT NOT NULL,
  expira_em TEXT NOT NULL,
  usado_em TEXT
);
