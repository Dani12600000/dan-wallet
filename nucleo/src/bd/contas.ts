import { formatarEuros, type Centimos } from '../dinheiro';
import { chaveDoNome, limparNome } from '../dividas';
import type { Bd } from './bd';

/** A conta com que a app começa. Muda de nome, mas não se apaga. */
export const CONTA_INICIAL = 1;

export interface Conta {
  id: number;
  nome: string;
  /** Pode ficar negativo: é dinheiro de outra conta que se gastou nesta. */
  saldo: Centimos;
}

/** Cada mudança na carteira pertence a uma conta. Por isso, juntas somam sempre o que há na carteira. */
const CONTAS = `
  SELECT * FROM (
    SELECT c.id, c.nome, c.apagada,
      COALESCE((SELECT SUM(l.denominacao * l.diferenca) FROM acao a JOIN acao_linha l ON l.acao_id = a.id WHERE a.conta_id = c.id), 0)
      - COALESCE((SELECT SUM(valor) FROM acao WHERE conta_id = c.id), 0)
      + COALESCE((SELECT SUM(valor) FROM acao WHERE para_conta_id = c.id), 0) AS saldo
    FROM conta c
  )`;

/** Pela ordem em que foram criadas. Uma apagada volta a aparecer se uma alteração lhe deixar dinheiro. */
export async function lerContas(bd: Bd): Promise<Conta[]> {
  const contas = await bd.ler<Conta & { apagada: 0 | 1 }>(`${CONTAS} WHERE apagada = 0 OR saldo <> 0 ORDER BY id`);
  return contas.map(({ id, nome, saldo }) => ({ id, nome, saldo }));
}

/** A do último registo em que se escolheu uma, para não a repetir. */
export async function lerUltimaConta(bd: Bd): Promise<number> {
  const [ultima] = await bd.ler<{ id: number }>(
    `SELECT c.id FROM acao a JOIN conta c ON c.id = a.conta_id
     WHERE a.tipo NOT IN ('recontagem', 'transferencia') AND a.id IN (SELECT acao_id FROM acao_linha) AND c.apagada = 0
     ORDER BY a.id DESC LIMIT 1`,
  );
  return ultima?.id ?? CONTA_INICIAL;
}

/** `valor` é o que já lhe pertence do dinheiro que está na carteira, e sai da conta inicial. */
export async function criarConta(bd: Bd, nome: string, valor: Centimos, agora: number): Promise<{ contaId: number; acaoId: number | null }> {
  return bd.transacao(async () => {
    const { limpo, existente } = await conferirNome(bd, nome);
    if (existente && !existente.apagada) throw new Error('Já tens uma conta com esse nome.');
    // Uma conta apagada continua no histórico; com o mesmo nome, é a mesma.
    if (existente) await bd.correr('UPDATE conta SET nome = ?, apagada = 0 WHERE id = ?', [limpo, existente.id]);
    const contaId =
      existente?.id ?? (await bd.correr('INSERT INTO conta (nome, nome_chave) VALUES (?, ?)', [limpo, chaveDoNome(limpo)]));
    const acaoId = valor ? await inserirTransferencia(bd, { de: CONTA_INICIAL, para: contaId, valor }, agora) : null;
    return { contaId, acaoId };
  });
}

export async function mudarNomeDaConta(bd: Bd, id: number, nome: string): Promise<void> {
  await bd.transacao(async () => {
    const { limpo, existente } = await conferirNome(bd, nome);
    if (existente && existente.id !== id) {
      throw new Error(existente.apagada ? 'Já tiveste uma conta com esse nome, que ainda está no histórico.' : 'Já tens uma conta com esse nome.');
    }
    await bd.correr('UPDATE conta SET nome = ?, nome_chave = ? WHERE id = ?', [limpo, chaveDoNome(limpo), id]);
  });
}

/** Só a zero. Se tiver registos, eles ficam no histórico com o nome dela. */
export async function apagarConta(bd: Bd, id: number): Promise<void> {
  await bd.transacao(async () => {
    if (id === CONTA_INICIAL) throw new Error('Esta conta não se apaga: é para onde vai o que não é de outra.');
    const { nome, saldo } = await exigirConta(bd, id);
    if (saldo !== 0) throw new Error(`A conta ${nome} tem ${formatarEuros(saldo)}. Só se apaga quando estiver a zero.`);
    const [usos] = await bd.ler<{ n: number }>('SELECT COUNT(*) AS n FROM acao WHERE conta_id = ? OR para_conta_id = ?', [id, id]);
    await bd.correr(usos!.n ? 'UPDATE conta SET apagada = 1 WHERE id = ?' : 'DELETE FROM conta WHERE id = ?', [id]);
  });
}

/** De onde e para onde passar dinheiro, enquanto não se escolher. `pedida` é a conta em que se estava. */
export function proporPassagem(
  contas: readonly Conta[],
  { pedida: id, de: escolhaDe, para: escolhaPara }: { pedida?: number | null; de?: number | null; para?: number | null },
): { de: number; para: number | null } {
  const pedida = contas.find((c) => c.id === id);
  // Uma conta negativa abre como destino, porque é a ela que falta dinheiro.
  const de = escolhaDe ?? (pedida && pedida.saldo >= 0 ? pedida.id : null) ?? contas.find((c) => c.saldo > 0 && c.id !== pedida?.id)?.id ?? CONTA_INICIAL;
  const outras = contas.filter((c) => c.id !== de);
  const para = [escolhaPara, pedida?.id, CONTA_INICIAL].find((p) => outras.some((c) => c.id === p)) ?? outras[0]?.id ?? null;
  return { de, para };
}

export interface Transferencia {
  de: number;
  para: number;
  valor: Centimos;
  descricao?: string;
}

/** Passa dinheiro de uma conta para outra. As notas e moedas da carteira ficam na mesma. */
export function transferir(bd: Bd, transferencia: Transferencia, agora: number): Promise<{ acaoId: number }> {
  return bd.transacao(async () => ({ acaoId: await inserirTransferencia(bd, transferencia, agora) }));
}

async function inserirTransferencia(bd: Bd, { de, para, valor, descricao }: Transferencia, agora: number): Promise<number> {
  conferirTransferencia(de, para, valor);
  const { nome, saldo } = await exigirConta(bd, de);
  await exigirConta(bd, para);
  if (valor > saldo) throw new Error(`A conta ${nome} só tem ${formatarEuros(saldo)}.`);
  return bd.correr(
    `INSERT INTO acao (tipo, descricao, data, criada_em, conta_id, para_conta_id, valor) VALUES ('transferencia', ?, ?, ?, ?, ?, ?)`,
    [descricao?.trim() || null, agora, agora, de, para, valor],
  );
}

export function conferirTransferencia(de: number, para: number, valor: Centimos): void {
  if (!Number.isSafeInteger(valor) || valor <= 0) throw new Error('O valor tem de ser maior do que zero.');
  if (de === para) throw new Error('Escolhe duas contas diferentes.');
}

async function exigirConta(bd: Bd, id: number): Promise<Conta> {
  const [conta] = await bd.ler<Conta>(`${CONTAS} WHERE id = ?`, [id]);
  if (!conta) throw new Error('Esta conta já não existe.');
  return conta;
}

async function conferirNome(bd: Bd, nome: string) {
  const limpo = limparNome(nome);
  if (!limpo) throw new Error('Falta o nome da conta.');
  const [existente] = await bd.ler<{ id: number; apagada: 0 | 1 }>('SELECT id, apagada FROM conta WHERE nome_chave = ?', [
    chaveDoNome(limpo),
  ]);
  return { limpo, existente };
}
