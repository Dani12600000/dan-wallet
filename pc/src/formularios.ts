import {
  CONTA_INICIAL,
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
  jurosAoAlterar,
  lerCarteira,
  lerCategoria,
  lerContas,
  lerDetalhe,
  lerEuros,
  lerJuros,
  lerMexeCarteira,
  lerMostrar500,
  lerPessoas,
  lerRegistos,
  lerUltimaConta,
  limparNome,
  marcaDoRegisto,
  nomeDenominacao,
  nomeDoRegisto,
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
import { lerQuantidades, type Registada } from './notas';
import {
  NaoExiste,
  aEspera,
  avisoDe,
  avisoEscondidos,
  campoValor,
  contaEscolhida,
  contaNegativa,
  contagem,
  emDuasColunas,
  enderecoDo,
  escolherCategoria,
  escolherConta,
  exigirValor,
  lerConta,
  lerDataLimite,
  lerSentido,
  lerTalvezCarteira,
  notasDe,
  opcao,
  paraEscrever,
  refEscrita,
  separadores,
  texto,
  trocaDe,
  type Contexto,
  type Formulario,
} from './pecas';
import { lerRef, type Marcas } from './vista';

const TIPOS = { gasto: 'Gastei', recebimento: 'Recebi', divida: 'Dívida' } as const;

/* ---------- Gastei, Recebi e Dívida ---------- */

const lerTipo = (url: URLSearchParams): keyof typeof TIPOS => {
  const tipo = url.get('tipo') ?? '';
  return tipo in TIPOS ? (tipo as keyof typeof TIPOS) : 'gasto';
};

const registar: Formulario = {
  titulo: 'Registar',
  separador: 'registar',
  depois: ({ url }) => `/registar?tipo=${lerTipo(url)}`,

  async ler(c, campos) {
    const { bd } = c;
    const tipo = lerTipo(c.url);
    const valor = exigirValor(campos);
    const descricao = texto(campos, 'descricao');
    if (tipo !== 'divida') {
      const notas = await notasDe(bd, tipo === 'gasto' ? 'sai' : 'entra', valor, campos);
      const categoria = tipo === 'gasto' ? { categoria: lerCategoria(campos.get('categoria')) } : {};
      return { tipo, valor, descricao, ...categoria, conta: await lerConta(c, campos), ...trocaDe(notas) };
    }
    const pessoa = limparNome(texto(campos, 'pessoa'));
    if (!pessoa) throw new Error('Falta o nome da pessoa.');
    const sentido = lerSentido(campos);
    if (!sentido) throw new Error('Escolhe quem deve a quem.');
    const dataLimite = lerDataLimite(campos);
    if (dataLimite && dataLimite < diaDe(Date.now())) throw new Error('A data-limite já passou.');
    const juros = campos.has('juros') ? calcularJuros(valor, await lerJuros(bd)) : 0;
    const daCarteira = await lerTalvezCarteira(c, direcaoAoEmprestar(sentido), valor, campos);
    return { tipo, pessoa, sentido, valor, juros, descricao, dataLimite, ...daCarteira };
  },

  async pagina(c, escrito) {
    const { bd, url } = c;
    const tipo = lerTipo(url);
    const divida = tipo === 'divida';
    const campos = escrito?.campos;
    // A pessoa pode vir da ficha dela.
    const valorDe = (nome: string) => (campos ?? url).get(nome) ?? '';
    const [contas, conta, pessoas, regra, mexe] = await Promise.all([
      lerContas(bd),
      contaEscolhida(c, campos),
      lerPessoas(bd),
      lerJuros(bd),
      campos ? campos.has('mexe') : lerMexeCarteira(bd),
    ]);
    const valor = lerEuros(valorDe('valor'));
    const sentido = lerSentido(campos);
    const direcao = divida ? sentido && direcaoAoEmprestar(sentido) : tipo === 'gasto' ? 'sai' : 'entra';
    const notas = valor && direcao && (!divida || mexe) ? await notasDe(bd, direcao, valor, campos) : null;
    const juros = divida && valor && campos?.has('juros') ? calcularJuros(valor, regra) : 0;
    return html`<h1>Registar</h1>
      ${separadores(TIPOS, tipo, (id) => `/registar?tipo=${id}`)}
      ${emDuasColunas(
        c,
        `/registar?tipo=${tipo}`,
        html`${avisoDe(escrito)}
          ${divida &&
          html`<fieldset>
            <legend>Quem deve a quem</legend>
            ${opcao('radio', 'sentido', '↓ Deve-me', sentido === 'devem_me', 'devem_me')} ${opcao('radio', 'sentido', '↑ Eu devo', sentido === 'eu_devo', 'eu_devo')}
          </fieldset>`}
          ${campoValor(valorDe('valor'), true)}
          ${tipo === 'gasto' && escolherCategoria(lerCategoria(valorDe('categoria')))}
          ${divida &&
          html`<label>Pessoa <input name="pessoa" required list="pessoas" autocomplete="off" value="${valorDe('pessoa')}" /></label>
            <datalist id="pessoas">${pessoas.map((p) => html`<option value="${p.nome}"></option>`)}</datalist>`}
          <label>Descrição (opcional) <input name="descricao" autocomplete="off" value="${valorDe('descricao')}" /></label>
          ${divida &&
          html`<label>Pagar até (opcional) <input type="date" name="limite" min="${diaDe(Date.now())}" value="${valorDe('limite')}" /></label>
            ${regra && opcao('checkbox', 'juros', 'Com juros', !!campos?.has('juros'))} ${opcao('checkbox', 'mexe', 'Mexeu na carteira', mexe)}`}
          ${escolherConta(c, contas, conta, divida ? 'Conta, se mexeu na carteira' : 'Conta')}`,
        notas,
        [
          !!juros && !!valor && `Com ${formatarEuros(juros)} de juros, a dívida fica em ${formatarEuros(valor + juros)}.`,
          !!notas && contaNegativa(c, contas, conta, direcao === 'sai' ? -valor! : 0),
        ],
        'Gravar',
      )}`;
  },
};

/* ---------- Recontar ---------- */

const recontar: Formulario = {
  titulo: 'Recontar',
  separador: 'inicio',
  depois: () => '/carteira',
  semValores: async () => html`<h1>Recontar</h1>${avisoEscondidos('/recontar')}`,

  async ler(c, campos) {
    const contadas = lerQuantidades(campos, 'tem');
    return { tipo: 'recontagem', contadas, total: total(contadas), conta: await lerConta(c, campos) };
  },

  async pagina(c, escrito) {
    const { bd, marcas } = c;
    const campos = escrito?.campos;
    const [registada, mostrar500, contas, conta] = await Promise.all([
      lerCarteira(bd),
      lerMostrar500(bd),
      lerContas(bd),
      campos ? contaEscolhida(c, campos) : marcas.conta(CONTA_INICIAL),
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
          ${escolherConta(c, contas, conta, 'De que conta é a diferença?')}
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
  async semValores(c) {
    const id = encodeURIComponent(c.url.get('id') ?? '');
    return html`${await detalheDaDivida(c.bd, await exigirDivida(c), c.marcas)} ${avisoEscondidos(`/divida?id=${id}`)}`;
  },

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
      ...(await lerTalvezCarteira(c, direcao, valor, campos)),
    };
    if (fazer !== 'extra') return { tipo: 'pagamento', ...comum };
    return { tipo: 'extra', juros: campos.has('juros') ? calcularJuros(valor, await lerJuros(c.bd)) : 0, ...comum };
  },

  async pagina(c, escrito) {
    const d = await exigirDivida(c);
    const { bd } = c;
    const id = encodeURIComponent(c.url.get('id') ?? '');
    const fazer = lerFazer(c.url, d);
    const campos = escrito?.campos;
    const [contas, conta, regra, mexe] = await Promise.all([
      lerContas(bd),
      contaEscolhida(c, campos),
      lerJuros(bd),
      campos ? campos.has('mexe') : lerMexeCarteira(bd),
    ]);
    const pagou = d.sentido === 'devem_me' ? 'Pagou' : 'Paguei';
    const opcoes = { ...(d.falta > 0 && { tudo: `${pagou} tudo`, parte: `${pagou} parte` }), extra: 'Acrescentar valor' };
    const valor = fazer === 'tudo' ? d.falta : lerEuros(campos?.get('valor') ?? '');
    const direcao = fazer === 'extra' ? direcaoAoEmprestar(d.sentido) : direcaoAoPagar(d.sentido);
    const notas = valor && mexe ? await notasDe(bd, direcao, valor, campos) : null;
    const juros = fazer === 'extra' && valor && campos?.has('juros') ? calcularJuros(valor, regra) : 0;
    const passaA = fazer === 'extra' && valor ? d.falta + valor + juros : null;
    const { abate } = dividirPagamento(d.falta, valor ?? 0);
    return html`${await detalheDaDivida(bd, d, c.marcas)}
      <h2>O que aconteceu?</h2>
      ${separadores(opcoes, fazer, (f) => `/divida?id=${id}&fazer=${f}`)}
      ${emDuasColunas(
        c,
        `/divida?id=${id}&fazer=${fazer}`,
        html`${avisoDe(escrito)}
          <input type="hidden" name="falta" value="${campos?.get('falta') ?? d.falta}" />
          ${fazer !== 'tudo' && campoValor(campos?.get('valor') ?? '', true)}
          <label>Motivo (opcional) <input name="descricao" autocomplete="off" value="${campos?.get('descricao')}" /></label>
          ${fazer === 'extra' && regra && opcao('checkbox', 'juros', 'Com juros', !!campos?.has('juros'))} ${opcao('checkbox', 'mexe', 'Mexeu na carteira', mexe)}
          ${escolherConta(c, contas, conta, 'Conta, se mexeu na carteira')}`,
        notas,
        [
          passaA !== null
          ? `${juros ? `Com ${formatarEuros(juros)} de juros, a` : 'A'} dívida passa a ${formatarEuros(passaA)}.`
          : fazer === 'parte' && valor
            ? `Ficam a faltar ${formatarEuros(d.falta - abate)}.`
            : null,
          !!notas && contaNegativa(c, contas, conta, direcao === 'sai' ? -valor! : 0),
        ],
        fazer === 'tudo' ? `${pagou} tudo (${formatarEuros(d.falta)})` : 'Gravar',
      )}`;
  },
};

/** O que falta e os registos de uma dívida. Também serve para ver as de uma cópia antiga. */
export async function detalheDaDivida(bd: Bd, d: Divida, marcas?: Marcas): Promise<Html> {
  const registos = await lerRegistos(bd, d.id);
  const nota = [d.descricao, `desde ${formatarData(d.criadaEm)}`, d.dataLimite && `até ${formatarDia(d.dataLimite)}`];
  const idDaDivida = marcas && encodeURIComponent(marcas.ref(registos.find((r) => r.tipo === 'inicial')!.acaoId));
  return html`<div id="divida" data-vivo>
    <h1>${d.pessoa}</h1>
    <p class="${d.sentido}">${d.sentido === 'devem_me' ? '↓ Deve-me' : '↑ Eu devo'}</p>
    <p class="total">${d.falta === 0 ? 'Paga' : formatarEuros(d.falta)}</p>
    <p class="suave">${nota.filter(Boolean).join(' · ')}</p>
    ${marcas &&
    html`<p class="botoes">
      <a class="botao" href="/imagem?divida=${idDaDivida}">Enviar imagem</a>
      <a class="botao" href="/pessoa?nome=${encodeURIComponent(d.pessoa)}">Tudo com ${d.pessoa}</a>
    </p>`}
    <table>
      <tbody>
        ${registos.map((r) => {
          const nome = html`${nomeDoRegisto(r)}${r.motivo && !r.juros && ` · ${r.motivo}`}`;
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
  semValores: async ({ url }) => html`<h1>Registo</h1>${avisoEscondidos(`/registo?id=${encodeURIComponent(url.get('id') ?? '')}`)}`,

  async ler(c, campos) {
    const r = await exigirRegisto(c);
    const acao = lerRef(c.url.get('id'));
    const visto = campos.get('visto') ?? '';
    if (campos.has('apagar')) return pedirParaApagar(r, acao, visto);

    const dia = texto(campos, 'dia');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) throw new Error('Falta a data.');
    if (dia > diaDe(Date.now())) throw new Error('A data não pode ser no futuro.');
    const comum = { tipo: 'alterar', acao, visto, titulo: descreverRegisto(r) } as const;
    // Só vai se mudou: a de um registo antigo pode já ter sido apagada.
    const outraConta = (nome: string, atual: number) => {
      const ref = refEscrita(campos, nome);
      return ref === null || ref === c.marcas.conta(atual) ? undefined : ref;
    };
    const base = { dia, descricao: texto(campos, 'descricao'), conta: outraConta('conta', r.conta.id) };
    if (r.tipo === 'recontagem') return { ...comum, edicao: { ...base, contagem: lerQuantidades(campos, 'tem') } };

    const valor = exigirValor(campos);
    if (r.transferencia) return { ...comum, edicao: { ...base, valor, para: outraConta('para', r.transferencia.para.id) } };
    const mexe = !r.divida || campos.has('mexe');
    const notas = mexe ? await notasDe(c.bd, direcaoDoItem(r), valor, campos, registadaDe(r)) : null;
    if (notas?.problema) throw new Error(notas.problema);
    return {
      ...comum,
      edicao: {
        ...base,
        valor,
        juros: campos.has('juros') ? jurosAoAlterar(valor, r.divida, await lerJuros(c.bd)) : 0,
        dataLimite: lerDataLimite(campos),
        troca: notas && notas.troca,
        excessoComoDivida: campos.has('excesso'),
        ...(r.tipo === 'gasto' && { categoria: lerCategoria(campos.get('categoria')) }),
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
    const [contas, regra] = await Promise.all([lerContas(c.bd), lerJuros(c.bd)]);
    // Uma conta já apagada não está na lista, mas é a deste registo.
    const contasCom = ({ id, nome }: { id: number; nome: string }) =>
      contas.some((x) => x.id === id) ? contas : [...contas, { id, nome, saldo: 0 }];
    const conta = refEscrita(campos, 'conta') ?? c.marcas.conta(r.conta.id);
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
        c,
        `/registo?id=${id}`,
        html`${avisoDe(escrito)}
          <input type="hidden" name="visto" value="${visto}" />
          ${!recontagem && campoValor(textoValor)}
          ${r.tipo === 'gasto' && escolherCategoria(campos ? lerCategoria(campos.get('categoria')) : r.categoria)}
          <label>${divida && !nova ? 'Motivo' : 'Descrição'} <input name="descricao" autocomplete="off" value="${escritoOu('descricao', nova ? divida?.descricao : r.descricao)}" /></label>
          <label>Data <input type="date" name="dia" required max="${diaDe(Date.now())}" value="${escritoOu('dia', diaDe(r.data))}" /></label>
          ${nova && html`<label>Pagar até (opcional) <input type="date" name="limite" value="${escritoOu('limite', r.dataLimite)}" /></label>`}
          ${divida && r.tipo !== 'divida_pagamento' && (regra || divida.juros > 0) && opcao('checkbox', 'juros', 'Com juros', comJuros)}
          ${divida && opcao('checkbox', 'mexe', 'Mexeu na carteira', mexe)}
          ${escolherConta(c, contasCom(r.conta), conta, transferencia ? 'De' : recontagem ? 'De que conta é a diferença' : 'Conta')}
          ${transferencia && escolherConta(c, contasCom(transferencia.para), refEscrita(campos, 'para') ?? c.marcas.conta(transferencia.para.id), 'Para', 'para')}`,
        notas ?? (recontagem ? html`<h2 style="margin-top:0">Contaste ${formatarEuros(total(contadas))}</h2>${contagem(contadas, !!contadas[NOTA_500] || (await lerMostrar500(c.bd)))}` : null),
        [comJuros && !!divida && !!valor && r.tipo !== 'divida_pagamento' && `Juros: ${formatarEuros(jurosAoAlterar(valor, divida, regra))}.`],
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
