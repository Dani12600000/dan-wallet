/** O que as páginas e os formulários têm em comum. */
import {
  CATEGORIAS,
  DENOMINACOES,
  NOTA_500,
  formatarEuros,
  lerContas,
  lerEuros,
  lerUltimaConta,
  type Bd,
  type Categoria,
  type Conta,
  type Direcao,
  type Pedida,
  type Quantidades,
  type Ref,
  type Sentido,
} from 'nucleo';
import { desenhoDaCategoria } from './graficos';
import { html, type Html } from './html';
import { linhaQuantidade, prepararNotas, type Notas, type Registada } from './notas';
import type { Separador } from './paginas';
import { lerRef, type Marcas } from './vista';

export interface Contexto {
  bd: Bd;
  marcas: Marcas;
  /** O que vem no endereço. */
  url: URLSearchParams;
  escondidos: boolean;
}

/** O que já estava no formulário, quando se está a calcular ou há algo a corrigir. */
export interface Escrito {
  campos: URLSearchParams;
  erro?: string;
  /** Foi pago a mais, e é preciso confirmar o que fazer com o resto. */
  excesso?: boolean;
}

export interface Formulario {
  titulo: string;
  separador: Separador;
  /** O que se vê com os valores escondidos, se o formulário não fizer sentido sem eles. */
  semValores?(c: Contexto): Promise<Html>;
  pagina(c: Contexto, escrito?: Escrito): Promise<Html>;
  /** O que se pede ao telemóvel. Dá erro se faltar alguma coisa. */
  ler(c: Contexto, campos: URLSearchParams): Promise<Pedida>;
  /** Para onde se vai depois de gravar. */
  depois(c: Contexto): string;
}

/** Uma dívida, um registo ou uma conta que já lá não está. */
export class NaoExiste extends Error {}

export const enderecoDo = (marcas: Marcas, acaoId: number) => `/registo?id=${encodeURIComponent(marcas.ref(acaoId))}`;
export const aEspera = (marcas: Marcas | undefined, acaoId: number) =>
  !!marcas?.aEspera.has(acaoId) && html`<small class="espera">à espera</small>`;

export function separadores<T extends string>(opcoes: Partial<Record<T, string>>, atual: T, endereco: (id: string) => string): Html {
  return html`<nav class="tipos">
    ${Object.entries(opcoes).map(([id, nome]) => html`<a href="${endereco(id)}" ${id === atual && html`aria-current="page"`}>${nome as string}</a>`)}
  </nav>`;
}

/** Os campos à esquerda e as notas e moedas à direita, que se refazem sozinhas ao escrever. */
export function emDuasColunas(
  { escondidos }: Contexto,
  acao: string,
  campos: Html,
  notas: Notas | Html | null,
  resumos: (string | Html | false | null)[],
  botao: string,
): Html {
  const daTroca = notas && 'resumo' in notas ? notas : null;
  return html`<form class="lado" method="post" action="${acao}" data-calcular>
    <section class="entrada">
      ${campos}
      <div id="resumo" data-calculado>
        ${resumos.map((r) => r && html`<p>${r}</p>`)} ${daTroca && html`<p class="${daTroca.problema ? 'erro' : 'suave'}">${daTroca.resumo}</p>`}
      </div>
      <p><button class="principal">${botao}</button></p>
    </section>
    <section id="notas" data-calculado>${daTroca ? !escondidos && daTroca.lista : (notas as Html | null)}</section>
  </form>`;
}

export function avisoDe(escrito: Escrito | undefined): Html | false {
  if (!escrito?.erro) return false;
  if (!escrito.excesso) return html`<p class="erro" role="alert">${escrito.erro}</p>`;
  // A tecla Enter usa o primeiro botão, e não pode ser o de confirmar.
  return html`<button hidden></button><div class="aviso" role="alert">
    <p>${escrito.erro} Queres registar o que há a mais como dívida ao contrário?</p>
    <button name="excesso" value="1">Sim, registar</button>
  </div>`;
}

export function contagem(contadas: Quantidades, com500: boolean): Html {
  return html`${DENOMINACOES.filter((d) => d !== NOTA_500 || com500).map((d) => linhaQuantidade('tem', d, contadas[d] ?? 0))}`;
}

export const campoValor = (escrito: string, foco = false) =>
  html`<label>Valor em euros <input name="valor" inputmode="decimal" required ${foco && 'autofocus'} autocomplete="off" placeholder="0,00" value="${escrito}" /></label>`;

export const opcao = (tipo: 'checkbox' | 'radio', nome: string, titulo: string, ligada: boolean, valor = 'on') =>
  html`<label class="opcao"><input type="${tipo}" name="${nome}" value="${valor}" ${ligada && 'checked'} ${tipo === 'radio' && 'required'} /> ${titulo}</label>`;

/** Em que se gastou. */
export function escolherCategoria(escolhida: Categoria | null): Html {
  const uma = (id: string, nome: string, desenho?: string) =>
    html`<label><input type="radio" name="categoria" value="${id}" ${id === (escolhida ?? '') && 'checked'} />${desenho && desenhoDaCategoria(desenho)}${nome}</label>`;
  return html`<fieldset class="categorias">
    <legend>Em quê (opcional)</legend>
    ${CATEGORIAS.map((c) => uma(c.id, c.nome, c.desenho))} ${uma('', 'Sem categoria')}
  </fieldset>`;
}

/** Não aparece enquanto só houver uma. */
export function escolherConta({ marcas }: Contexto, contas: Conta[], escolhida: Ref, titulo: string, nome = 'conta'): Html | false {
  return (
    contas.length > 1 &&
    html`<label>
      ${titulo}
      <select name="${nome}">
        ${contas.map((c) => html`<option value="${marcas.conta(c.id)}" ${marcas.conta(c.id) === escolhida && 'selected'}>${c.nome}</option>`)}
      </select>
    </label>`
  );
}

/** Aviso para quando a conta escolhida não chega para o que sai. */
export function contaNegativa({ marcas }: Contexto, contas: Conta[], escolhida: Ref, muda: number): Html | false {
  const conta = contas.length > 1 && contas.find((c) => marcas.conta(c.id) === escolhida);
  if (!conta || muda >= 0 || conta.saldo + muda >= 0) return false;
  return html`<span class="erro">${conta.nome} fica com ${formatarEuros(conta.saldo + muda)}, à custa das outras contas.</span>`;
}

export function refEscrita(campos: URLSearchParams | undefined, nome: string): Ref | null {
  const escrita = campos?.get(nome);
  return escrita ? lerRef(escrita) : null;
}

export const contaEscolhida = async ({ bd, marcas }: Contexto, campos?: URLSearchParams): Promise<Ref> =>
  refEscrita(campos, 'conta') ?? marcas.conta(await lerUltimaConta(bd));

/** Com uma conta só, o formulário não a mostra. */
export async function lerConta({ bd, marcas }: Contexto, campos: URLSearchParams): Promise<Ref> {
  return refEscrita(campos, 'conta') ?? marcas.conta((await lerContas(bd))[0]!.id);
}

export const notasDe = (bd: Bd, direcao: Direcao, valor: number, campos?: URLSearchParams, registada?: Registada) =>
  prepararNotas(bd, direcao, valor, campos, registada);

export function trocaDe(notas: Notas): { troca?: Notas['troca'] } {
  if (notas.problema) throw new Error(notas.problema);
  return notas.escolhida ? { troca: notas.troca } : {};
}

export async function lerTalvezCarteira(c: Contexto, direcao: Direcao, valor: number, campos: URLSearchParams) {
  if (!campos.has('mexe')) return { conta: null };
  return { conta: await lerConta(c, campos), ...trocaDe(await notasDe(c.bd, direcao, valor, campos)) };
}

export const texto = (campos: URLSearchParams, nome: string) => (campos.get(nome) ?? '').trim();

export function exigirValor(campos: URLSearchParams): number {
  const valor = lerEuros(campos.get('valor') ?? '');
  if (!valor) throw new Error('Escreve o valor, por exemplo 12,50.');
  return valor;
}

export function lerSentido(campos?: URLSearchParams): Sentido | null {
  const sentido = campos?.get('sentido');
  return sentido === 'devem_me' || sentido === 'eu_devo' ? sentido : null;
}

export function lerDataLimite(campos: URLSearchParams): string | null {
  const dia = campos.get('limite') || null;
  if (dia && !/^\d{4}-\d{2}-\d{2}$/.test(dia)) throw new Error('A data-limite não está certa.');
  return dia;
}

/** 1250 → "12,50", para preencher o campo com um valor que já existe. */
export const paraEscrever = (valor: number) => formatarEuros(valor).replace(/[\s€]/g, '');

/** Para os formulários que mostram o que há na carteira. */
export const avisoEscondidos = (voltar: string) => html`<div class="aviso">
  <p>Os valores estão escondidos. Para fazer isto tens de os voltar a mostrar.</p>
  <p><a class="botao" href="/mostrar?voltar=${encodeURIComponent(voltar)}">Mostrar os valores</a></p>
</div>`;

/** Um caminho desta página, para onde se pode voltar depois de um formulário. */
export const lerVoltar = (campos: URLSearchParams) => (/^\/(?![/\\])/.test(campos.get('voltar') ?? '') ? campos.get('voltar')! : '/');
