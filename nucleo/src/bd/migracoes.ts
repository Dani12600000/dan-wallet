import type { Bd } from './bd';

/**
 * Cada posição leva a base de dados da versão N para a N+1. Uma migração que já
 * tenha sido instalada no telemóvel nunca se altera: acrescenta-se outra.
 */
export const MIGRACOES: readonly string[] = [
  `
  CREATE TABLE pessoa (
    id INTEGER PRIMARY KEY,
    nome TEXT NOT NULL,
    nome_chave TEXT NOT NULL UNIQUE
  ) STRICT;

  -- Tudo o que se grava é uma ação. Pode mexer na carteira, em dívidas ou nas duas.
  CREATE TABLE acao (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tipo TEXT NOT NULL CHECK (tipo IN (
      'recontagem', 'gasto', 'recebimento', 'divida_nova', 'divida_extra', 'divida_pagamento'
    )),
    descricao TEXT,
    data INTEGER NOT NULL,
    criada_em INTEGER NOT NULL,
    alterada_em INTEGER
  ) STRICT;
  CREATE INDEX acao_ordem ON acao (data, id);

  -- O que a ação mudou na carteira. A carteira atual é a soma destas linhas.
  CREATE TABLE acao_linha (
    acao_id INTEGER NOT NULL REFERENCES acao (id) ON DELETE CASCADE,
    denominacao INTEGER NOT NULL CHECK (denominacao IN (
      1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000
    )),
    diferenca INTEGER NOT NULL CHECK (diferenca <> 0),
    PRIMARY KEY (acao_id, denominacao)
  ) STRICT, WITHOUT ROWID;

  -- O que foi contado numa recontagem, para refazer o acerto se algo anterior mudar.
  CREATE TABLE contagem_linha (
    acao_id INTEGER NOT NULL REFERENCES acao (id) ON DELETE CASCADE,
    denominacao INTEGER NOT NULL CHECK (denominacao IN (
      1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000
    )),
    quantidade INTEGER NOT NULL CHECK (quantidade >= 0),
    PRIMARY KEY (acao_id, denominacao)
  ) STRICT, WITHOUT ROWID;

  CREATE TABLE divida (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    pessoa_id INTEGER NOT NULL REFERENCES pessoa (id) ON DELETE RESTRICT,
    sentido TEXT NOT NULL CHECK (sentido IN ('devem_me', 'eu_devo')),
    descricao TEXT,
    data_limite TEXT
  ) STRICT;
  CREATE INDEX divida_pessoa ON divida (pessoa_id);

  CREATE TABLE divida_registo (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    divida_id INTEGER NOT NULL REFERENCES divida (id) ON DELETE CASCADE,
    acao_id INTEGER NOT NULL REFERENCES acao (id) ON DELETE CASCADE,
    tipo TEXT NOT NULL CHECK (tipo IN ('inicial', 'extra', 'pagamento')),
    valor INTEGER NOT NULL CHECK (valor > 0)
  ) STRICT;
  CREATE INDEX divida_registo_divida ON divida_registo (divida_id);
  CREATE INDEX divida_registo_acao ON divida_registo (acao_id);
  CREATE UNIQUE INDEX divida_registo_inicial ON divida_registo (divida_id) WHERE tipo = 'inicial';

  CREATE TABLE definicao (
    chave TEXT PRIMARY KEY,
    valor TEXT NOT NULL
  ) STRICT, WITHOUT ROWID;
  `,
  // Os juros são um registo 'extra' marcado, para se ver sempre quanto foi emprestado.
  `
  ALTER TABLE divida_registo ADD COLUMN juros INTEGER NOT NULL DEFAULT 0 CHECK (juros IN (0, 1));
  `,
  // As contas. O SQLite não deixa mudar os tipos de ação permitidos, por isso a tabela é refeita.
  `
  CREATE TABLE conta (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nome TEXT NOT NULL,
    nome_chave TEXT NOT NULL UNIQUE,
    apagada INTEGER NOT NULL DEFAULT 0 CHECK (apagada IN (0, 1))
  ) STRICT;
  INSERT INTO conta (id, nome, nome_chave) VALUES (1, 'Meu', 'meu');

  CREATE TABLE acao_nova (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tipo TEXT NOT NULL CHECK (tipo IN (
      'recontagem', 'gasto', 'recebimento', 'divida_nova', 'divida_extra', 'divida_pagamento', 'transferencia'
    )),
    descricao TEXT,
    data INTEGER NOT NULL,
    criada_em INTEGER NOT NULL,
    alterada_em INTEGER,
    -- De que conta é o que mudou na carteira. Numa transferência, de onde sai.
    conta_id INTEGER NOT NULL DEFAULT 1 REFERENCES conta (id) ON DELETE RESTRICT,
    -- Só nas transferências, que não mexem nas notas nem nas moedas.
    para_conta_id INTEGER REFERENCES conta (id) ON DELETE RESTRICT CHECK (para_conta_id <> conta_id),
    valor INTEGER CHECK (valor > 0),
    CHECK ((tipo = 'transferencia') = (para_conta_id IS NOT NULL)),
    CHECK ((tipo = 'transferencia') = (valor IS NOT NULL))
  ) STRICT;
  INSERT INTO acao_nova (id, tipo, descricao, data, criada_em, alterada_em)
    SELECT id, tipo, descricao, data, criada_em, alterada_em FROM acao;
  -- Os números de registos já apagados não se podem repetir.
  DELETE FROM sqlite_sequence WHERE name = 'acao_nova';
  INSERT INTO sqlite_sequence (name, seq) SELECT 'acao_nova', seq FROM sqlite_sequence WHERE name = 'acao';
  DROP TABLE acao;
  ALTER TABLE acao_nova RENAME TO acao;
  CREATE INDEX acao_ordem ON acao (data, id);
  CREATE INDEX acao_conta ON acao (conta_id);
  `,
  // Os registos feitos no computador que já entraram, para o mesmo nunca entrar duas vezes.
  `
  CREATE TABLE recebido (
    id TEXT PRIMARY KEY,
    data INTEGER NOT NULL
  ) STRICT, WITHOUT ROWID;
  `,
  // A ação que cada pedido do computador criou, para outros pedidos a poderem alterar.
  `
  ALTER TABLE recebido ADD COLUMN acao_id INTEGER;
  CREATE INDEX recebido_acao ON recebido (acao_id);
  `,
  // O mesmo para a conta que cada pedido criou.
  `
  ALTER TABLE recebido ADD COLUMN conta_id INTEGER;
  `,
  // Os juros passam a ser uma escolha. Quem já usava a app fica com a regra que ela tinha: 10%, no mínimo 10 €.
  `
  INSERT OR IGNORE INTO definicao (chave, valor) SELECT 'juros', '1000:1000' WHERE EXISTS (SELECT 1 FROM acao);
  `,
  // Em que se gastou. Os gastos que já havia ficam sem categoria.
  `
  ALTER TABLE acao ADD COLUMN categoria TEXT;
  `,
];

export class ErroVersaoFutura extends Error {
  constructor(versao: number) {
    super(`Os dados são de uma versão mais recente da app (${versao}). Atualiza a app para os abrir.`);
    this.name = 'ErroVersaoFutura';
  }
}

/** Prepara a ligação e atualiza a base de dados. Se uma migração falhar, fica como estava. */
export async function migrar(bd: Bd, migracoes: readonly string[] = MIGRACOES): Promise<void> {
  const [linha] = await bd.ler<{ user_version: number }>('PRAGMA user_version');
  const versao = linha?.user_version ?? 0;
  if (versao > migracoes.length) throw new ErroVersaoFutura(versao);

  // Com as chaves estrangeiras ligadas, refazer uma tabela apagava tudo o que aponta para ela.
  await bd.executar('PRAGMA foreign_keys = OFF');
  try {
    for (let v = versao; v < migracoes.length; v++) {
      await bd.transacao(async () => {
        await bd.executar(migracoes[v]!);
        if ((await bd.ler('PRAGMA foreign_key_check')).length > 0) throw new Error('Os dados não ficaram inteiros ao atualizar.');
        await bd.executar(`PRAGMA user_version = ${v + 1}`);
      });
    }
  } finally {
    await bd.executar('PRAGMA foreign_keys = ON');
  }
}
