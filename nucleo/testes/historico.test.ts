import { beforeEach, describe, expect, it } from 'vitest';
import {
  DENOMINACOES,
  acrescentarExtra,
  apagarRegisto,
  criarDivida,
  editarRegisto,
  filtrarHistorico,
  gravarMovimento,
  gravarRecontagem,
  lerCarteira,
  lerDetalhe,
  lerDia,
  lerDivida,
  lerDividas,
  lerHistorico,
  lerPessoas,
  migrar,
  mudarDia,
  propor,
  registarPagamento,
  tituloDoItem,
  total,
  type Bd,
  type Direcao,
  type FiltroTipo,
} from '../src';
import { abrirBdNode } from './bdNode';

const AGORA = 1000;
let bd: Bd;
beforeEach(async () => {
  bd = abrirBdNode();
  await migrar(bd);
});

const mover = async (direcao: Direcao, valor: number, quando: number, descricao = '') =>
  (await gravarMovimento(bd, direcao, { valor, descricao, troca: propor(direcao, valor, await lerCarteira(bd))! }, quando)).acaoId;
const retrato = async () => JSON.stringify(await Promise.all(['acao', 'acao_linha', 'contagem_linha', 'pessoa', 'divida', 'divida_registo'].map((t) => bd.ler(`SELECT * FROM ${t}`))));

describe('apagar', () => {
  it('um gasto devolve o dinheiro', async () => {
    await mover('entra', 2000, 1);
    const gasto = await mover('sai', 2000, 2);
    await apagarRegisto(bd, gasto);
    expect(await lerCarteira(bd)).toEqual({ 2000: 1 });
  });

  it('recusa se uma quantidade ficasse negativa, e diz onde', async () => {
    const recebido = await mover('entra', 2000, 1);
    await mover('sai', 2000, 2);
    const antes = await retrato();
    await expect(apagarRegisto(bd, recebido)).rejects.toThrow(/Ficavas com -1 de 20.€ em "Gastei"/);
    expect(await retrato()).toBe(antes);
  });

  it('recusa mesmo que a carteira voltasse a ficar positiva mais tarde', async () => {
    const recebido = await mover('entra', 2000, 1);
    await mover('sai', 2000, 2);
    await mover('entra', 2000, 3);
    await expect(apagarRegisto(bd, recebido)).rejects.toThrow('Ficavas com');
  });

  it('uma recontagem posterior mantém o que foi contado e muda só o acerto', async () => {
    const recebido = await mover('entra', 2000, 1);
    const { acaoId } = await gravarRecontagem(bd, { 2000: 1, 500: 1 }, 2);
    expect((await lerDetalhe(bd, acaoId))!.carteira).toBe(500);
    await apagarRegisto(bd, recebido);
    expect(await lerCarteira(bd)).toEqual({ 2000: 1, 500: 1 });
    expect((await lerDetalhe(bd, acaoId))!.carteira).toBe(2500);
  });

  it('a criação de uma dívida leva os registos dela, e as dívidas do excesso', async () => {
    const { acaoId, dividaId } = await criarDivida(bd, { pessoa: 'Pai', sentido: 'devem_me', valor: 700 }, 1);
    await acrescentarExtra(bd, dividaId, 100, {}, 2);
    await registarPagamento(bd, dividaId, 1000, { excessoComoDivida: true }, 3);
    const contraria = (await lerDividas(bd)).find((d) => d.sentido === 'eu_devo')!;
    await registarPagamento(bd, contraria.id, 50, {}, 4);
    await criarDivida(bd, { pessoa: 'Ana', sentido: 'eu_devo', valor: 300 }, 5);
    expect((await lerDetalhe(bd, acaoId))!.levaConsigo).toBe(3);
    await apagarRegisto(bd, acaoId);
    expect((await lerPessoas(bd)).map((p) => p.nome)).toEqual(['Ana']);
    expect(await lerHistorico(bd)).toHaveLength(1);
  });

  it('recusa apagar um extra que já foi pago', async () => {
    const { dividaId } = await criarDivida(bd, { pessoa: 'João', sentido: 'devem_me', valor: 1000 }, 1);
    const { acaoId } = await acrescentarExtra(bd, dividaId, 500, {}, 2);
    await registarPagamento(bd, dividaId, 1200, {}, 3);
    await expect(apagarRegisto(bd, acaoId)).rejects.toThrow(/João ficava com 2,00.€ pagos a mais/);
    expect((await lerDivida(bd, dividaId))!.falta).toBe(300);
  });
});

describe('editar', () => {
  it('um gasto: valor, notas, descrição e data', async () => {
    await mover('entra', 2500, 10);
    const gasto = await mover('sai', 500, 20, 'café');
    const { carteiraAntes, troca } = (await lerDetalhe(bd, gasto))!;
    expect(carteiraAntes).toEqual({ 2000: 1, 500: 1 });
    expect(troca).toEqual({ sai: { 500: 1 }, entra: {} });
    await editarRegisto(bd, gasto, { data: 15, descricao: 'almoço', valor: 1200, troca: propor('sai', 1200, carteiraAntes) }, AGORA);
    expect(await lerCarteira(bd)).toEqual({ 500: 2, 200: 1, 100: 1 });
    expect(await lerDetalhe(bd, gasto)).toMatchObject({ descricao: 'almoço', data: 15, carteira: -1200, alteradaEm: AGORA });
  });

  it('não deixa passar um gasto para antes de ter o dinheiro', async () => {
    await mover('entra', 2000, 10);
    const gasto = await mover('sai', 2000, 20);
    const troca = { sai: { 2000: 1 }, entra: {} };
    const antes = await retrato();
    await expect(editarRegisto(bd, gasto, { data: 5, descricao: '', valor: 2000, troca }, AGORA)).rejects.toThrow(/^Com a data de .*: Só tens 0,00/);
    await expect(editarRegisto(bd, gasto, { data: AGORA + 1, descricao: '', valor: 2000, troca }, AGORA)).rejects.toThrow('futuro');
    expect(await retrato()).toBe(antes);
  });

  it('uma recontagem', async () => {
    const { acaoId } = await gravarRecontagem(bd, { 500: 2 }, 1);
    await mover('sai', 500, 2);
    await editarRegisto(bd, acaoId, { data: 1, descricao: '', contagem: { 500: 3, 5: 1 } }, AGORA);
    expect(await lerCarteira(bd)).toEqual({ 500: 2, 5: 1 });
    await expect(editarRegisto(bd, acaoId, { data: 1, descricao: '', contagem: { 200: 1 } }, AGORA)).rejects.toThrow('Ficavas com -1');
  });

  it('uma dívida nova: juros, prazo e passar a mexer na carteira', async () => {
    await mover('entra', 2000, 1);
    const { acaoId, dividaId } = await criarDivida(bd, { pessoa: 'Pai', sentido: 'devem_me', valor: 1000, juros: 1000 }, 2);
    await editarRegisto(
      bd,
      acaoId,
      { data: 2, descricao: 'Gasóleo', valor: 2000, juros: 0, dataLimite: '2027-01-01', troca: { sai: { 2000: 1 }, entra: {} } },
      AGORA,
    );
    expect(await lerDivida(bd, dividaId)).toMatchObject({ falta: 2000, descricao: 'Gasóleo', dataLimite: '2027-01-01' });
    expect(await lerCarteira(bd)).toEqual({});
    await editarRegisto(bd, acaoId, { data: 2, descricao: '', valor: 1000, juros: 1000 }, AGORA);
    expect(await lerDivida(bd, dividaId)).toMatchObject({ falta: 2000, descricao: null, dataLimite: null });
    expect(await lerCarteira(bd)).toEqual({ 2000: 1 });
    expect(await lerDetalhe(bd, acaoId)).toMatchObject({ divida: { valor: 1000, juros: 1000 }, troca: null });
  });

  it('não baixa uma dívida para menos do que já foi pago', async () => {
    const { acaoId, dividaId } = await criarDivida(bd, { pessoa: 'Pai', sentido: 'devem_me', valor: 1000 }, 1);
    await registarPagamento(bd, dividaId, 800, {}, 2);
    await expect(editarRegisto(bd, acaoId, { data: 1, descricao: '', valor: 500 }, AGORA)).rejects.toThrow(/3,00.€ pagos a mais/);
  });

  it('um pagamento: cria, muda e retira o excesso', async () => {
    const { dividaId } = await criarDivida(bd, { pessoa: 'João', sentido: 'devem_me', valor: 700 }, 1);
    const { acaoId } = await registarPagamento(bd, dividaId, 500, {}, 2);
    const mudar = (valor: number, excessoComoDivida = false) =>
      editarRegisto(bd, acaoId, { data: 2, descricao: '', valor, excessoComoDivida }, AGORA);
    const faltas = async () => (await lerDividas(bd)).map((d) => d.falta).sort((a, b) => a - b);

    await expect(mudar(1000)).rejects.toThrow(/Só faltavam 7,00.€/);
    await mudar(1000, true);
    expect(await faltas()).toEqual([0, 300]);
    expect((await lerDetalhe(bd, acaoId))!.divida!.valor).toBe(1000);
    await mudar(900);
    expect(await faltas()).toEqual([0, 200]);

    const contraria = (await lerDividas(bd)).find((d) => d.sentido === 'eu_devo')!;
    const pago = await registarPagamento(bd, contraria.id, 100, {}, 3);
    await expect(mudar(600)).rejects.toThrow('já tem outros registos');
    await apagarRegisto(bd, pago.acaoId);
    await mudar(600);
    expect(await faltas()).toEqual([100]);
  });
});

it('muitas alterações ao acaso: as contas batem sempre certo', async () => {
  let semente = 11;
  const sorteio = (n: number) => (semente = (semente * 48271) % 2147483647) % n;
  let quando = 0;
  let feitas = 0;
  let recusadas = 0;
  for (let volta = 0; volta < 400; volta++) {
    const carteira = await lerCarteira(bd);
    const itens = await lerHistorico(bd);
    const abertas = (await lerDividas(bd)).filter((d) => d.falta > 0);
    const alvo = itens[sorteio(itens.length || 1)];
    const valor = 5 * (1 + sorteio(600));
    const antes = await retrato();
    try {
      switch (sorteio(9)) {
        case 0:
          await mover('entra', valor, ++quando);
          break;
        case 1:
        case 2:
          // Gasta quase tudo, para as alterações seguintes esbarrarem no limite.
          await mover('sai', Math.max(5, total(carteira) - 5 * sorteio(3)), ++quando);
          break;
        case 3:
          await gravarRecontagem(bd, { ...carteira, 500: sorteio(4), 20: sorteio(5) }, ++quando);
          break;
        case 4:
          await criarDivida(bd, { pessoa: 'ABC'[sorteio(3)]!, sentido: sorteio(2) ? 'devem_me' : 'eu_devo', valor, juros: sorteio(2) * 100 }, ++quando);
          break;
        case 5:
          if (abertas[0]) await registarPagamento(bd, abertas[0].id, valor, { excessoComoDivida: true }, ++quando);
          break;
        case 6:
          if (alvo) await apagarRegisto(bd, alvo.id);
          break;
        default: {
          if (!alvo) break;
          const d = (await lerDetalhe(bd, alvo.id))!;
          const direcao = alvo.tipo === 'gasto' ? 'sai' : 'entra';
          const troca = alvo.divida ? null : propor(direcao, valor, d.carteiraAntes);
          await editarRegisto(
            bd,
            alvo.id,
            { data: sorteio(2) ? d.data : 1 + sorteio(quando), descricao: '', valor, troca, contagem: { ...d.contagem, 500: sorteio(4) }, excessoComoDivida: true },
            quando,
          );
        }
      }
      feitas++;
    } catch {
      recusadas++;
      expect(await retrato()).toBe(antes);
    }

    // Refaz a carteira de raiz, passo a passo, e compara com o que está gravado.
    const atual = new Map<number, number>();
    for (const a of await bd.ler<{ id: number; tipo: string }>('SELECT id, tipo FROM acao ORDER BY data, id')) {
      for (const l of await bd.ler<{ d: number; n: number }>('SELECT denominacao AS d, diferenca AS n FROM acao_linha WHERE acao_id = ?', [a.id])) {
        atual.set(l.d, (atual.get(l.d) ?? 0) + l.n);
        expect(atual.get(l.d)).toBeGreaterThanOrEqual(0);
      }
      if (a.tipo !== 'recontagem') continue;
      for (const c of await bd.ler<{ d: number; q: number }>('SELECT denominacao AS d, quantidade AS q FROM contagem_linha WHERE acao_id = ?', [a.id])) {
        expect(atual.get(c.d) ?? 0).toBe(c.q);
      }
    }
    const lida = await lerCarteira(bd);
    for (const d of DENOMINACOES) expect(lida[d] ?? 0).toBe(atual.get(d) ?? 0);
    for (const d of await lerDividas(bd)) expect(d.falta).toBeGreaterThanOrEqual(0);
    expect(await bd.ler('SELECT id FROM acao WHERE tipo LIKE \'divida%\' AND id NOT IN (SELECT acao_id FROM divida_registo)')).toEqual([]);
  }
  // Para o teste valer, tem de haver muitas de cada.
  expect(feitas).toBeGreaterThan(200);
  expect(recusadas).toBeGreaterThan(20);
}, 60_000);

it('pesquisa e filtros', async () => {
  await mover('entra', 2000, 1, 'Mesada');
  await mover('sai', 340, 2, 'Café da manhã');
  const { dividaId } = await criarDivida(bd, { pessoa: 'João', sentido: 'devem_me', valor: 1000, juros: 1000, descricao: 'Gasóleo' }, 3);
  await registarPagamento(bd, dividaId, 500, {}, 4);
  await criarDivida(bd, { pessoa: 'Ana', sentido: 'eu_devo', valor: 700 }, 5);
  const itens = await lerHistorico(bd);
  const joao = itens.find((i) => i.divida?.pessoa === 'João')!.divida!.pessoaId;
  const ver = (texto: string, tipo: FiltroTipo = 'tudo', pessoaId: number | null = null) =>
    filtrarHistorico(itens, { texto, tipo, pessoaId }).map(tituloDoItem);

  expect(ver('')).toEqual(['Fiquei a dever a Ana', 'João pagou-me', 'João ficou a dever-me', 'Gastei', 'Recebi']);
  expect(ver('CAFE')).toEqual(['Gastei']);
  expect(ver('3,40')).toEqual(['Gastei']);
  expect(ver('20,00')).toEqual(['João ficou a dever-me', 'Recebi']);
  expect(ver('gasoleo joao')).toHaveLength(2);
  expect(ver('', 'divida', joao)).toEqual(['João pagou-me', 'João ficou a dever-me']);
  expect(ver('', 'recebimento')).toEqual(['Recebi']);
  expect(ver('nada disto')).toEqual([]);
});

it('datas do passado', () => {
  expect(lerDia('31/12', '2026-12-30', true)).toBe('2025-12-31');
  expect(lerDia('29/12', '2026-12-30', true)).toBe('2026-12-29');
  const agora = new Date(2026, 11, 30, 10, 0).getTime();
  const ontem = new Date(2026, 11, 29, 22, 15).getTime();
  expect(mudarDia(ontem, '2026-12-01', agora)).toBe(new Date(2026, 11, 1, 22, 15).getTime());
  expect(mudarDia(ontem, '2026-12-30', agora)).toBe(agora);
});
