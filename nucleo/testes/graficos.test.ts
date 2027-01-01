import { beforeEach, describe, expect, it } from 'vitest';
import {
  CONTA_INICIAL,
  criarConta,
  criarDivida,
  desenharFluxo,
  desenharSaldo,
  editarRegisto,
  filtrarHistorico,
  gravarMovimento,
  gravarRecontagem,
  gravarRemoto,
  lerCarteira,
  lerDetalhe,
  lerGraficos,
  lerHistorico,
  marcaDoRegisto,
  migrar,
  propor,
  type Bd,
  type Categoria,
  type Direcao,
  type TipoPeriodo,
} from '../src';
import { abrirBdNode } from './bdNode';

let bd: Bd;
beforeEach(async () => {
  bd = abrirBdNode();
  await migrar(bd);
});

const em = (ano: number, mes: number, dia: number, hora = 12) => new Date(ano, mes - 1, dia, hora).getTime();
const AGORA = em(2026, 12, 31, 20);
const mover = async (direcao: Direcao, valor: number, quando: number, categoria?: Categoria) =>
  (await gravarMovimento(bd, direcao, { valor, categoria, troca: propor(direcao, valor, await lerCarteira(bd))! }, quando)).acaoId;
const graficos = (tipo: TipoPeriodo = 'mes', recuo = 0, agora = AGORA) => lerGraficos(bd, { tipo, recuo }, agora);

describe('categorias', () => {
  it('um gasto pode ter uma, e um recebimento nunca', async () => {
    const entrada = await mover('entra', 2000, 1, 'comida');
    const gasto = await mover('sai', 500, 2, 'comida');
    const sem = await mover('sai', 500, 3);
    expect((await lerDetalhe(bd, entrada))!.categoria).toBeNull();
    expect((await lerDetalhe(bd, gasto))!.categoria).toBe('comida');
    expect((await lerDetalhe(bd, sem))!.categoria).toBeNull();
  });

  it('dá-se, muda-se e tira-se ao corrigir; sem dizer nada, fica a que estava', async () => {
    await mover('entra', 2000, 1);
    const id = await mover('sai', 500, 2);
    const corrigir = async (categoria?: Categoria | null) => {
      const r = (await lerDetalhe(bd, id))!;
      await editarRegisto(bd, id, { data: r.data, descricao: 'pão', valor: 500, troca: r.troca, categoria }, 10);
      return (await lerDetalhe(bd, id))!.categoria;
    };
    expect(await corrigir('comida')).toBe('comida');
    expect(await corrigir()).toBe('comida');
    expect(await corrigir('lazer')).toBe('lazer');
    expect(await corrigir(null)).toBeNull();
  });

  it('uma que esta versão não conhece conta como sem categoria', async () => {
    await mover('entra', 2000, 1);
    const id = await mover('sai', 500, 2);
    await bd.correr("UPDATE acao SET categoria = 'viagens' WHERE id = ?", [id]);
    expect((await lerDetalhe(bd, id))!.categoria).toBeNull();
  });

  it('o histórico encontra-os pela categoria', async () => {
    await mover('entra', 2000, 1);
    const id = await mover('sai', 500, 2, 'transportes');
    await mover('sai', 500, 3);
    const procurar = async (texto: string) => filtrarHistorico(await lerHistorico(bd), { texto, tipo: 'tudo', pessoaId: null }).map((i) => i.id);
    expect(await procurar('transp')).toEqual([id]);
    expect(await procurar('sem categoria')).toEqual([id + 1]);
  });

  it('vem do computador, ao gravar e ao corrigir, e muda a marca do registo', async () => {
    await mover('entra', 2000, 1);
    const pedido = { id: 'a', data: 2, tipo: 'gasto', valor: 500, descricao: '', conta: CONTA_INICIAL } as const;
    const { acaoId } = (await gravarRemoto(bd, { ...pedido, categoria: 'compras' }, 5))!;
    const visto = marcaDoRegisto((await lerDetalhe(bd, acaoId!))!);
    const edicao = { dia: '1970-01-01', descricao: '', valor: 500, troca: (await lerDetalhe(bd, acaoId!))!.troca, categoria: 'lazer' } as const;
    await gravarRemoto(bd, { id: 'b', data: 6, tipo: 'alterar', acao: 'a', visto, titulo: '', edicao }, 7);
    const depois = (await lerDetalhe(bd, acaoId!))!;
    expect(depois.categoria).toBe('lazer');
    expect(marcaDoRegisto(depois)).not.toBe(visto);
    await expect(gravarRemoto(bd, { id: 'c', data: 8, tipo: 'alterar', acao: 'a', visto, titulo: '', edicao }, 9)).rejects.toThrow(/mudou no telemóvel/);
  });

  it('os gastos de antes de haver categorias ficam sem ela, e a marca deles não muda', async () => {
    await mover('entra', 2000, 1);
    const marca = JSON.parse(marcaDoRegisto((await lerDetalhe(bd, await mover('sai', 500, 2)))!)) as unknown[];
    expect(marca).toHaveLength(9);
  });
});

describe('gráficos', () => {
  it('sem nada gravado não inventa nada', async () => {
    const g = await graficos();
    expect(g).toMatchObject({ titulo: 'Em dezembro gastaste', gastos: 0, comparacao: null, categorias: [], haAntes: false, haDepois: false });
    expect(g.saldo.pontos.map((p) => p.valor)).toEqual([0]);
    expect(desenharFluxo(g.fluxo, 300, 160)).toMatchObject({ entrou: '', saiu: '' });
    expect(desenharSaldo(g, 300, 160).linha).not.toMatch(/NaN|Infinity/);
  });

  it('para onde foi: junta por categoria, da maior para a menor e sem categoria no fim', async () => {
    await mover('entra', 20000, em(2026, 11, 1));
    await mover('sai', 9900, em(2026, 11, 30), 'lazer');
    await mover('sai', 4000, em(2026, 12, 1, 0));
    await mover('sai', 1000, em(2026, 12, 2), 'comida');
    await mover('sai', 500, em(2026, 12, 3), 'comida');
    await mover('sai', 2500, em(2026, 12, 4), 'compras');
    const g = await graficos();
    expect(g.gastos).toBe(8000);
    expect(g.categorias.map((c) => [c.nome, c.valor])).toEqual([['Compras', 2500], ['Comida', 1500], ['Sem categoria', 4000]]);
    expect(g.notaCategorias).toBe('Compras levou 31% do que gastaste');
  });

  it('um período a meio compara-se com o anterior até à mesma altura', async () => {
    await mover('entra', 20000, em(2026, 11, 1));
    await mover('sai', 1000, em(2026, 11, 5));
    await mover('sai', 5000, em(2026, 11, 25));
    await mover('sai', 3000, em(2026, 12, 5));
    expect((await graficos('mes', 0, em(2026, 12, 10))).comparacao).toMatch(/^Mais 20,00.€ do que em novembro, por esta altura$/);
    expect((await graficos('mes', 1, em(2027, 1, 10))).comparacao).toMatch(/^Menos 30,00.€ do que em novembro$/);
  });

  it('a 31, o mês anterior mais curto conta todo e este não conta duas vezes', async () => {
    await mover('entra', 20000, em(2027, 2, 1));
    await mover('sai', 1000, em(2027, 2, 28, 10));
    await mover('sai', 1000, em(2027, 3, 1, 10));
    expect((await graficos('mes', 0, em(2027, 3, 31))).comparacao).toBe('O mesmo que em fevereiro, por esta altura');
  });

  it('entrou e saiu: conta as dívidas pagas em dinheiro, mas não recontagens nem passagens entre contas', async () => {
    await mover('entra', 10000, em(2026, 8, 1));
    await mover('sai', 2000, em(2026, 12, 1));
    const antes = await lerCarteira(bd);
    await criarDivida(bd, { pessoa: 'Rita', sentido: 'devem_me', valor: 1000, troca: propor('sai', 1000, antes)! }, em(2026, 12, 2));
    await criarDivida(bd, { pessoa: 'Rui', sentido: 'devem_me', valor: 9000 }, em(2026, 12, 3));
    await gravarRecontagem(bd, { 5000: 1 }, em(2026, 12, 4));
    await criarConta(bd, 'Poupança', 1000, em(2026, 12, 5));
    const g = await graficos();
    expect(desenharFluxo(g.fluxo, 300, 160).rotulos.map((r) => r.texto)).toEqual(['jul', 'ago', 'set', 'out', 'nov', 'dez']);
    expect([g.entrou, g.saiu]).toEqual([0, 3000]);
    expect(g.fluxo[1]).toEqual({ mes: 'agosto', entrou: 10000, saiu: 0 });
    expect(g.fluxo[5]).toEqual({ mes: 'dezembro', entrou: 0, saiu: 3000 });
    expect(g.gastos).toBe(2000);
    expect(g.notaFluxo).toMatch(/^Saíram mais 30,00.€ do que entraram em dezembro\. Conta também o dinheiro das dívidas$/);
    expect(g.devemMe).toEqual({ total: 10000, pessoas: [{ nome: 'Rui', valor: 9000 }, { nome: 'Rita', valor: 1000 }] });
  });

  it('o dinheiro na carteira começa no que vinha de trás e acaba no que há', async () => {
    await mover('entra', 10000, em(2026, 11, 1));
    await mover('sai', 2000, em(2026, 12, 10));
    await gravarRecontagem(bd, { 5000: 1 }, em(2026, 12, 20));
    const g = await graficos();
    expect(g.saldo.pontos.map((p) => p.valor)).toEqual([10000, 8000, 5000]);
    expect(g.notaSaldo).toMatch(/^Agora tens 50,00.€$/);
    const novembro = await graficos('mes', 1);
    expect(novembro.saldo.pontos.map((p) => p.valor)).toEqual([0, 10000]);
    expect(novembro.notaSaldo).toMatch(/^Acabaste com 100,00.€$/);
    expect(novembro).toMatchObject({ haAntes: false, haDepois: true });
  });

  it('num dia com vários registos fica o que havia ao fim dele, e um toque no desenho diz quanto era', async () => {
    await mover('entra', 10000, em(2026, 12, 10, 9));
    await mover('sai', 4000, em(2026, 12, 10, 18));
    const g = await graficos();
    expect(g.saldo.pontos.map((p) => p.valor)).toEqual([0, 6000]);
    const { zonas } = desenharSaldo(g, 300, 160);
    expect(zonas.map((z) => z.valor)).toEqual([0, 6000]);
    expect(zonas[0]!.x + zonas[0]!.largura).toBeCloseTo(zonas[1]!.x);
  });

  it('6 meses e ano: os títulos, os meses e a passagem do ano', async () => {
    await mover('entra', 10000, em(2025, 1, 3));
    await mover('sai', 1000, em(2026, 1, 1, 0));
    const semestre = await graficos('semestre', 0, em(2027, 1, 1, 9));
    expect(semestre.titulo).toBe('De agosto a janeiro gastaste');
    expect(semestre.fluxo.map((m) => m.mes)).toEqual(['agosto', 'setembro', 'outubro', 'novembro', 'dezembro', 'janeiro']);
    const ano = await graficos('ano', 1, em(2027, 1, 1, 9));
    expect(ano).toMatchObject({ titulo: 'Em 2026 gastaste', gastos: 1000, haAntes: true });
    expect(ano.comparacao).toMatch(/^Mais 10,00.€ do que em 2025$/);
    expect(ano.fluxo).toHaveLength(12);
    expect((await graficos('ano', 2, em(2027, 1, 1, 9))).haAntes).toBe(false);
  });

  it('não compara com um período em que a carteira só começou a meio', async () => {
    await mover('entra', 10000, em(2026, 7, 1));
    await mover('sai', 1000, em(2026, 12, 1));
    expect((await graficos('semestre', 0, em(2027, 1, 1))).comparacao).toBeNull();
    expect((await graficos('mes', 0)).comparacao).not.toBeNull();
  });

  it('os desenhos cabem no espaço, com valores pequenos, grandes e no dia 1', async () => {
    for (const valor of [1, 99, 12345, 5_000_000]) {
      bd = abrirBdNode();
      await migrar(bd);
      await mover('entra', valor, em(2026, 12, 1, 0));
      for (const agora of [em(2026, 12, 1, 0), AGORA]) {
        const g = await graficos('mes', 0, agora);
        const saldo = desenharSaldo(g, 300, 160);
        const fluxo = desenharFluxo(g.fluxo, 300, 160);
        expect(saldo.linha + fluxo.entrou).not.toMatch(/NaN|Infinity/);
        expect(saldo.fim.y).toBeGreaterThanOrEqual(0);
        expect(saldo.fim.x).toBeLessThanOrEqual(300);
        for (const { escala } of [saldo, fluxo]) {
          expect(escala.length).toBeGreaterThan(1);
          expect(escala.length).toBeLessThan(6);
          expect(Math.min(...escala.map((e) => e.y))).toBeGreaterThanOrEqual(0);
        }
      }
    }
  });
});
