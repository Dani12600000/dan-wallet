import { saoValidas, somar, total, type Quantidades } from './carteira';
import { DENOMINACOES, formatarEuros, type Centimos, type Denominacao } from './dinheiro';

/** `sai`: o dinheiro vai da minha carteira. `entra`: vem para ela. */
export type Direcao = 'sai' | 'entra';

/** O que muda de mãos. Num gasto, `entra` é o troco; num recebimento, `sai` é o troco que dou. */
export interface Troca {
  sai: Quantidades;
  entra: Quantidades;
}

/** Acima disto as notas são raras, por isso não se sugerem. Podem escolher-se à mão. */
const MAIOR_SUGERIDA = 5000;

/**
 * Escolhe, do que há, o que dá exatamente `valor`; se não der, o que passa por
 * menos. Em caso de empate, usa menos notas e moedas. Devolve null se não chegar.
 *
 * Escolher sempre a maior primeiro falha: 0,60 € com 1 × 0,50 e 3 × 0,20.
 */
export function combinar(valor: Centimos, disponiveis: Quantidades): Quantidades | null {
  const tem = DENOMINACOES.filter((d) => (disponiveis[d] ?? 0) > 0);
  const soma = total(disponiveis);
  if (valor <= 0 || soma < valor) return null;

  // Na melhor escolha nenhuma peça está a mais, por isso o excesso é menor do que a maior.
  const limite = Math.min(soma, valor + tem[0]!);

  // Junta as iguais em grupos de 1, 2, 4… para não as experimentar uma a uma.
  const grupos: { d: Denominacao; quantas: number }[] = [];
  for (const d of tem) {
    let resto = Math.min(disponiveis[d]!, Math.floor(limite / d));
    for (let n = 1; resto > 0; n *= 2) {
      const quantas = Math.min(n, resto);
      grupos.push({ d, quantas });
      resto -= quantas;
    }
  }

  // pecas[v]: o menor número de notas e moedas que somam v.
  const pecas = new Float64Array(limite + 1).fill(Infinity);
  pecas[0] = 0;
  const usou = grupos.map(({ d, quantas }) => {
    const usado = new Uint8Array(limite + 1);
    const peso = d * quantas;
    for (let v = limite; v >= peso; v--) {
      const com = pecas[v - peso]! + quantas;
      if (com < pecas[v]!) {
        pecas[v] = com;
        usado[v] = 1;
      }
    }
    return usado;
  });

  let v = valor;
  while (pecas[v] === Infinity) v++;

  const escolha: Quantidades = {};
  for (let i = grupos.length - 1; i >= 0; i--) {
    if (!usou[i]![v]) continue;
    const { d, quantas } = grupos[i]!;
    escolha[d] = (escolha[d] ?? 0) + quantas;
    v -= d * quantas;
  }
  return escolha;
}

/** As notas e moedas mais simples para um valor que vem de fora, sem limite de quantidade. */
export function sugerirRecebido(valor: Centimos): Quantidades {
  const sugestao: Quantidades = {};
  let resto = valor;
  for (const d of DENOMINACOES) {
    if (d > MAIOR_SUGERIDA || resto < d) continue;
    sugestao[d] = Math.floor(resto / d);
    resto %= d;
  }
  return sugestao;
}

/** O troco para o que já se entregou ou recebeu. Vazio se não houver nada a devolver. */
export function sugerirTroco(direcao: Direcao, valor: Centimos, passado: Quantidades, carteira: Quantidades): Quantidades {
  const troco = total(passado) - valor;
  if (troco <= 0) return {};
  if (direcao === 'sai') return sugerirRecebido(troco);
  // O troco que eu dou tem de sair do que tenho, e só serve se for certo.
  const meu = combinar(troco, carteira);
  return meu && total(meu) === troco ? meu : {};
}

/** A proposta inicial. Devolve null se for para sair mais do que há na carteira. */
export function propor(direcao: Direcao, valor: Centimos, carteira: Quantidades): Troca | null {
  if (direcao === 'entra') return { entra: sugerirRecebido(valor), sai: {} };
  const sai = combinar(valor, carteira);
  return sai && { sai, entra: sugerirTroco('sai', valor, sai, carteira) };
}

/** Porque é que a troca não se pode gravar, ou null se estiver certa. */
export function problemaDaTroca(direcao: Direcao, valor: Centimos, troca: Troca, carteira: Quantidades): string | null {
  if (direcao === 'sai' && total(carteira) < valor) {
    return `Só tens ${formatarEuros(total(carteira))} na carteira. Faltam ${formatarEuros(valor - total(carteira))}.`;
  }
  if (!saoValidas(troca.sai) || !saoValidas(troca.entra)) return 'Há uma quantidade inválida.';
  if (DENOMINACOES.some((d) => (troca.sai[d] ?? 0) > (carteira[d] ?? 0))) {
    return 'Estás a entregar notas ou moedas que não tens na carteira.';
  }
  const liquido = direcao === 'sai' ? total(troca.sai) - total(troca.entra) : total(troca.entra) - total(troca.sai);
  if (liquido < valor) return `Assim dá ${formatarEuros(liquido)}. Faltam ${formatarEuros(valor - liquido)}.`;
  if (liquido > valor) return `Assim dá ${formatarEuros(liquido)}. Há ${formatarEuros(liquido - valor)} a mais.`;
  if (!saoValidas(somar(carteira, troca.entra))) return 'Ficavas com notas ou moedas a mais para a app contar.';
  return null;
}

const OUTRO_LADO = { sai: 'entra', entra: 'sai' } as const;

/**
 * Uma troca com outras quantidades num dos lados. Mudar o que se entrega ou
 * recebe refaz o troco; mudar o troco não mexe no resto.
 */
export function corrigirTroca(
  direcao: Direcao,
  valor: Centimos,
  troca: Troca,
  lado: Direcao,
  quantidades: Quantidades,
  carteira: Quantidades,
): Troca {
  const nova = { ...troca, [lado]: quantidades };
  if (lado === direcao) nova[OUTRO_LADO[direcao]] = sugerirTroco(direcao, valor, quantidades, carteira);
  return nova;
}

/** "Entregas 5,00 € e recebes 1,60 € de troco". */
export function descreverTroca(direcao: Direcao, troca: Troca): string {
  const passa = formatarEuros(total(troca[direcao]));
  const troco = total(troca[OUTRO_LADO[direcao]]);
  if (direcao === 'sai') return troco ? `Entregas ${passa} e recebes ${formatarEuros(troco)} de troco` : `Entregas ${passa} certos`;
  return troco ? `Recebes ${passa} e dás ${formatarEuros(troco)} de troco` : `Recebes ${passa} certos`;
}
