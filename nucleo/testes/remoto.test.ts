import { beforeEach, describe, expect, it } from 'vitest';
import {
  MIGRACOES,
  acaoDaRef,
  contaDaRef,
  criarConta,
  desfazer,
  descreverRemoto,
  gravarMovimento,
  gravarRecontagem,
  gravarRemoto,
  lerCarteira,
  lerContas,
  lerDetalhe,
  lerDividas,
  lerHistorico,
  lerQr,
  escreverQr,
  imagemDaDivida,
  imagemDaPessoa,
  marcaDoRegisto,
  migrar,
  refDaAcao,
  substituirDados,
  total,
  type Bd,
  type RegistoRemoto,
} from '../src';
import { abrirBdNode } from './bdNode';

const AGORA = 1000;
let bd: Bd;
beforeEach(async () => {
  bd = abrirBdNode();
  await migrar(bd);
  await gravarRecontagem(bd, { 2000: 2, 1000: 1, 500: 1 }, 100);
});

const gasto = (mudancas: Partial<RegistoRemoto> = {}) =>
  ({ id: 'a', tipo: 'gasto', data: 200, valor: 1500, descricao: ' café ', conta: 1, ...mudancas }) as RegistoRemoto;
const divida = (mudancas: object = {}) =>
  ({
    id: 'd', tipo: 'divida', data: 200, valor: 1000, juros: 1000, descricao: '', sentido: 'devem_me', pessoa: 'Pai',
    dataLimite: null, conta: null, ...mudancas,
  }) as RegistoRemoto;
/** Grava e devolve o número da ação criada. */
const criar = async (r: RegistoRemoto) => (await gravarRemoto(bd, r, AGORA))!.acaoId!;
const quanto = async () => total(await lerCarteira(bd));

describe('gravar um registo do computador', () => {
  it('fica com a data, a descrição e a conta com que foi feito', async () => {
    const { contaId } = await criarConta(bd, 'Clube', 1500, 150);
    const id = await criar(gasto({ conta: contaId } as object));
    expect((await lerHistorico(bd, id))[0]).toMatchObject({ tipo: 'gasto', data: 200, descricao: 'café', carteira: -1500 });
    expect((await lerContas(bd)).map((c) => c.saldo)).toEqual([4000, 0]);
  });

  it('o mesmo nunca entra duas vezes, mesmo que seja desfeito ou venha ao mesmo tempo', async () => {
    const ids = await Promise.all([gravarRemoto(bd, gasto(), AGORA), gravarRemoto(bd, gasto(), AGORA)]);
    expect(ids.filter((i) => i !== null)).toHaveLength(1);
    expect(await quanto()).toBe(4000);
    await desfazer(bd, [ids.find((i) => i !== null)!.acaoId!]);
    expect(await gravarRemoto(bd, gasto(), AGORA)).toBeNull();
    expect(await quanto()).toBe(5500);
  });

  it('se já houve uma recontagem depois, não desconta o dinheiro outra vez', async () => {
    await gravarRecontagem(bd, { 2000: 2 }, 500);
    await gravarRemoto(bd, gasto(), AGORA);
    expect(await lerCarteira(bd)).toEqual({ 2000: 2 });
    expect((await lerHistorico(bd)).map((i) => i.carteira)).toEqual([null, -1500, 5500]);
  });

  it('não propõe notas que entretanto saíram', async () => {
    await gravarMovimento(bd, 'sai', { valor: 1500, troca: { sai: { 1000: 1, 500: 1 }, entra: {} } }, 300);
    await gravarRemoto(bd, gasto(), AGORA);
    expect(await lerCarteira(bd)).toEqual({ 2000: 1, 500: 1 });
  });

  it('se não houver dinheiro ou a conta já não existir, não grava nada e diz porquê', async () => {
    await expect(gravarRemoto(bd, gasto({ valor: 6000 } as object), AGORA)).rejects.toThrow('Só havia 55,00');
    await expect(gravarRemoto(bd, gasto({ conta: 9 } as object), AGORA)).rejects.toThrow('conta já não existe');
    await expect(gravarRemoto(bd, gasto({ valor: 0.5 } as object), AGORA)).rejects.toThrow();
    await expect(gravarRemoto(bd, divida({ valor: 9000, conta: 1 }), AGORA)).rejects.toThrow('Só havia');
    expect(await lerHistorico(bd)).toHaveLength(1);
    expect(await lerDividas(bd)).toEqual([]);
    // Não ficou marcado como recebido: corrigido o problema, ainda pode entrar.
    expect(await gravarRemoto(bd, gasto(), AGORA)).not.toBeNull();
  });

  it('dívidas, com e sem mexer na carteira', async () => {
    await gravarRemoto(bd, divida({ dataLimite: '2027-01-15' }), AGORA);
    expect((await lerDividas(bd))[0]).toMatchObject({ pessoa: 'Pai', falta: 2000, dataLimite: '2027-01-15', criadaEm: 200 });
    expect(await quanto()).toBe(5500);
    await gravarRemoto(bd, divida({ id: 'e', conta: 1 }), AGORA);
    expect(await quanto()).toBe(4500);
    await gravarRemoto(bd, divida({ id: 'f', conta: 1, sentido: 'eu_devo', juros: 0 }), AGORA);
    expect(await quanto()).toBe(5500);
  });

  it('um relógio adiantado no computador não cria registos no futuro', async () => {
    const id = await criar(gasto({ data: 99999 }));
    expect((await lerHistorico(bd, id))[0]!.data).toBe(AGORA);
  });

  it('desfazem-se vários de uma vez, mas só se forem os últimos', async () => {
    const a = await criar(gasto());
    const b = await criar(divida({ conta: 1 }));
    await expect(desfazer(bd, [a])).rejects.toThrow('última');
    await desfazer(bd, [a, b]);
    expect(await quanto()).toBe(5500);
    expect(await lerDividas(bd)).toEqual([]);
  });

  it('depois de repor uma cópia antiga, volta a poder entrar o que ela não tinha', async () => {
    const copia = abrirBdNode();
    await migrar(copia);
    await gravarRecontagem(copia, { 2000: 1 }, 100);
    await gravarRemoto(bd, gasto(), AGORA);
    await substituirDados(bd, copia);
    expect(await gravarRemoto(bd, gasto(), AGORA)).not.toBeNull();
  });
});

describe('mexer no que já existe', () => {
  const pagar = (mudancas: object = {}) =>
    ({
      id: 'p', tipo: 'pagamento', data: 300, divida: 'd', falta: 2000, pessoa: 'Pai', sentido: 'devem_me', valor: 500,
      descricao: '', conta: null, ...mudancas,
    }) as RegistoRemoto;
  const noRegisto = async (de: Bd, id: number) => ({ acao: await refDaAcao(de, id), visto: marcaDoRegisto((await lerDetalhe(de, id))!), titulo: 'x' });

  it('paga uma dívida em parte, toda ou a mais, e a carteira acompanha', async () => {
    await criar(divida());
    await criar(pagar());
    expect((await lerDividas(bd))[0]!.falta).toBe(1500);
    await criar(pagar({ id: 'q', falta: 1500, valor: 2000, conta: 1 }));
    expect((await lerDividas(bd)).map((d) => [d.sentido, d.falta])).toEqual(expect.arrayContaining([['devem_me', 0], ['eu_devo', 500]]));
    expect(await quanto()).toBe(7500);
  });

  it('se a dívida mudou no telemóvel, o pagamento não entra', async () => {
    await criar(divida());
    await criar(pagar());
    await expect(gravarRemoto(bd, pagar({ id: 'q' }), AGORA)).rejects.toThrow('mudou no telemóvel');
    await expect(gravarRemoto(bd, pagar({ id: 'q', divida: 'outra' }), AGORA)).rejects.toThrow('já não existe');
    expect((await lerDividas(bd))[0]!.falta).toBe(1500);
  });

  it('acrescenta valor com juros e com as notas escolhidas', async () => {
    await criar(divida());
    const extra = { tipo: 'extra', valor: 1000, juros: 1000, conta: 1, troca: { sai: { 2000: 1 }, entra: { 500: 2 } } };
    await criar(pagar(extra));
    expect((await lerDividas(bd))[0]!.falta).toBe(4000);
    expect(await lerCarteira(bd)).toEqual({ 2000: 1, 1000: 1, 500: 3 });
    const semNotas = pagar({ ...extra, id: 'q', falta: 4000, troca: { sai: { 5000: 1 }, entra: { 2000: 2 } } });
    await expect(gravarRemoto(bd, semNotas, AGORA)).rejects.toThrow('não tens na carteira');
  });

  it('uma recontagem vale para a hora em que foi feita', async () => {
    await gravarMovimento(bd, 'sai', { valor: 500, troca: { sai: { 500: 1 }, entra: {} } }, 400);
    await criar({ id: 'r', tipo: 'recontagem', data: 300, contadas: { 2000: 1, 500: 1 }, conta: 1, total: 2500 });
    expect(await lerCarteira(bd)).toEqual({ 2000: 1 });
  });

  it('altera e apaga, mas não o que entretanto mudou', async () => {
    const id = await criar(gasto());
    const visto = await noRegisto(bd, id);
    const alterar = (pedido: string, edicao: object) =>
      ({ id: pedido, tipo: 'alterar', data: 400, ...visto, edicao: { dia: '1970-01-01', descricao: 'chá', ...edicao } }) as RegistoRemoto;
    const troca = { sai: { 500: 1 }, entra: {} };
    expect(await gravarRemoto(bd, alterar('b', { valor: 500, troca }), AGORA)).toEqual({ acaoId: null });
    expect((await lerHistorico(bd, id))[0]).toMatchObject({ descricao: 'chá', carteira: -500 });
    await expect(gravarRemoto(bd, alterar('c', { valor: 1000, troca }), AGORA)).rejects.toThrow('mudou no telemóvel');

    const apagar = { id: 'e', tipo: 'apagar', data: 500, ...(await noRegisto(bd, id)), levaConsigo: 0 } as RegistoRemoto;
    await gravarRemoto(bd, apagar, AGORA);
    expect(await quanto()).toBe(5500);
    await expect(gravarRemoto(bd, { ...apagar, id: 'f' }, AGORA)).rejects.toThrow('já não existe');
  });

  it('não apaga uma dívida que ganhou registos entretanto', async () => {
    const id = await criar(divida());
    const apagar = { id: 'e', tipo: 'apagar', data: 500, ...(await noRegisto(bd, id)), levaConsigo: 0 } as RegistoRemoto;
    await criar(pagar());
    await expect(gravarRemoto(bd, apagar, AGORA)).rejects.toThrow('mudou no telemóvel');
  });

  it('o que se fez no computador com o telemóvel desligado dá o mesmo no telemóvel', async () => {
    const pc = abrirBdNode();
    await migrar(pc);
    await substituirDados(pc, bd);
    // O telemóvel continua a gravar, por isso os números das ações já não são os mesmos.
    await gravarMovimento(bd, 'entra', { valor: 200, troca: { sai: {}, entra: { 200: 1 } } }, 150);
    await gravarMovimento(bd, 'entra', { valor: 100, troca: { sai: {}, entra: { 100: 1 } } }, 160);

    const pedidos: RegistoRemoto[] = [];
    const fazer = async (r: RegistoRemoto) => {
      await gravarRemoto(pc, r, AGORA);
      pedidos.push(r);
    };
    await fazer(divida({ conta: 1 }));
    await fazer(pagar({ conta: 1 }));
    await fazer(gasto({ id: 'g', data: 350 }));
    const doGasto = (await acaoDaRef(pc, 'g'))!;
    const edicao = { dia: '1970-01-01', descricao: 'almoço', valor: 1000, troca: { sai: { 2000: 1 }, entra: { 1000: 1 } } };
    await fazer({ id: 'h', tipo: 'alterar', data: 400, ...(await noRegisto(pc, doGasto)), edicao });
    const doPagamento = (await acaoDaRef(pc, 'p'))!;
    await fazer({ id: 'i', tipo: 'apagar', data: 450, ...(await noRegisto(pc, doPagamento)), levaConsigo: 0 });

    for (const p of pedidos) await gravarRemoto(bd, p, AGORA);
    expect((await acaoDaRef(bd, 'g'))!).not.toBe(doGasto);
    const resumo = async (b: Bd) => [(await lerDividas(b)).map((d) => [d.pessoa, d.falta]), total(await lerCarteira(b))];
    expect(await resumo(pc)).toEqual([[['Pai', 2000]], 3500]);
    expect(await resumo(bd)).toEqual([[['Pai', 2000]], 3800]);
  });

  it('as contas criadas, usadas e apagadas no computador são as mesmas no telemóvel', async () => {
    const pc = abrirBdNode();
    await migrar(pc);
    await substituirDados(pc, bd);
    // No telemóvel, o número que a página deu a esta conta já é de outra.
    await criarConta(bd, 'Férias', 1000, 150);

    const pedidos: RegistoRemoto[] = [];
    const fazer = async (r: RegistoRemoto) => {
      await gravarRemoto(pc, r, AGORA);
      pedidos.push(r);
    };
    await fazer({ id: 'c', tipo: 'conta', data: 200, nome: ' Clube ', valor: 1500 });
    await fazer(gasto({ id: 'g', data: 210, conta: 'c', valor: 500 } as object));
    await fazer({ id: 't', tipo: 'transferencia', data: 220, de: 'c', para: 1, nomeDe: 'Clube', nomePara: 'Meu', valor: 200, descricao: '' });
    await fazer({ id: 'n', tipo: 'nome_conta', data: 230, conta: 'c', antes: 'Clube', nome: 'Desbravadores' });
    const edicao = { dia: '1970-01-01', descricao: 'lanche', valor: 1000, troca: { sai: { 1000: 1 }, entra: {} }, conta: 'c' };
    await fazer({ id: 'h', tipo: 'alterar', data: 240, ...(await noRegisto(pc, (await acaoDaRef(pc, 'g'))!)), edicao });
    await fazer({ id: 'v', tipo: 'conta', data: 250, nome: 'Vazia', valor: 0 });
    await fazer({ id: 'x', tipo: 'apagar_conta', data: 260, conta: 'v', nome: 'Vazia' });

    for (const p of pedidos) expect(await gravarRemoto(bd, p, AGORA)).not.toBeNull();
    const saldos = async (b: Bd) => Object.fromEntries((await lerContas(b)).map((c) => [c.nome, c.saldo]));
    expect(await saldos(pc)).toEqual({ Meu: 4200, Desbravadores: 300 });
    expect(await saldos(bd)).toEqual({ Meu: 3200, Férias: 1000, Desbravadores: 300 });
    expect((await contaDaRef(bd, 'c'))!.id).not.toBe((await contaDaRef(pc, 'c'))!.id);
    expect(await contaDaRef(bd, 'v')).toBeNull();
  });

  it('nas contas, recusa o que já não bate certo e só dá para desfazer o que se desfaz por inteiro', async () => {
    const fazer = (r: object) => gravarRemoto(bd, { data: 200, ...r } as RegistoRemoto, AGORA);
    expect(await fazer({ id: 'c', tipo: 'conta', nome: 'Clube', valor: 1500 })).toEqual({ acaoId: null });
    const [passei] = await lerHistorico(bd);
    expect(await refDaAcao(bd, passei!.id)).toBe('c');
    await expect(fazer({ id: 'd', tipo: 'conta', nome: 'clube', valor: 0 })).rejects.toThrow('Já tens');
    await expect(fazer({ id: 'd', tipo: 'nome_conta', conta: 'c', antes: 'Outro', nome: 'Novo' })).rejects.toThrow('mudou no telemóvel');
    await expect(fazer({ id: 'd', tipo: 'apagar_conta', conta: 'c', nome: 'Clube' })).rejects.toThrow('tem 15,00');
    await expect(fazer({ id: 'd', tipo: 'transferencia', de: 'c', para: 1, valor: 9000 })).rejects.toThrow('só tem 15,00');
    await expect(fazer({ id: 'd', tipo: 'transferencia', de: 'nada', para: 1, valor: 100 })).rejects.toThrow('já não existe');
    const { acaoId } = (await fazer({ id: 'e', tipo: 'transferencia', de: 'c', para: 1, valor: 1500 }))!;
    await desfazer(bd, [acaoId!]);
    expect((await lerContas(bd)).map((c) => c.saldo)).toEqual([4000, 1500]);
  });

  it('um pedido que a app não conhece não se grava', async () => {
    await expect(gravarRemoto(bd, { id: 'z', tipo: 'novo', data: 1 } as never, AGORA)).rejects.toThrow('Atualiza a app');
  });
});

it('atualiza os dados da 0.6.0 sem mudar nada', async () => {
  const antiga = abrirBdNode();
  await migrar(antiga, MIGRACOES.slice(0, 3));
  await gravarRecontagem(antiga, { 2000: 3 }, 1);
  const ler = async () => [await antiga.ler<object>('SELECT * FROM acao'), await antiga.ler<object>('SELECT * FROM acao_linha')];
  const antes = await ler();
  await migrar(antiga);
  expect(await ler()).toMatchObject(antes);
  expect((await lerHistorico(antiga))[0]).toMatchObject({ tipo: 'recontagem', carteira: 6000, categoria: null });
  expect(await antiga.ler('SELECT * FROM recebido')).toEqual([]);
});

it('a imagem diz o que falta e como lá se chegou', async () => {
  await criar(divida({ descricao: 'Livros' }));
  await criar(divida({ id: 'e', sentido: 'eu_devo', valor: 500, juros: 0 }));
  const dividas = await lerDividas(bd);
  const dele = dividas.find((d) => d.sentido === 'devem_me')!;
  expect(await imagemDaDivida(bd, dele.id)).toMatchObject({
    frase: 'Pai deve-me',
    valor: 2000,
    nota: 'Livros',
    linhas: [{ texto: 'Valor inicial', valor: 1000 }, { texto: 'Juros', nota: '01/01/1970', valor: 1000 }],
  });
  expect(await imagemDaPessoa(bd, dele.pessoaId)).toMatchObject({ frase: 'Pai deve-me', valor: 1500, linhas: [{ valor: 2000 }, { valor: -500 }] });
  expect(await imagemDaDivida(bd, 99)).toBeNull();
});

it('descreve cada registo, e o QR vai e volta', () => {
  const texto = (r: RegistoRemoto) => descreverRemoto(r).replace(/\s/g, ' ');
  expect(texto(gasto())).toBe('Gastei 15,00 €');
  expect(texto(divida())).toBe('Pai deve-me 20,00 €');
  expect(texto(divida({ sentido: 'eu_devo', juros: 0 }))).toBe('Devo 10,00 € a Pai');
  const destino = { endereco: '192.168.1.3', porta: 41870, chave: 'ab'.repeat(32) };
  expect(lerQr(escreverQr(destino))).toEqual(destino);
  expect(lerQr(escreverQr(destino).replace('carteira2', 'carteira1'))).toBeNull();
});
