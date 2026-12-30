import type { Quantidades } from '../carteira';
import { formatarEuros, type Centimos } from '../dinheiro';
import {
  chaveDoNome,
  dividirPagamento,
  limparNome,
  sentidoContrario,
  type Sentido,
  type TipoRegisto,
} from '../dividas';
import type { Direcao, Troca } from '../troca';
import type { Bd } from './bd';
import { mexerNaCarteira, type NaCarteira } from './carteira';

export interface Divida {
  id: number;
  pessoaId: number;
  pessoa: string;
  sentido: Sentido;
  descricao: string | null;
  /** AAAA-MM-DD */
  dataLimite: string | null;
  falta: Centimos;
  criadaEm: number;
  ultimaData: number;
}

export interface RegistoDivida {
  id: number;
  dividaId: number;
  acaoId: number;
  tipo: TipoRegisto;
  valor: Centimos;
  /** 1 se for o juro de um valor inicial ou extra. */
  juros: 0 | 1;
  motivo: string | null;
  data: number;
}

const NOMES: Record<TipoRegisto, string> = { inicial: 'Valor inicial', extra: 'Valor extra', pagamento: 'Pagamento' };

export function nomeDoRegisto({ tipo, juros }: Pick<RegistoDivida, 'tipo' | 'juros'>): string {
  return juros ? 'Juros' : NOMES[tipo];
}

export interface Pessoa {
  id: number;
  nome: string;
  /** Positivo: deve-me. Negativo: devo eu. */
  saldo: Centimos;
  ultimaData: number;
}

export interface NovaDivida {
  pessoa: string;
  sentido: Sentido;
  valor: Centimos;
  descricao?: string;
  dataLimite?: string;
  /** Soma-se à dívida, mas não sai da carteira. */
  juros?: Centimos;
  /** As notas e moedas, se o dinheiro passou pela carteira. */
  troca?: Troca;
  /** De que conta é esse dinheiro. */
  conta?: number;
  /** O que havia na carteira antes. Por omissão, o que há agora. */
  antes?: Quantidades;
}

/** O que fica gravado por uma ação, para se poder desfazer logo a seguir. */
export interface Gravado {
  acaoId: number;
  dividaId: number;
}

export class ErroExcesso extends Error {
  constructor(
    readonly falta: Centimos,
    readonly excesso: Centimos,
  ) {
    super(`Só faltavam ${formatarEuros(falta)}. Há ${formatarEuros(excesso)} a mais.`);
    this.name = 'ErroExcesso';
  }
}

const SINAL = "CASE r.tipo WHEN 'pagamento' THEN -r.valor ELSE r.valor END";

const DIVIDAS = `
  SELECT d.id, d.pessoa_id AS pessoaId, p.nome AS pessoa, d.sentido, d.descricao, d.data_limite AS dataLimite,
         SUM(${SINAL}) AS falta, MIN(a.data) AS criadaEm, MAX(a.data) AS ultimaData
  FROM divida d
  JOIN pessoa p ON p.id = d.pessoa_id
  JOIN divida_registo r ON r.divida_id = d.id
  JOIN acao a ON a.id = r.acao_id`;

/** Se me ficam a dever, o dinheiro sai da minha carteira. */
export function direcaoAoEmprestar(sentido: Sentido): Direcao {
  return sentido === 'devem_me' ? 'sai' : 'entra';
}

export function direcaoAoPagar(sentido: Sentido): Direcao {
  return sentido === 'devem_me' ? 'entra' : 'sai';
}

export function lerDividas(bd: Bd): Promise<Divida[]> {
  return bd.ler<Divida>(`${DIVIDAS} GROUP BY d.id ORDER BY ultimaData DESC, d.id DESC`);
}

export async function lerDivida(bd: Bd, id: number): Promise<Divida | null> {
  const [divida] = await bd.ler<Divida>(`${DIVIDAS} WHERE d.id = ? GROUP BY d.id`, [id]);
  return divida ?? null;
}

const REGISTOS = `
  SELECT r.id, r.divida_id AS dividaId, r.acao_id AS acaoId, r.tipo, r.valor, r.juros, a.descricao AS motivo, a.data
  FROM divida_registo r JOIN acao a ON a.id = r.acao_id`;

/** Do mais recente para o mais antigo. */
export function lerRegistos(bd: Bd, dividaId: number): Promise<RegistoDivida[]> {
  return bd.ler<RegistoDivida>(`${REGISTOS} WHERE r.divida_id = ? ORDER BY a.data DESC, r.id DESC`, [dividaId]);
}

/** Quem apareceu mais recentemente vem primeiro. */
export function lerPessoas(bd: Bd): Promise<Pessoa[]> {
  return bd.ler<Pessoa>(`
    SELECT p.id, p.nome, SUM(CASE d.sentido WHEN 'devem_me' THEN 1 ELSE -1 END * ${SINAL}) AS saldo,
           MAX(a.data) AS ultimaData
    FROM pessoa p
    JOIN divida d ON d.pessoa_id = p.id
    JOIN divida_registo r ON r.divida_id = d.id
    JOIN acao a ON a.id = r.acao_id
    GROUP BY p.id ORDER BY ultimaData DESC, p.id DESC`);
}

export interface FichaPessoa {
  id: number;
  nome: string;
  dividas: Divida[];
  registos: (RegistoDivida & { sentido: Sentido })[];
}

export async function lerPessoa(bd: Bd, id: number): Promise<FichaPessoa | null> {
  const [pessoa] = await bd.ler<{ id: number; nome: string }>('SELECT id, nome FROM pessoa WHERE id = ?', [id]);
  if (!pessoa) return null;
  const dividas = await bd.ler<Divida>(`${DIVIDAS} WHERE p.id = ? GROUP BY d.id ORDER BY ultimaData DESC, d.id DESC`, [id]);
  const registos = await bd.ler<RegistoDivida & { sentido: Sentido }>(
    `SELECT r.id, r.divida_id AS dividaId, r.acao_id AS acaoId, r.tipo, r.valor, r.juros, a.descricao AS motivo, a.data, d.sentido
     FROM divida_registo r JOIN acao a ON a.id = r.acao_id JOIN divida d ON d.id = r.divida_id
     WHERE d.pessoa_id = ? ORDER BY a.data DESC, r.id DESC`,
    [id],
  );
  return { ...pessoa, dividas, registos };
}

/** Totais de cada sentido, sem descontar um no outro. */
export async function lerTotaisDividas(bd: Bd): Promise<Record<Sentido, Centimos>> {
  const linhas = await bd.ler<{ sentido: Sentido; total: Centimos }>(
    `SELECT d.sentido, SUM(${SINAL}) AS total FROM divida d JOIN divida_registo r ON r.divida_id = d.id GROUP BY d.sentido`,
  );
  const totais: Record<Sentido, Centimos> = { devem_me: 0, eu_devo: 0 };
  for (const l of linhas) totais[l.sentido] = l.total;
  return totais;
}

export async function criarDivida(bd: Bd, nova: NovaDivida, agora: number): Promise<Gravado> {
  exigirValor(nova.valor);
  const nome = limparNome(nova.pessoa);
  if (!nome) throw new Error('Falta o nome da pessoa.');

  return bd.transacao(async () => {
    const pessoaId = await obterPessoa(bd, nome);
    const acaoId = await inserirAcao(bd, 'divida_nova', null, agora);
    const dividaId = await bd.correr(
      'INSERT INTO divida (pessoa_id, sentido, descricao, data_limite) VALUES (?, ?, ?, ?)',
      [pessoaId, nova.sentido, nova.descricao?.trim() || null, nova.dataLimite ?? null],
    );
    await inserirRegisto(bd, dividaId, acaoId, 'inicial', nova.valor);
    if (nova.juros) await inserirJuros(bd, dividaId, acaoId, nova.juros);
    const { troca, conta, antes } = nova;
    if (troca) await mexerNaCarteira(bd, acaoId, direcaoAoEmprestar(nova.sentido), nova.valor, { troca, conta, antes });
    return { acaoId, dividaId };
  });
}

/** O valor original não muda: o extra fica como registo próprio. */
export async function acrescentarExtra(
  bd: Bd,
  dividaId: number,
  valor: Centimos,
  opcoes: { motivo?: string; juros?: Centimos } & Partial<NaCarteira>,
  agora: number,
): Promise<Gravado> {
  exigirValor(valor);
  return bd.transacao(async () => {
    const { sentido } = await exigirDivida(bd, dividaId);
    const acaoId = await inserirAcao(bd, 'divida_extra', opcoes.motivo ?? null, agora);
    await inserirRegisto(bd, dividaId, acaoId, 'extra', valor);
    if (opcoes.juros) await inserirJuros(bd, dividaId, acaoId, opcoes.juros);
    const { troca, conta, antes } = opcoes;
    if (troca) await mexerNaCarteira(bd, acaoId, direcaoAoEmprestar(sentido), valor, { troca, conta, antes });
    return { acaoId, dividaId };
  });
}

/**
 * Se o pagamento passar do que falta, lança ErroExcesso sem gravar nada, a não
 * ser que `excessoComoDivida` diga para o registar como dívida no sentido contrário.
 */
export async function registarPagamento(
  bd: Bd,
  dividaId: number,
  valor: Centimos,
  opcoes: { motivo?: string; excessoComoDivida?: boolean } & Partial<NaCarteira>,
  agora: number,
): Promise<Gravado> {
  exigirValor(valor);
  return bd.transacao(async () => {
    const divida = await exigirDivida(bd, dividaId);
    if (divida.falta <= 0) throw new Error('Esta dívida já está paga.');

    const { abate, excesso } = dividirPagamento(divida.falta, valor);
    if (excesso > 0 && !opcoes.excessoComoDivida) throw new ErroExcesso(divida.falta, excesso);

    const acaoId = await inserirAcao(bd, 'divida_pagamento', opcoes.motivo ?? null, agora);
    await inserirRegisto(bd, dividaId, acaoId, 'pagamento', abate);
    if (excesso > 0) {
      await criarContraria(bd, divida, acaoId, excesso);
    }
    // O dinheiro que passou de mãos é o pagamento todo, com o excesso.
    const { troca, conta, antes } = opcoes;
    if (troca) await mexerNaCarteira(bd, acaoId, direcaoAoPagar(divida.sentido), valor, { troca, conta, antes });
    return { acaoId, dividaId };
  });
}

/** O que foi pago a mais fica como dívida no outro sentido. */
export async function criarContraria(bd: Bd, divida: Divida, acaoId: number, excesso: Centimos): Promise<void> {
  const contraria = await bd.correr('INSERT INTO divida (pessoa_id, sentido, descricao) VALUES (?, ?, ?)', [
    divida.pessoaId,
    sentidoContrario(divida.sentido),
    'Pagamento a mais',
  ]);
  await inserirRegisto(bd, contraria, acaoId, 'inicial', excesso);
}

export async function inserirJuros(bd: Bd, dividaId: number, acaoId: number, juros: Centimos): Promise<void> {
  exigirValor(juros);
  await bd.correr("INSERT INTO divida_registo (divida_id, acao_id, tipo, valor, juros) VALUES (?, ?, 'extra', ?, 1)", [
    dividaId,
    acaoId,
    juros,
  ]);
}

export function exigirValor(valor: Centimos): void {
  if (!Number.isSafeInteger(valor) || valor <= 0) throw new Error('O valor tem de ser maior do que zero.');
}

async function exigirDivida(bd: Bd, id: number): Promise<Divida> {
  const divida = await lerDivida(bd, id);
  if (!divida) throw new Error('Esta dívida já não existe.');
  return divida;
}

async function obterPessoa(bd: Bd, nome: string): Promise<number> {
  const chave = chaveDoNome(nome);
  const [existente] = await bd.ler<{ id: number }>('SELECT id FROM pessoa WHERE nome_chave = ?', [chave]);
  return existente?.id ?? bd.correr('INSERT INTO pessoa (nome, nome_chave) VALUES (?, ?)', [nome, chave]);
}

function inserirAcao(bd: Bd, tipo: string, descricao: string | null, agora: number): Promise<number> {
  return bd.correr('INSERT INTO acao (tipo, descricao, data, criada_em) VALUES (?, ?, ?, ?)', [
    tipo,
    descricao?.trim() || null,
    agora,
    agora,
  ]);
}

async function inserirRegisto(
  bd: Bd,
  dividaId: number,
  acaoId: number,
  tipo: TipoRegisto,
  valor: Centimos,
): Promise<void> {
  await bd.correr('INSERT INTO divida_registo (divida_id, acao_id, tipo, valor) VALUES (?, ?, ?, ?)', [
    dividaId,
    acaoId,
    tipo,
    valor,
  ]);
}
