import { beforeEach, describe, expect, it } from 'vitest';
import {
  CONTA_INICIAL,
  MIGRACOES,
  apagarConta,
  apagarRegisto,
  contaDoItem,
  criarConta,
  criarDivida,
  desfazer,
  editarRegisto,
  filtrarHistorico,
  gravarMovimento,
  gravarRecontagem,
  lerCarteira,
  lerContas,
  lerDetalhe,
  lerDividas,
  lerHistorico,
  lerUltimaConta,
  migrar,
  mudarNomeDaConta,
  prepararCopia,
  propor,
  registarPagamento,
  resumirDados,
  substituirDados,
  tituloDoItem,
  total,
  transferir,
  type Bd,
  type Direcao,
} from '../src';
import { abrirBdNode } from './bdNode';

const AGORA = 1000;
let bd: Bd;
beforeEach(async () => {
  bd = abrirBdNode();
  await migrar(bd);
});

const mover = async (direcao: Direcao, valor: number, quando: number, conta?: number) =>
  (await gravarMovimento(bd, direcao, { valor, conta, troca: propor(direcao, valor, await lerCarteira(bd))! }, quando)).acaoId;
const saldos = async (b = bd) => Object.fromEntries((await lerContas(b)).map((c) => [c.nome, c.saldo]));

describe('atualizar da versão 0.5.0', () => {
  it('fica tudo na primeira conta, sem perder nada nem repetir números', async () => {
    bd = abrirBdNode();
    await migrar(bd, MIGRACOES.slice(0, 2));
    await bd.executar(`
      INSERT INTO pessoa VALUES (1, 'Pai', 'pai');
      INSERT INTO acao VALUES (1, 'recontagem', NULL, 10, 10, NULL), (2, 'gasto', 'café', 20, 20, 25), (3, 'divida_nova', NULL, 30, 30, NULL), (9, 'gasto', NULL, 40, 40, NULL);
      INSERT INTO acao_linha VALUES (1, 2000, 3), (1, 50, 1), (2, 50, -1), (3, 2000, -1);
      INSERT INTO contagem_linha VALUES (1, 2000, 3), (1, 50, 1);
      INSERT INTO divida VALUES (1, 1, 'devem_me', 'almoço', NULL);
      INSERT INTO divida_registo (divida_id, acao_id, tipo, valor) VALUES (1, 3, 'inicial', 2000);
      INSERT INTO definicao VALUES ('mostrar_500', '1');
      DELETE FROM acao WHERE id = 9;`);
    const tabelas = ['pessoa', 'acao_linha', 'contagem_linha', 'divida', 'divida_registo', 'definicao'];
    const retrato = () =>
      Promise.all([bd.ler('SELECT id, tipo, descricao, data, criada_em, alterada_em FROM acao'), ...tabelas.map((t) => bd.ler(`SELECT * FROM ${t}`))]);
    const antes = await retrato();

    await migrar(bd);
    // Só se acrescenta a regra dos juros que a app usava.
    const definicoes = [{ chave: 'juros', valor: '1000:1000' }, ...antes.pop()!];
    expect(await retrato()).toEqual([...antes, definicoes]);
    expect(await saldos()).toEqual({ Meu: 4000 });
    expect(await bd.ler('PRAGMA foreign_key_check')).toEqual([]);
    expect(await bd.ler('PRAGMA foreign_keys')).toEqual([{ foreign_keys: 1 }]);
    // O 9 foi apagado antes de atualizar.
    expect(await mover('entra', 500, 50)).toBe(10);
    // Apagar uma ação continua a levar o que ela gravou.
    await apagarRegisto(bd, 3);
    expect(await lerDividas(bd)).toEqual([]);
    expect(await saldos()).toEqual({ Meu: 6500 });
  });

  it('numa base de dados vazia que já teve registos', async () => {
    bd = abrirBdNode();
    await migrar(bd, MIGRACOES.slice(0, 2));
    await bd.executar("INSERT INTO acao VALUES (5, 'recontagem', NULL, 1, 1, NULL); DELETE FROM acao");
    await migrar(bd);
    expect(await mover('entra', 500, 2)).toBe(6);
  });

  it('se falhar a meio, fica como estava', async () => {
    bd = abrirBdNode();
    await migrar(bd, MIGRACOES.slice(0, 2));
    await bd.executar("INSERT INTO acao VALUES (1, 'gasto', NULL, 1, 1, NULL); INSERT INTO acao_linha VALUES (1, 500, 1)");
    await expect(migrar(bd, [...MIGRACOES.slice(0, 2), 'DELETE FROM acao; CREATE TABLE erro (']))
      .rejects.toThrow();
    await expect(migrar(bd, [...MIGRACOES.slice(0, 2), 'DELETE FROM acao'])).rejects.toThrow('não ficaram inteiros');
    expect(await bd.ler('SELECT id FROM acao')).toEqual([{ id: 1 }]);
    expect(await bd.ler('PRAGMA user_version')).toEqual([{ user_version: 2 }]);
  });

  it('repõe uma cópia da versão anterior', async () => {
    const copia = abrirBdNode();
    await migrar(copia, MIGRACOES.slice(0, 2));
    await copia.executar("INSERT INTO acao VALUES (1, 'recebimento', NULL, 1, 1, NULL); INSERT INTO acao_linha VALUES (1, 1000, 1)");
    await mover('entra', 2000, 1);
    await criarConta(bd, 'Clube', 500, 2);
    await prepararCopia(copia);
    await substituirDados(bd, copia);
    expect(await saldos()).toEqual({ Meu: 1000 });
  });
});

describe('contas', () => {
  it('cada registo conta na sua, e juntas somam a carteira', async () => {
    await mover('entra', 5000, 1);
    const { contaId: clube } = await criarConta(bd, ' Clube ', 2000, 2);
    expect(await saldos()).toEqual({ Meu: 3000, Clube: 2000 });
    await mover('sai', 500, 3, clube);
    await mover('entra', 100, 4);
    await criarDivida(bd, { pessoa: 'Ana', sentido: 'devem_me', valor: 1000, conta: clube, troca: propor('sai', 1000, await lerCarteira(bd))! }, 5);
    expect(await saldos()).toEqual({ Meu: 3100, Clube: 500 });
    const [divida] = await lerDividas(bd);
    await registarPagamento(bd, divida!.id, 1000, { conta: clube, troca: propor('entra', 1000, await lerCarteira(bd))! }, 6);
    expect(await saldos()).toEqual({ Meu: 3100, Clube: 1500 });
    expect(total(await lerCarteira(bd))).toBe(4600);
  });

  it('uma conta pode ficar negativa se se gastar dinheiro de outra', async () => {
    await mover('entra', 2000, 1);
    await criarConta(bd, 'Clube', 1500, 2);
    await mover('sai', 1000, 3);
    expect(await saldos()).toEqual({ Meu: -500, Clube: 1500 });
  });

  it('a diferença de uma recontagem vai para a conta escolhida, mesmo se mudar depois', async () => {
    const entrou = await mover('entra', 2000, 1);
    const { contaId: clube } = await criarConta(bd, 'Clube', 500, 2);
    await gravarRecontagem(bd, { 1000: 1, 500: 1 }, 3);
    expect(await saldos()).toEqual({ Meu: 1000, Clube: 500 });
    await gravarRecontagem(bd, { 1000: 1 }, 4, clube);
    expect(await saldos()).toEqual({ Meu: 1000, Clube: 0 });
    // Afinal tinham entrado 30 €: a primeira recontagem passa a dar mais 10 € de falta.
    await editarRegisto(bd, entrou, { data: 1, descricao: '', valor: 3000, troca: { sai: {}, entra: { 1000: 3 } } }, AGORA);
    expect(await saldos()).toEqual({ Meu: 1000, Clube: 0 });
  });

  it('nomes: não repete, muda e recusa vazio', async () => {
    const { contaId } = await criarConta(bd, 'Clube', 0, 1);
    await expect(criarConta(bd, 'CLUBE', 0, 2)).rejects.toThrow('Já tens uma conta');
    await expect(criarConta(bd, 'meu', 0, 2)).rejects.toThrow('Já tens uma conta');
    await expect(criarConta(bd, '  ', 0, 2)).rejects.toThrow('Falta o nome');
    await mudarNomeDaConta(bd, contaId, 'Desbravadores');
    await mudarNomeDaConta(bd, contaId, 'desbravadores');
    await mudarNomeDaConta(bd, CONTA_INICIAL, 'Daniel');
    await expect(mudarNomeDaConta(bd, contaId, 'daniel')).rejects.toThrow('Já tens uma conta');
    expect(await saldos()).toEqual({ Daniel: 0, desbravadores: 0 });
  });

  it('não tira da primeira mais do que ela tem, e não cria nada', async () => {
    await mover('entra', 1000, 1);
    await expect(criarConta(bd, 'Clube', 1500, 2)).rejects.toThrow(/A conta Meu só tem 10,00.€/);
    expect(await saldos()).toEqual({ Meu: 1000 });
  });

  it('só se apaga a zero, e o histórico mantém-se', async () => {
    await mover('entra', 1000, 1);
    const { contaId: clube } = await criarConta(bd, 'Clube', 400, 2);
    await expect(apagarConta(bd, clube)).rejects.toThrow(/tem 4,00.€/);
    await expect(apagarConta(bd, CONTA_INICIAL)).rejects.toThrow('não se apaga');
    const { acaoId } = await transferir(bd, { de: clube, para: CONTA_INICIAL, valor: 400 }, 3);
    await apagarConta(bd, clube);
    expect(await saldos()).toEqual({ Meu: 1000 });
    expect((await lerHistorico(bd)).map(tituloDoItem)).toEqual(['Passei de Clube para Meu', 'Passei de Meu para Clube', 'Recebi']);
    // Se uma alteração lhe deixar dinheiro, volta a ver-se.
    await desfazer(bd, [acaoId]);
    expect(await saldos()).toEqual({ Meu: 600, Clube: 400 });
  });

  it('criar outra vez com o nome de uma apagada recupera-a', async () => {
    await mover('entra', 1000, 1);
    const { contaId } = await criarConta(bd, 'Clube', 400, 2);
    await transferir(bd, { de: contaId, para: CONTA_INICIAL, valor: 400 }, 3);
    await apagarConta(bd, contaId);
    await expect(mudarNomeDaConta(bd, CONTA_INICIAL, 'clube')).rejects.toThrow('Já tiveste');
    expect(await criarConta(bd, 'clube', 100, 4)).toMatchObject({ contaId });
    expect(await saldos()).toEqual({ Meu: 900, clube: 100 });
  });

  it('uma conta sem registos desaparece mesmo', async () => {
    const { contaId } = await criarConta(bd, 'Clube', 0, 1);
    await apagarConta(bd, contaId);
    expect(await bd.ler('SELECT id FROM conta')).toEqual([{ id: CONTA_INICIAL }]);
  });

  it('propõe a última conta usada', async () => {
    expect(await lerUltimaConta(bd)).toBe(CONTA_INICIAL);
    await mover('entra', 1000, 1);
    const { contaId: clube } = await criarConta(bd, 'Clube', 0, 2);
    await mover('entra', 500, 3, clube);
    await criarDivida(bd, { pessoa: 'Ana', sentido: 'devem_me', valor: 100 }, 4);
    await gravarRecontagem(bd, { 1000: 1, 200: 1 }, 5);
    expect(await lerUltimaConta(bd)).toBe(clube);
    await transferir(bd, { de: clube, para: CONTA_INICIAL, valor: 500 }, 6);
    await apagarConta(bd, clube);
    expect(await lerUltimaConta(bd)).toBe(CONTA_INICIAL);
  });
});

describe('transferências e histórico', () => {
  it('recusa valores e contas sem sentido', async () => {
    await mover('entra', 1000, 1);
    const { contaId: clube } = await criarConta(bd, 'Clube', 300, 2);
    await expect(transferir(bd, { de: clube, para: clube, valor: 100 }, 3)).rejects.toThrow('duas contas diferentes');
    await expect(transferir(bd, { de: clube, para: 1, valor: 301 }, 3)).rejects.toThrow(/só tem 3,00.€/);
    await expect(transferir(bd, { de: clube, para: 1, valor: 0 }, 3)).rejects.toThrow('maior do que zero');
    await expect(transferir(bd, { de: clube, para: 99, valor: 100 }, 3)).rejects.toThrow('já não existe');
  });

  it('muda e apaga uma transferência sem mexer nas notas', async () => {
    await mover('entra', 1000, 1);
    const { contaId: clube } = await criarConta(bd, 'Clube', 300, 2);
    const { contaId: turma } = await criarConta(bd, 'Turma', 0, 2);
    const notas = await lerCarteira(bd);
    const { acaoId } = await transferir(bd, { de: 1, para: clube, valor: 200, descricao: 'quota' }, 3);
    await editarRegisto(bd, acaoId, { data: 3, descricao: 'quotas', valor: 250, para: turma }, AGORA);
    expect(await saldos()).toEqual({ Meu: 450, Clube: 300, Turma: 250 });
    // As duas contas ao contrário, de uma vez.
    await editarRegisto(bd, acaoId, { data: 3, descricao: '', valor: 100, conta: turma, para: 1 }, AGORA);
    expect(await saldos()).toEqual({ Meu: 800, Clube: 300, Turma: -100 });
    await expect(editarRegisto(bd, acaoId, { data: 3, descricao: '', valor: 100, conta: 1, para: 1 }, AGORA)).rejects.toThrow('diferentes');
    await apagarRegisto(bd, acaoId);
    expect(await saldos()).toEqual({ Meu: 700, Clube: 300, Turma: 0 });
    expect(await lerCarteira(bd)).toEqual(notas);
  });

  it('mudar a conta de um registo antigo', async () => {
    await mover('entra', 1000, 1);
    const { contaId: clube } = await criarConta(bd, 'Clube', 0, 2);
    const gasto = await mover('sai', 500, 3, clube);
    const d = (await lerDetalhe(bd, gasto))!;
    expect(contaDoItem(d)).toBe('Clube');
    await editarRegisto(bd, gasto, { data: 3, descricao: 'x', valor: 500, troca: d.troca }, AGORA);
    expect(await saldos()).toEqual({ Meu: 1000, Clube: -500 });
    await editarRegisto(bd, gasto, { data: 3, descricao: 'x', valor: 500, troca: d.troca, conta: CONTA_INICIAL }, AGORA);
    expect(await saldos()).toEqual({ Meu: 500, Clube: 0 });
  });

  it('filtra por conta e procura pelo nome dela', async () => {
    await mover('entra', 1000, 1);
    const { contaId: clube } = await criarConta(bd, 'Clube', 300, 2);
    await mover('sai', 100, 3, clube);
    await criarDivida(bd, { pessoa: 'Ana', sentido: 'devem_me', valor: 100 }, 4);
    const itens = await lerHistorico(bd);
    const ver = (contaId: number | null, texto = '') => filtrarHistorico(itens, { texto, tipo: 'tudo', pessoaId: null, contaId }).map(tituloDoItem);
    expect(ver(clube)).toEqual(['Gastei', 'Passei de Meu para Clube']);
    expect(ver(CONTA_INICIAL)).toEqual(['Passei de Meu para Clube', 'Recebi']);
    expect(ver(null)).toHaveLength(4);
    expect(ver(null, 'clube')).toEqual(['Gastei', 'Passei de Meu para Clube']);
    expect(filtrarHistorico(itens, { texto: '3,00', tipo: 'transferencia', pessoaId: null })).toHaveLength(1);
  });

  it('as contas vão nas cópias', async () => {
    await mover('entra', 1000, 1);
    await criarConta(bd, 'Clube', 300, 2);
    const outra = abrirBdNode();
    await migrar(outra);
    await prepararCopia(bd);
    await substituirDados(outra, bd);
    expect((await resumirDados(outra)).contas).toEqual(await lerContas(bd));
    expect(await saldos(outra)).toEqual({ Meu: 700, Clube: 300 });
  });
});

it('muitas alterações ao acaso: as contas somam sempre a carteira', async () => {
  let semente = 7;
  const sorteio = (n: number) => (semente = (semente * 48271) % 2147483647) % n;
  await mover('entra', 50000, 1);
  await criarConta(bd, 'A', 1000, 2);
  await criarConta(bd, 'B', 2000, 3);
  let feitas = 0;
  let quando = 3;
  for (let volta = 0; volta < 300; volta++) {
    const contas = await lerContas(bd);
    const uma = () => contas[sorteio(contas.length)]!.id;
    const itens = await lerHistorico(bd);
    const alvo = itens[sorteio(itens.length)]!;
    const valor = 5 * (1 + sorteio(400));
    try {
      const escolha = sorteio(7);
      if (escolha <= 1) await mover(escolha ? 'sai' : 'entra', valor, ++quando, uma());
      else if (escolha === 2) await gravarRecontagem(bd, { ...(await lerCarteira(bd)), 500: sorteio(4) }, ++quando, uma());
      else if (escolha === 3) await transferir(bd, { de: uma(), para: uma(), valor }, ++quando);
      else if (escolha === 4) await apagarRegisto(bd, alvo.id);
      else {
        const d = (await lerDetalhe(bd, alvo.id))!;
        const troca = propor(alvo.tipo === 'gasto' ? 'sai' : 'entra', valor, d.carteiraAntes);
        await editarRegisto(bd, alvo.id, { data: d.data, descricao: '', valor, troca, contagem: { ...d.contagem, 500: sorteio(4) }, conta: uma(), para: uma() }, quando);
      }
      feitas++;
    } catch {
      // Recusado: a conferência abaixo confirma que nada ficou a meio.
    }
    const depois = await lerContas(bd);
    expect(depois.reduce((soma, c) => soma + c.saldo, 0)).toBe(total(await lerCarteira(bd)));
    // Outra forma de chegar aos saldos: somar o histórico.
    const conta = new Map<number, number>();
    for (const i of await lerHistorico(bd)) {
      conta.set(i.conta.id, (conta.get(i.conta.id) ?? 0) + (i.carteira ?? 0) - (i.transferencia?.valor ?? 0));
      if (i.transferencia) conta.set(i.transferencia.para.id, (conta.get(i.transferencia.para.id) ?? 0) + i.transferencia.valor);
    }
    for (const c of depois) expect(c.saldo).toBe(conta.get(c.id) ?? 0);
  }
  expect(feitas).toBeGreaterThan(150);
}, 60_000);
