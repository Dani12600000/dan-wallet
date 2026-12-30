import {
  DENOMINACOES,
  NOTA_500,
  corrigirTroca,
  descreverTroca,
  formatarEuros,
  lerCarteira,
  lerMostrar500,
  nomeDenominacao,
  problemaDaTroca,
  propor,
  total,
  type Bd,
  type Denominacao,
  type Direcao,
  type Quantidades,
  type Troca,
} from 'nucleo';
import { html, type Html } from './html';

const VAZIA: Troca = { sai: {}, entra: {} };

/** O que já estava gravado, ao alterar um registo. */
export interface Registada {
  /** O que havia na carteira antes do registo. */
  carteira: Quantidades;
  corrigida: { valor: number; troca: Troca } | null;
}

export interface Notas {
  lista: Html;
  troca: Troca;
  /** Se foi mexida à mão. Se não, mais vale a app propor outra vez quando gravar. */
  escolhida: boolean;
  /** "Entregas 5,00 € certos", ou o que falta acertar. */
  resumo: string;
  problema: string | null;
}

/** As notas e moedas de um valor, com as correções que vêm do formulário. */
export async function prepararNotas(
  bd: Bd,
  direcao: Direcao,
  valor: number,
  campos?: URLSearchParams,
  registada?: Registada,
): Promise<Notas> {
  const [atual, mostrar500] = await Promise.all([lerCarteira(bd), lerMostrar500(bd)]);
  const carteira = registada?.carteira ?? atual;
  const proposta = propor(direcao, valor, carteira) ?? VAZIA;
  const para = `${direcao}/${valor}`;
  const lado = /^(sai|entra)_\d+$/.exec(campos?.get('mudou') ?? '')?.[1] as Direcao | undefined;

  let troca = registada?.corrigida?.valor === valor ? registada.corrigida.troca : proposta;
  let escolhida = false;
  // As correções só valem para o valor em que foram feitas.
  if (campos && campos.get('notas_de') === para && (lado || campos.get('corrigidas') === para)) {
    troca = { sai: lerQuantidades(campos, 'sai'), entra: lerQuantidades(campos, 'entra') };
    if (lado) troca = corrigirTroca(direcao, valor, troca, lado, troca[lado], carteira);
    escolhida = true;
  }

  const todas = campos?.get('todas') === '1';
  const grupo = (de: Direcao, titulo: string) => {
    if (de !== direcao && !todas && total(troca[de]) === 0 && total(troca[direcao]) <= valor) return null;
    const linhas = DENOMINACOES.filter((d) => {
      // As da proposta ficam à vista mesmo a zero, para as linhas não saltarem ao corrigir.
      if (troca[de][d] || proposta[de][d]) return true;
      if (!todas) return false;
      return de === 'sai' ? !!carteira[d] : d !== NOTA_500 || mostrar500;
    });
    return html`<h3>${titulo} <span class="num">${formatarEuros(total(troca[de]))}</span></h3>
      ${linhas.map((d) => linhaQuantidade(de, d, troca[de][d] ?? 0, de === 'sai' ? (carteira[d] ?? 0) : undefined))}`;
  };
  const problema = problemaDaTroca(direcao, valor, troca, carteira);
  return {
    troca,
    escolhida,
    problema,
    resumo: problema ?? descreverTroca(direcao, troca),
    lista: html`<h2 style="margin-top:0">Notas e moedas</h2>
      <input type="hidden" name="notas_de" value="${para}" />
      <input type="hidden" name="corrigidas" value="${escolhida && para}" />
      <input type="hidden" name="todas" value="${todas && '1'}" />
      ${direcao === 'sai'
        ? html`${grupo('sai', 'Entregas')} ${grupo('entra', 'Troco que recebes')}`
        : html`${grupo('entra', 'Recebes')} ${grupo('sai', 'Troco que dás')}`}
      ${!todas && html`<p><button type="button" id="outras" data-todas>Outras notas e moedas</button></p>`}`,
  };
}

/** Uma linha com menos, quantidade e mais. A tecla Tab salta os botões: no campo, as setas fazem o mesmo. */
export function linhaQuantidade(grupo: string, d: Denominacao, quantas: number, maximo = 9999): Html {
  const id = `${grupo}_${d}`;
  const nome = nomeDenominacao(d);
  return html`<div class="quantas">
    <label for="${id}">${nome}</label>
    <button type="button" tabindex="-1" id="${id}-menos" data-passo="-1" aria-label="Menos: ${nome}" ${quantas <= 0 && 'disabled'}>−</button>
    <input type="number" id="${id}" name="${id}" value="${quantas}" min="0" max="${maximo}" step="1" required />
    <button type="button" tabindex="-1" id="${id}-mais" data-passo="1" aria-label="Mais: ${nome}" ${quantas >= maximo && 'disabled'}>+</button>
    <span class="num">${formatarEuros(d * quantas)}</span>
  </div>`;
}

export function lerQuantidades(campos: URLSearchParams, grupo: string): Quantidades {
  const quantidades: Quantidades = {};
  for (const d of DENOMINACOES) {
    const texto = campos.get(`${grupo}_${d}`)?.trim();
    if (!texto) continue;
    if (!/^\d{1,5}$/.test(texto)) throw new Error(`"${texto}" não é uma quantidade de ${nomeDenominacao(d)}.`);
    if (Number(texto)) quantidades[d] = Number(texto);
  }
  return quantidades;
}
