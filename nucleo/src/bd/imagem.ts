import { formatarData, formatarDia } from '../datas';
import type { Centimos } from '../dinheiro';
import { saldo, type Sentido } from '../dividas';
import type { Bd } from './bd';
import { lerDivida, lerPessoa, lerRegistos, nomeDoRegisto } from './dividas';

/** O que se lê na imagem de uma dívida, para enviar à pessoa. */
export interface ConteudoImagem {
  frase: string;
  /** null quando está tudo pago. */
  valor: Centimos | null;
  nota: string;
  linhas: { chave: number; texto: string; nota: string; valor: Centimos }[];
}

const juntar = (...partes: (string | null | false | undefined)[]) => partes.filter(Boolean).join(' · ');

function frase(nome: string, sentido: Sentido, paga: boolean): string {
  if (sentido === 'devem_me') return paga ? `${nome} já me pagou tudo` : `${nome} deve-me`;
  return paga ? `Já paguei tudo a ${nome}` : `Devo a ${nome}`;
}

export async function imagemDaDivida(bd: Bd, id: number): Promise<ConteudoImagem | null> {
  const divida = await lerDivida(bd, id);
  if (!divida) return null;
  const registos = await lerRegistos(bd, id);
  const paga = divida.falta === 0;
  return {
    frase: frase(divida.pessoa, divida.sentido, paga),
    valor: paga ? null : divida.falta,
    nota: juntar(divida.descricao, !paga && divida.dataLimite && `até ${formatarDia(divida.dataLimite)}`),
    linhas: registos.reverse().map((r) => ({
      chave: r.id,
      texto: nomeDoRegisto(r),
      nota: juntar(!r.juros && r.motivo, formatarData(r.data)),
      valor: r.tipo === 'pagamento' ? -r.valor : r.valor,
    })),
  };
}

/** O saldo com uma pessoa, a partir das dívidas por pagar. */
export async function imagemDaPessoa(bd: Bd, id: number): Promise<ConteudoImagem | null> {
  const pessoa = await lerPessoa(bd, id);
  if (!pessoa) return null;
  const final = saldo(pessoa.dividas);
  const sentido = final >= 0 ? 'devem_me' : 'eu_devo';
  return {
    frase: final === 0 ? `Contas certas com ${pessoa.nome}` : frase(pessoa.nome, sentido, false),
    valor: final === 0 ? null : Math.abs(final),
    nota: '',
    linhas: pessoa.dividas
      .filter((d) => d.falta > 0)
      .reverse()
      .map((d) => ({
        chave: d.id,
        texto: d.descricao ?? 'Dívida',
        nota: juntar(formatarData(d.criadaEm), d.dataLimite && `até ${formatarDia(d.dataLimite)}`),
        valor: d.sentido === sentido ? d.falta : -d.falta,
      })),
  };
}
