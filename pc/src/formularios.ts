import {
  DENOMINACOES,
  ErroExcesso,
  NOTA_500,
  acaoDaRef,
  calcularJuros,
  diaDe,
  diferenca,
  direcaoAoEmprestar,
  direcaoAoPagar,
  direcaoDoItem,
  dividaDaRef,
  dividirPagamento,
  formatarData,
  formatarDataHora,
  formatarDia,
  formatarDiferenca,
  formatarEuros,
  lerCarteira,
  lerContas,
  lerDetalhe,
  lerEuros,
  lerMexeCarteira,
  lerMostrar500,
  lerPessoas,
  lerRegistos,
  lerUltimaConta,
  limparNome,
  marcaDoRegisto,
  nomeDenominacao,
  tituloDoItem,
  total,
  valorDoItem,
  type Bd,
  type Conta,
  type DetalheRegisto,
  type Direcao,
  type Divida,
  type Pedida,
  type Quantidades,
  type Ref,
  type Sentido,
} from 'nucleo';
import { html, type Html } from './html';
import { lerQuantidades, linhaQuantidade, prepararNotas, type Notas, type Registada } from './notas';
import type { Separador } from './paginas';
import { lerRef, type Marcas } from './vista';

export interface Contexto {
  bd: Bd;
  marcas: Marcas;
  /** O que vem no endereço. */
  url: URLSearchParams;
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
  pagina(c: Contexto, escrito?: Escrito): Promise<Html>;
  /** O que se pede ao telemóvel. Dá erro se faltar alguma coisa. */
  ler(c: Contexto, campos: URLSearchParams): Promise<Pedida>;
  /** Para onde se vai depois de gravar. */
  depois(c: Contexto): string;
}

const TIPOS = { gasto: 'Gastei', recebimento: 'Recebi', divida: 'Dívida' } as const;

/** Uma dívida ou um registo que já lá não está. */
export class NaoExiste extends Error {}

/* ---------- Gastei, Recebi e Dívida ---------- */

const lerTipo = (url: URLSearchParams): keyof typeof TIPOS => {
  const tipo = url.get('tipo') ?? '';
  return tipo in TIPOS ? (tipo as keyof typeof TIPOS) : 'gasto';
};

const registar: Formulario = {
  titulo: 'Registar',
  separador: 'registar',
  depois: ({ url }) => `/registar?tipo=${lerTipo(url)}`,

  async ler({ bd, url }, campos) {
    const tipo = lerTipo(url);
    const valor = exigirValor(campos);
    const descricao = texto(campos, 'descricao');
    if (tipo !== 'divida') {
      const notas = await notasDe(bd, tipo === 'gasto' ? 'sai' : 'entra', valor, campos);
      return { tipo, valor, descricao, conta: await lerConta(bd, campos), ...trocaDe(notas) };
    }
    const pessoa = limparNome(texto(campos, 'pessoa'));
    if (!pessoa) throw new Error('Falta o nome da pessoa.');
    const sentido = lerSentido(campos);
    if (!sentido) throw new Error('Escolhe quem deve a quem.');
    const dataLimite = lerDataLimite(campos);
    if (dataLimite && dataLimite < diaDe(Date.now())) throw new Error('A data-limite já passou.');
    const juros = campos.has('juros') ? calcularJuros(valor) : 0;
    const daCarteira = await lerTalvezCarteira(bd, direcaoAoEmprestar(sentido), valor, campos);
    return { tipo, pessoa, sentido, valor, juros, descricao, dataLimite, ...daCarteira };
  },

  async pagina({ bd, url }, escrito) {
    const tipo = lerTipo(url);
    const divida = tipo === 'divida';
    const campos = escrito?.campos;
    const valorDe = (nome: string) => campos?.get(nome) ?? '';
    const [contas, conta, pessoas, mexe] = await Promise.all([
      lerContas(bd),
      contaEscolhida(bd, campos),
      lerPessoas(bd),
      campos ? campos.has('mexe') : lerMexeCarteira(bd),
    ]);
    const valor = lerEuros(valorDe('valor'));
    const sentido = lerSentido(campos);
    const direcao = divida ? sentido && direcaoAoEmprestar(sentido) : tipo === 'gasto' ? 'sai' : 'entra';
    const notas = valor && direcao && (!divida || mexe) ? await notasDe(bd, direcao, valor, campos) : null;
    const juros = divida && valor && campos?.has('juros') ? calcularJuros(valor) : 0;
    return html`<h1>Registar</h1>
      ${separadores(TIPOS, tipo, (id) => `/registar?tipo=${id}`)}
      ${emDuasColunas(
        `/registar?tipo=${tipo}`,
        html`${avisoDe(escrito)}
          ${divida &&
          html`<fieldset>
            <legend>Quem deve a quem</legend>
            ${opcao('radio', 'sentido', '↓ Deve-me', sentido === 'devem_me', 'devem_me')} ${opcao('radio', 'sentido', '↑ Eu devo', sentido === 'eu_devo', 'eu_devo')}
          </fieldset>`}
          ${campoValor(valorDe('valor'), true)}
          ${divida &&
          html`<label>Pessoa <input name="pessoa" required list="pessoas" autocomplete="off" value="${valorDe('pessoa')}" /></label>
            <datalist id="pessoas">${pessoas.map((p) => html`<option value="${p.nome}"></option>`)}</datalist>`}
          <label>Descrição (opcional) <input name="descricao" autocomplete="off" value="${valorDe('descricao')}" /></label>
          ${divida &&
          html`<label>Pagar até (opcional) <input type="date" name="limite" min="${diaDe(Date.now())}" value="${valorDe('limite')}" /></label>
            ${opcao('checkbox', 'juros', 'Com juros', !!campos?.has('juros'))} ${opcao('checkbox', 'mexe', 'Mexeu na carteira', mexe)}`}
          ${escolherConta(contas, conta, divida ? 'Conta, se mexeu na carteira' : 'Conta')}`,
        notas,
        juros && valor ? `Com ${formatarEuros(juros)} de juros, a dívida fica em ${formatarEuros(valor + juros)}.` : null,
        'Gravar',
      )}`;
  },
};

/* ---------- Recontar ---------- */

const recontar: Formulario = {
  titulo: 'Recontar',
  separador: 'carteira',
  depois: () => '/carteira',

  async ler({ bd }, campos) {
    const contadas = lerQuantidades(campos, 'tem');
    return { tipo: 'recontagem', contadas, total: total(contadas), conta: await lerConta(bd, campos) };
  },

  async pagina({ bd }, escrito) {
    const campos = escrito?.campos;
    const [registada, mostrar500, contas, conta] = await Promise.all([
      lerCarteira(bd),
      lerMostrar500(bd),
      lerContas(bd),
      campos ? contaEscolhida(bd, campos) : 1,
    ]);
    const contadas = campos ? lerQuantidades(campos, 'tem') : registada;
    const acerto = diferenca(registada, contadas);
    const mudaram = DENOMINACOES.filter((d) => acerto[d]);
    const muda = total(contadas) - total(registada);
    return html`<h1>Recontar</h1>
      <p class="suave">Escreve quantas notas e moedas tens. A diferença aparece ao lado, antes de gravares.</p>
      <form class="lado" method="post" action="/recontar" data-calcular>
        <section id="contagem" data-calculado>${contagem(contadas, mostrar500 || !!registada[NOTA_500])}</section>
        <section class="entrada">
          ${avisoDe(escrito)}
          <div id="resumo" data-calculado>
            <table>
              <tbody>
                <tr><td>Estava registado</td><td class="num">${formatarEuros(total(registada))}</td></tr>
                <tr><td>Contaste</td><td class="num">${formatarEuros(total(contadas))}</td></tr>
                <tr><td><strong>Diferença</strong></td><td class="num"><strong>${formatarDiferenca(muda)}</strong></td></tr>
                ${mudaram.map(
                  (d) => html`<tr class="suave"><td>${acerto[d]! > 0 ? `mais ${acerto[d]}` : `menos ${-acerto[d]!}`} de ${nomeDenominacao(d)}</td><td class="num">${formatarDiferenca(acerto[d]! * d)}</td></tr>`,
                )}
              </tbody>
            </table>
            ${mudaram.length === 0 && html`<p class="suave">Igual ao que estava registado.</p>`}
          </div>
          ${escolherConta(contas, conta, 'De que conta é a diferença?')}
          <p class="botoes"><button class="principal">Gravar contagem</button> <a class="botao" href="/carteira">Cancelar</a></p>
        </section>
      </form>`;
  },
};

/* ---------- Pagar uma dívida ou acrescentar-lhe valor ---------- */

type Fazer = 'tudo' | 'parte' | 'extra';

const lerFazer = (url: URLSearchParams, d: Divida): Fazer => {
  const fazer = url.get('fazer');
  if (d.falta === 0 || fazer === 'extra') return 'extra';
  return fazer === 'parte' ? 'parte' : 'tudo';
};

const exigirDivida = async ({ bd, url }: Contexto): Promise<Divida> => {
  const divida = await dividaDaRef(bd, lerRef(url.get('id')));
  if (!divida) throw new NaoExiste('Esta dívida já não existe.');
  return divida;
};

const naDivida: Formulario = {
  titulo: 'Dívida',
  separador: 'dividas',
  depois: ({ url }) => `/divida?id=${encodeURIComponent(url.get('id') ?? '')}`,

  async ler(c, campos) {
    const d = await exigirDivida(c);
    const fazer = lerFazer(c.url, d);
    // O que faltava quando a página se abriu. Se já não for isso, o pedido é recusado.
    const falta = Number(campos.get('falta'));
    const valor = fazer === 'tudo' ? falta : exigirValor(campos);
    const { excesso } = dividirPagamento(d.falta, valor);
    if (fazer === 'parte' && excesso > 0 && !campos.has('excesso')) throw new ErroExcesso(d.falta, excesso);
    const direcao = fazer === 'extra' ? direcaoAoEmprestar(d.sentido) : direcaoAoPagar(d.sentido);
    const comum = {
      divida: lerRef(c.url.get('id')),
      falta,
      pessoa: d.pessoa,
      sentido: d.sentido,
      valor,
      descricao: texto(campos, 'descricao'),
      ...(await lerTalvezCarteira(c.bd, direcao, valor, campos)),
    };
    if (fazer !== 'extra') return { tipo: 'pagamento', ...comum };
    return { tipo: 'extra', juros: campos.has('juros') ? calcularJuros(valor) : 0, ...comum };
  },

  async pagina(c, escrito) {
    const d = await exigirDivida(c);
    const { bd } = c;
    const id = encodeURIComponent(c.url.get('id') ?? '');
    const fazer = lerFazer(c.url, d);
    const campos = escrito?.campos;
    const [contas, conta, mexe] = await Promise.all([
      lerContas(bd),
      contaEscolhida(bd, campos),
      campos ? campos.has('mexe') : lerMexeCarteira(bd),
    ]);
    const pagou = d.sentido === 'devem_me' ? 'Pagou' : 'Paguei';
    const opcoes = { ...(d.falta > 0 && { tudo: `${pagou} tudo`, parte: `${pagou} parte` }), extra: 'Acrescentar valor' };
    const valor = fazer === 'tudo' ? d.falta : lerEuros(campos?.get('valor') ?? '');
    const direcao = fazer === 'extra' ? direcaoAoEmprestar(d.sentido) : direcaoAoPagar(d.sentido);
    const notas = valor && mexe ? await notasDe(bd, direcao, valor, campos) : null;
    const juros = fazer === 'extra' && valor && campos?.has('juros') ? calcularJuros(valor) : 0;
    const passaA = fazer === 'extra' && valor ? d.falta + valor + juros : null;
    const { abate } = dividirPagamento(d.falta, valor ?? 0);
    return html`${await detalheDaDivida(bd, d, c.marcas)}
      <h2>O que aconteceu?</h2>
      ${separadores(opcoes, fazer, (f) => `/divida?id=${id}&fazer=${f}`)}
      ${emDuasColunas(
        `/divida?id=${id}&fazer=${fazer}`,
        html`${avisoDe(escrito)}
          <input type="hidden" name="falta" value="${campos?.get('falta') ?? d.falta}" />
          ${fazer !== 'tudo' && campoValor(campos?.get('valor') ?? '', true)}
          <label>Motivo (opcional) <input name="descricao" autocomplete="off" value="${campos?.get('descricao')}" /></label>
          ${fazer === 'extra' && opcao('checkbox', 'juros', 'Com juros', !!campos?.has('juros'))} ${opcao('checkbox', 'mexe', 'Mexeu na carteira', mexe)}
          ${escolherConta(contas, conta, 'Conta, se mexeu na carteira')}`,
        notas,
        passaA !== null
          ? `${juros ? `Com ${formatarEuros(juros)} de juros, a` : 'A'} dívida passa a ${formatarEuros(passaA)}.`
          : fazer === 'parte' && valor
            ? `Ficam a faltar ${formatarEuros(d.falta - abate)}.`
            : null,
        fazer === 'tudo' ? `${pagou} tudo (${formatarEuros(d.falta)})` : 'Gravar',
      )}`;
  },
};

/** O que falta e os registos de uma dívida. Também serve para ver as de uma cópia antiga. */
export async function detalheDaDivida(bd: Bd, d: Divida, marcas?: Marcas): Promise<Html> {
  const registos = await lerRegistos(bd, d.id);
  const nota = [d.descricao, `desde ${formatarData(d.criadaEm)}`, d.dataLimite && `até ${formatarDia(d.dataLimite)}`];
  const nomes = { inicial: 'Valor inicial', extra: 'Valor extra', pagamento: 'Pagamento' };
  return html`<div id="divida" data-vivo>
    <h1>${d.pessoa}</h1>
    <p class="${d.sentido}">${d.sentido === 'devem_me' ? '↓ Deve-me' : '↑ Eu devo'}</p>
    <p class="total">${d.falta === 0 ? 'Paga' : formatarEuros(d.falta)}</p>
    <p class="suave">${nota.filter(Boolean).join(' · ')}</p>
    <table>
      <tbody>
        ${registos.map((r) => {
          const nome = html`${r.juros ? 'Juros' : nomes[r.tipo]}${r.motivo && !r.juros && ` · ${r.motivo}`}`;
          return html`<tr>
            <td class="junto">${formatarDataHora(r.data)}</td>
            <td>${marcas ? html`<a href="${enderecoDo(marcas, r.acaoId)}">${nome}</a> ${aEspera(marcas, r.acaoId)}` : nome}</td>
            <td class="num">${r.tipo === 'pagamento' ? '−' : '+'}${formatarEuros(r.valor)}</td>
          </tr>`;
        })}
      </tbody>
    </table>
  </div>`;
}

/* ---------- Alterar ou apagar um registo ---------- */

const exigirRegisto = async ({ bd, url }: Contexto): Promise<DetalheRegisto> => {
  const id = await acaoDaRef(bd, lerRef(url.get('id')));
  const registo = id === null ? null : await lerDetalhe(bd, id);
  if (!registo) throw new NaoExiste('Este registo já não existe.');
  return registo;
};

const valorGravado = (r: DetalheRegisto) => r.divida?.valor ?? r.transferencia?.valor ?? Math.abs(r.carteira ?? 0);
const jurosDe = (r: DetalheRegisto, valor: number) =>
  // Se o valor não mudou, os juros ficam como foram combinados na altura.
  r.divida?.juros && valor === r.divida.valor ? r.divida.juros : calcularJuros(valor);
const registadaDe = (r: DetalheRegisto): Registada => ({
  carteira: r.carteiraAntes,
  corrigida: r.troca && { valor: valorGravado(r), troca: r.troca },
});

export function pedirParaApagar(registo: DetalheRegisto, acao: Ref, visto = marcaDoRegisto(registo)): Pedida {
  return { tipo: 'apagar', acao, visto, titulo: descreverRegisto(registo), levaConsigo: registo.levaConsigo };
}

const noRegisto: Formulario = {
  titulo: 'Registo',
  separador: 'historico',
  depois: () => '/historico',

  async ler(c, campos) {
    const r = await exigirRegisto(c);
    const acao = lerRef(c.url.get('id'));
    const visto = campos.get('visto') ?? '';
    if (campos.has('apagar')) return pedirParaApagar(r, acao, visto);

    const dia = texto(campos, 'dia');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) throw new Error('Falta a data.');
    if (dia > diaDe(Date.now())) throw new Error('A data não pode ser no futuro.');
    const comum = { tipo: 'alterar', acao, visto, titulo: descreverRegisto(r) } as const;
    const base = { dia, descricao: texto(campos, 'descricao'), conta: await lerConta(c.bd, campos, r.conta.id) };
    if (r.tipo === 'recontagem') return { ...comum, edicao: { ...base, contagem: lerQuantidades(campos, 'tem') } };

    const valor = exigirValor(campos);
    if (r.transferencia) return { ...comum, edicao: { ...base, valor, para: Number(campos.get('para')) } };
    const mexe = !r.divida || campos.has('mexe');
    const notas = mexe ? await notasDe(c.bd, direcaoDoItem(r), valor, campos, registadaDe(r)) : null;
    if (notas?.problema) throw new Error(notas.problema);
    return {
      ...comum,
      edicao: {
        ...base,
        valor,
        juros: campos.has('juros') ? jurosDe(r, valor) : 0,
        dataLimite: lerDataLimite(campos),
        troca: notas && notas.troca,
        excessoComoDivida: campos.has('excesso'),
      },
    };
  },

  async pagina(c, escrito) {
    const r = await exigirRegisto(c);
    const { divida, transferencia } = r;
    const id = encodeURIComponent(c.url.get('id') ?? '');
    const campos = escrito?.campos;
    const recontagem = r.tipo === 'recontagem';
    const nova = r.tipo === 'divida_nova';
    const visto = campos?.get('visto') ?? marcaDoRegisto(r);
    const contas = await lerContas(c.bd);
    const conta = Number(campos?.get('conta')) || r.conta.id;
    const comJuros = campos ? campos.has('juros') : !!divida?.juros;
    const mexe = campos ? campos.has('mexe') : r.troca !== null;
    const escritoOu = (nome: string, gravado: string | null | undefined) => campos?.get(nome) ?? gravado ?? '';
    const textoValor = escritoOu('valor', paraEscrever(valorGravado(r)));
    const valor = lerEuros(textoValor);
    const usaNotas = !recontagem && !transferencia && (!divida || mexe);
    const notas = valor && usaNotas ? await notasDe(c.bd, direcaoDoItem(r), valor, campos, registadaDe(r)) : null;
    const contadas = campos && recontagem ? lerQuantidades(campos, 'tem') : (r.contagem ?? {});
    const alterado = r.alteradaEm !== null && ` · alterado em ${formatarDataHora(r.alteradaEm)}`;
    return html`<h1>${tituloDoItem(r)} ${aEspera(c.marcas, r.id)}</h1>
      <p class="suave">${formatarDataHora(r.data)}${alterado}</p>
      ${emDuasColunas(
        `/registo?id=${id}`,
        html`${avisoDe(escrito)}
          <input type="hidden" name="visto" value="${visto}" />
          ${!recontagem && campoValor(textoValor)}
          <label>${divida && !nova ? 'Motivo' : 'Descrição'} <input name="descricao" autocomplete="off" value="${escritoOu('descricao', nova ? divida?.descricao : r.descricao)}" /></label>
          <label>Data <input type="date" name="dia" required max="${diaDe(Date.now())}" value="${escritoOu('dia', diaDe(r.data))}" /></label>
          ${nova && html`<label>Pagar até (opcional) <input type="date" name="limite" value="${escritoOu('limite', r.dataLimite)}" /></label>`}
          ${divida && r.tipo !== 'divida_pagamento' && opcao('checkbox', 'juros', 'Com juros', comJuros)}
          ${divida && opcao('checkbox', 'mexe', 'Mexeu na carteira', mexe)}
          ${escolherConta(contas, conta, transferencia ? 'De' : recontagem ? 'De que conta é a diferença' : 'Conta')}
          ${transferencia && escolherConta(contas, Number(campos?.get('para')) || transferencia.para.id, 'Para', 'para')}`,
        notas ?? (recontagem ? html`<h2 style="margin-top:0">Contaste ${formatarEuros(total(contadas))}</h2>${contagem(contadas, !!contadas[NOTA_500] || (await lerMostrar500(c.bd)))}` : null),
        comJuros && divida && valor && r.tipo !== 'divida_pagamento' ? `Juros: ${formatarEuros(jurosDe(r, valor))}.` : null,
        'Gravar alterações',
      )}
      <details class="apagar" id="apagar">
        <summary><span>Apagar este registo</span></summary>
        <form method="post" action="/registo?id=${id}">
          <input type="hidden" name="visto" value="${visto}" />
          <p>${descreverRegisto(r)}. ${aoApagar(r)} Depois de entrar no telemóvel, não dá para desfazer.</p>
          <button class="perigo" name="apagar" value="1">Apagar</button>
        </form>
      </details>`;
  },
};

function aoApagar(r: DetalheRegisto): string {
  const outros = r.levaConsigo;
  if (outros > 0) return `Apaga a dívida toda, com ${outros === 1 ? 'mais 1 registo' : `mais ${outros} registos`}, e o que mexeram na carteira.`;
  return r.transferencia ? 'O dinheiro volta à conta de onde saiu.' : 'O que mexeu na carteira ou na dívida deixa de contar.';
}

export function descreverRegisto(r: DetalheRegisto): string {
  return `${tituloDoItem(r)}: ${formatarEuros(r.contagem ? total(r.contagem) : Math.abs(valorDoItem(r)))}`;
}

export const FORMULARIOS: Record<string, Formulario> = {
  '/registar': registar,
  '/recontar': recontar,
  '/divida': naDivida,
  '/registo': noRegisto,
};

/* ---------- Peças comuns ---------- */

export const enderecoDo = (marcas: Marcas, acaoId: number) => `/registo?id=${encodeURIComponent(marcas.ref(acaoId))}`;
export const aEspera = (marcas: Marcas | undefined, acaoId: number) =>
  !!marcas?.aEspera.has(acaoId) && html`<small class="espera">à espera</small>`;

function separadores<T extends string>(opcoes: Partial<Record<T, string>>, atual: T, endereco: (id: string) => string): Html {
  return html`<nav class="tipos">
    ${Object.entries(opcoes).map(([id, nome]) => html`<a href="${endereco(id)}" ${id === atual && html`aria-current="page"`}>${nome as string}</a>`)}
  </nav>`;
}

/** Os campos à esquerda e as notas e moedas à direita, que se refazem sozinhas ao escrever. */
function emDuasColunas(acao: string, campos: Html, notas: Notas | Html | null, resumo: string | null, botao: string): Html {
  const daTroca = notas && 'resumo' in notas ? notas : null;
  return html`<form class="lado" method="post" action="${acao}" data-calcular>
    <section class="entrada">
      ${campos}
      <div id="resumo" data-calculado>
        ${resumo && html`<p>${resumo}</p>`} ${daTroca && html`<p class="${daTroca.problema ? 'erro' : 'suave'}">${daTroca.resumo}</p>`}
      </div>
      <p><button class="principal">${botao}</button></p>
    </section>
    <section id="notas" data-calculado>${daTroca ? daTroca.lista : (notas as Html | null)}</section>
  </form>`;
}

function avisoDe(escrito: Escrito | undefined): Html | false {
  if (!escrito?.erro) return false;
  if (!escrito.excesso) return html`<p class="erro" role="alert">${escrito.erro}</p>`;
  // A tecla Enter usa o primeiro botão, e não pode ser o de confirmar.
  return html`<button hidden></button><div class="aviso" role="alert">
    <p>${escrito.erro} Queres registar o que há a mais como dívida ao contrário?</p>
    <button name="excesso" value="1">Sim, registar</button>
  </div>`;
}

function contagem(contadas: Quantidades, com500: boolean): Html {
  return html`${DENOMINACOES.filter((d) => d !== NOTA_500 || com500).map((d) => linhaQuantidade('tem', d, contadas[d] ?? 0))}`;
}

const campoValor = (escrito: string, foco = false) =>
  html`<label>Valor em euros <input name="valor" inputmode="decimal" required ${foco && 'autofocus'} autocomplete="off" placeholder="0,00" value="${escrito}" /></label>`;

const opcao = (tipo: 'checkbox' | 'radio', nome: string, titulo: string, ligada: boolean, valor = 'on') =>
  html`<label class="opcao"><input type="${tipo}" name="${nome}" value="${valor}" ${ligada && 'checked'} ${tipo === 'radio' && 'required'} /> ${titulo}</label>`;

function escolherConta(contas: Conta[], escolhida: number, titulo: string, nome = 'conta'): Html | false {
  return (
    contas.length > 1 &&
    html`<label>
      ${titulo}
      <select name="${nome}">
        ${contas.map((c) => html`<option value="${c.id}" ${c.id === escolhida && 'selected'}>${c.nome}</option>`)}
      </select>
    </label>`
  );
}

const contaEscolhida = async (bd: Bd, campos?: URLSearchParams) => Number(campos?.get('conta')) || lerUltimaConta(bd);

/** Com uma conta só, o formulário não a mostra. */
async function lerConta(bd: Bd, campos: URLSearchParams, omissao?: number): Promise<number> {
  return Number(campos.get('conta')) || (omissao ?? (await lerContas(bd))[0]!.id);
}

const notasDe = (bd: Bd, direcao: Direcao, valor: number, campos?: URLSearchParams, registada?: Registada) =>
  prepararNotas(bd, direcao, valor, campos, registada);

function trocaDe(notas: Notas): { troca?: Notas['troca'] } {
  if (notas.problema) throw new Error(notas.problema);
  return notas.escolhida ? { troca: notas.troca } : {};
}

async function lerTalvezCarteira(bd: Bd, direcao: Direcao, valor: number, campos: URLSearchParams) {
  if (!campos.has('mexe')) return { conta: null };
  return { conta: await lerConta(bd, campos), ...trocaDe(await notasDe(bd, direcao, valor, campos)) };
}

const texto = (campos: URLSearchParams, nome: string) => (campos.get(nome) ?? '').trim();

function exigirValor(campos: URLSearchParams): number {
  const valor = lerEuros(campos.get('valor') ?? '');
  if (!valor) throw new Error('Escreve o valor, por exemplo 12,50.');
  return valor;
}

function lerSentido(campos?: URLSearchParams): Sentido | null {
  const sentido = campos?.get('sentido');
  return sentido === 'devem_me' || sentido === 'eu_devo' ? sentido : null;
}

function lerDataLimite(campos: URLSearchParams): string | null {
  const dia = campos.get('limite') || null;
  if (dia && !/^\d{4}-\d{2}-\d{2}$/.test(dia)) throw new Error('A data-limite não está certa.');
  return dia;
}

/** 1250 → "12,50", para preencher o campo com um valor que já existe. */
const paraEscrever = (valor: number) => formatarEuros(valor).replace(/[\s€]/g, '');
