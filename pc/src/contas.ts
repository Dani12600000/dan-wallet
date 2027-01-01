import { CONTA_INICIAL, contaDaRef, formatarEuros, lerContas, lerEuros, limparNome, proporPassagem, type Bd, type Conta } from 'nucleo';
import { html, type Html } from './html';
import { NaoExiste, avisoDe, campoValor, escolherConta, exigirValor, paraEscrever, refEscrita, texto, type Contexto, type Formulario } from './pecas';
import { lerRef, type Marcas } from './vista';

const saldoDe = (c: Conta) => html`<strong class="${c.saldo < 0 && 'erro'}">${formatarEuros(c.saldo)}</strong>`;

const espera = (marcas: Marcas | undefined, c: Conta) => !!marcas?.contasAEspera.has(c.id) && html`<small class="espera">à espera</small>`;

/** Sem `marcas`, é uma cópia antiga: cada conta abre o histórico dela, que é o que há para ver. */
export function listaDeContas(contas: Conta[], sufixo: string, marcas?: Marcas): Html {
  const endereco = (c: Conta) => (marcas ? `/conta?id=${encodeURIComponent(marcas.conta(c.id))}` : `/historico?conta=${c.id}${sufixo.replace('?', '&')}`);
  return html`<div class="ranhuras">${contas.map((c) => html`<a href="${endereco(c)}"><span>${c.nome} ${espera(marcas, c)}</span> ${saldoDe(c)}</a>`)}</div>`;
}

export async function paginaContas(bd: Bd, sufixo: string, marcas?: Marcas): Promise<Html> {
  const contas = await lerContas(bd);
  return html`<h1>Contas</h1>
    <p class="suave">De quem é o dinheiro que está na carteira. Juntas, somam sempre o total.</p>
    ${marcas &&
    html`<p class="botoes">
      <a class="botao" href="/nova-conta">Nova conta</a>
      ${contas.length > 1 && html`<a class="botao" href="/passar">Passar dinheiro</a>`}
    </p>`}
    <div class="estreita">${listaDeContas(contas, sufixo, marcas)}</div>`;
}

const novaConta: Formulario = {
  titulo: 'Nova conta',
  separador: 'contas',
  depois: () => '/contas',

  async ler(_, campos) {
    const nome = limparNome(texto(campos, 'nome'));
    if (!nome) throw new Error('Falta o nome da conta.');
    return { tipo: 'conta', nome, valor: texto(campos, 'valor') ? exigirValor(campos) : 0 };
  },

  async pagina(_, escrito) {
    const campos = escrito?.campos;
    return html`<h1>Nova conta</h1>
      <form class="entrada" method="post" action="/nova-conta">
        ${avisoDe(escrito)}
        <label>Nome <input name="nome" required autofocus autocomplete="off" placeholder="Clube" value="${campos?.get('nome')}" /></label>
        <label>
          Quanto do que tens na carteira é desta conta?
          <input name="valor" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${campos?.get('valor')}" />
        </label>
        <p class="suave">Se ainda não tem nada, deixa vazio. O total da carteira não muda.</p>
        <p class="botoes"><button class="principal">Criar conta</button> <a class="botao" href="/contas">Cancelar</a></p>
      </form>`;
  },
};

const lerPassagem = async (c: Contexto, campos?: URLSearchParams) => {
  const contas = await lerContas(c.bd);
  const conta = async (origem: URLSearchParams | undefined, nome: string) => {
    const ref = refEscrita(origem, nome);
    return ref === null ? null : ((await contaDaRef(c.bd, ref))?.id ?? null);
  };
  const { de, para } = proporPassagem(contas, { pedida: await conta(c.url, 'de') });
  const escolhida = async (nome: string, omissao: number | null) => {
    const id = campos ? await conta(campos, nome) : omissao;
    return contas.find((x) => x.id === id) ?? null;
  };
  return { contas, de: await escolhida('de', de), para: await escolhida('para', para) };
};

const passar: Formulario = {
  titulo: 'Passar dinheiro',
  separador: 'contas',
  depois: () => '/contas',

  async ler(c, campos) {
    const { de, para } = await lerPassagem(c, campos);
    if (!de || !para) throw new Error('Esta conta já não existe.');
    return {
      tipo: 'transferencia',
      de: c.marcas.conta(de.id),
      para: c.marcas.conta(para.id),
      nomeDe: de.nome,
      nomePara: para.nome,
      valor: exigirValor(campos),
      descricao: texto(campos, 'descricao'),
    };
  },

  async pagina(c, escrito) {
    const campos = escrito?.campos;
    const { contas, de, para } = await lerPassagem(c, campos);
    if (contas.length < 2) {
      return html`<h1>Passar dinheiro</h1><p>Só tens uma conta. <a href="/nova-conta">Cria outra</a> para poderes passar dinheiro.</p>`;
    }
    const valor = lerEuros(campos?.get('valor') ?? '');
    const resumo = () => {
      if (!de || !para) return null;
      if (de.id === para.id) return html`<p class="erro">Escolhe duas contas diferentes.</p>`;
      if (!valor) return null;
      if (valor > de.saldo) return html`<p class="erro">A conta ${de.nome} só tem ${formatarEuros(de.saldo)}.</p>`;
      return html`<p>${de.nome} fica com ${formatarEuros(de.saldo - valor)} e ${para.nome} com ${formatarEuros(para.saldo + valor)}.</p>`;
    };
    return html`<h1>Passar dinheiro</h1>
      <p class="suave">As notas e moedas da carteira ficam na mesma.</p>
      <form class="entrada" method="post" action="/passar" data-calcular>
        ${avisoDe(escrito)}
        ${escolherConta(c, contas, de ? c.marcas.conta(de.id) : '', 'De', 'de')}
        ${escolherConta(c, contas, para ? c.marcas.conta(para.id) : '', 'Para', 'para')}
        ${campoValor(campos?.get('valor') ?? '', true)}
        <div id="tudo" data-calculado>
          ${!c.escondidos && !!de && de.saldo > 0 && html`<button type="button" data-valor="${paraEscrever(de.saldo)}">Tudo: ${formatarEuros(de.saldo)}</button>`}
        </div>
        <label>Descrição (opcional) <input name="descricao" autocomplete="off" value="${campos?.get('descricao')}" /></label>
        <div id="resumo" data-calculado>${resumo()}</div>
        <p class="botoes"><button class="principal">Passar</button> <a class="botao" href="/contas">Cancelar</a></p>
      </form>`;
  },
};

const exigirConta = async ({ bd, url }: Contexto): Promise<Conta> => {
  const conta = await contaDaRef(bd, lerRef(url.get('id')));
  if (!conta) throw new NaoExiste('Esta conta já não existe.');
  return conta;
};

const naConta: Formulario = {
  titulo: 'Conta',
  separador: 'contas',
  depois: () => '/contas',

  async ler(c, campos) {
    const { nome: atual } = await exigirConta(c);
    const conta = lerRef(c.url.get('id'));
    if (campos.has('apagar')) return { tipo: 'apagar_conta', conta, nome: atual };
    const nome = limparNome(texto(campos, 'nome'));
    if (!nome) throw new Error('Falta o nome da conta.');
    if (nome === atual) throw new Error('A conta já tem esse nome.');
    return { tipo: 'nome_conta', conta, antes: campos.get('antes') ?? '', nome };
  },

  async pagina(c, escrito) {
    const conta = await exigirConta(c);
    const campos = escrito?.campos;
    const id = encodeURIComponent(c.marcas.conta(conta.id));
    const haOutras = (await lerContas(c.bd)).length > 1;
    const endereco = `/conta?id=${id}`;
    return html`<div id="conta" data-vivo>
        <h1>${conta.nome} ${espera(c.marcas, conta)}</h1>
        <p class="total ${conta.saldo < 0 && 'erro'}">${formatarEuros(conta.saldo)}</p>
        ${conta.saldo < 0 && html`<p class="suave">Gastaste dinheiro de outra conta. Para acertar, passa-o para esta.</p>`}
      </div>
      <p class="botoes">
        <a class="botao" href="/historico?conta=${conta.id}">Ver no histórico</a>
        ${haOutras && html`<a class="botao" href="/passar?de=${id}">Passar dinheiro</a>`}
      </p>
      <form class="entrada" method="post" action="${endereco}">
        ${avisoDe(escrito)}
        <input type="hidden" name="antes" value="${campos?.get('antes') ?? conta.nome}" />
        <label>Nome <input name="nome" required autocomplete="off" value="${campos?.get('nome') ?? conta.nome}" /></label>
        <p><button>Mudar nome</button></p>
      </form>
      ${conta.id !== CONTA_INICIAL &&
      html`<details class="apagar" id="apagar">
        <summary><span>Apagar esta conta</span></summary>
        ${conta.saldo !== 0
          ? html`<p>Ainda não está a zero. <a href="/passar?de=${id}">Passa primeiro o dinheiro desta conta para outra.</a></p>`
          : html`<form method="post" action="${endereco}">
              <p>Os registos dela continuam no histórico.</p>
              <button class="perigo" name="apagar" value="1">Apagar</button>
            </form>`}
      </details>`}`;
  },
};

export const FORMULARIOS_DAS_CONTAS: Record<string, Formulario> = {
  '/nova-conta': novaConta,
  '/passar': passar,
  '/conta': naConta,
};
