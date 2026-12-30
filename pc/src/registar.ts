import {
  CONTA_INICIAL,
  calcularJuros,
  descreverRemoto,
  diaDe,
  formatarDataHora,
  formatarHora,
  lerContas,
  lerEuros,
  lerMexeCarteira,
  lerPessoas,
  lerUltimaConta,
  limparNome,
  type Bd,
} from 'nucleo';
import type { NaFila, Registo } from './emparelhamento';
import { html, type Html } from './html';

const TIPOS = { gasto: 'Gastei', recebimento: 'Recebi', divida: 'Dívida' } as const;
type Tipo = keyof typeof TIPOS;

export function lerTipo(p: URLSearchParams): Tipo {
  const tipo = p.get('tipo') ?? '';
  return tipo in TIPOS ? (tipo as Tipo) : 'gasto';
}

/** Devolve o registo, ou o que falta corrigir. O resto confirma-o a app, que tem os dados a sério. */
export function lerRegisto(p: URLSearchParams, agora: number): Registo | string {
  const tipo = lerTipo(p);
  const valor = lerEuros(p.get('valor') ?? '');
  if (!valor) return 'Escreve o valor, por exemplo 12,50.';
  const conta = Number(p.get('conta')) || CONTA_INICIAL;
  const comum = { data: agora, valor, descricao: (p.get('descricao') ?? '').trim() };
  if (tipo !== 'divida') return { ...comum, tipo, conta };

  const pessoa = limparNome(p.get('pessoa') ?? '');
  if (!pessoa) return 'Falta o nome da pessoa.';
  const dataLimite = p.get('limite') || null;
  if (dataLimite && (!/^\d{4}-\d{2}-\d{2}$/.test(dataLimite) || dataLimite < diaDe(agora))) return 'A data limite já passou.';
  return {
    ...comum,
    tipo,
    pessoa,
    sentido: p.get('sentido') === 'eu_devo' ? 'eu_devo' : 'devem_me',
    juros: p.has('juros') ? calcularJuros(valor) : 0,
    dataLimite,
    conta: p.has('mexe') ? conta : null,
  };
}

/** `escrito` é o que já estava no formulário, quando há algo a corrigir. */
export async function paginaRegistar(
  bd: Bd,
  tipo: Tipo,
  estado: { fila: readonly NaFila[]; ligado: boolean; telemovel: unknown },
  escrito?: { campos: URLSearchParams; erro: string },
): Promise<Html> {
  const [contas, ultima, pessoas, mexe] = await Promise.all([lerContas(bd), lerUltimaConta(bd), lerPessoas(bd), lerMexeCarteira(bd)]);
  const campos = escrito?.campos;
  const valorDe = (nome: string) => campos?.get(nome) ?? '';
  const conta = Number(valorDe('conta')) || ultima;
  const divida = tipo === 'divida';
  return html`<h1>Registar</h1>
    <div class="lado">
      <section>
        <nav class="tipos">
          ${Object.entries(TIPOS).map(
            ([id, nome]) => html`<a href="/registar?tipo=${id}" ${id === tipo && html`aria-current="page"`}>${nome}</a>`,
          )}
        </nav>
        <form class="entrada" method="post" action="/registar?tipo=${tipo}">
          <input type="hidden" name="tipo" value="${tipo}" />
          ${escrito && html`<p class="erro" role="alert">${escrito.erro}</p>`}
          <label>Valor em euros <input name="valor" inputmode="decimal" required autofocus autocomplete="off" placeholder="0,00" value="${valorDe('valor')}" /></label>
          ${divida &&
          html`<label>Pessoa <input name="pessoa" required list="pessoas" autocomplete="off" value="${valorDe('pessoa')}" /></label>
            <datalist id="pessoas">${pessoas.map((p) => html`<option value="${p.nome}"></option>`)}</datalist>`}
          <label>Descrição (opcional) <input name="descricao" autocomplete="off" value="${valorDe('descricao')}" /></label>
          ${divida &&
          html`<label>Pagar até (opcional) <input type="date" name="limite" min="${diaDe(Date.now())}" value="${valorDe('limite')}" /></label>
            <label class="opcao"><input type="checkbox" name="juros" ${campos?.has('juros') && 'checked'} /> Com juros</label>
            <label class="opcao"><input type="checkbox" name="mexe" ${(campos ? campos.has('mexe') : mexe) && 'checked'} /> Mexeu na carteira</label>`}
          ${contas.length > 1 &&
          html`<label>
            ${divida ? 'Conta, se mexeu na carteira' : 'Conta'}
            <select name="conta">
              ${contas.map((c) => html`<option value="${c.id}" ${c.id === conta && 'selected'}>${c.nome}</option>`)}
            </select>
          </label>`}
          ${divida
            ? // O primeiro botão, desligado, impede a tecla Enter de escolher o sentido.
              html`<button disabled hidden></button><div class="botoes">
                <button class="principal" name="sentido" value="devem_me">↓ Deve-me</button>
                <button class="principal" name="sentido" value="eu_devo">↑ Eu devo</button>
              </div>`
            : html`<button class="principal">Enviar para o telemóvel</button>`}
        </form>
        <p class="suave"><small>As notas e moedas são as que a app propõe. Podes corrigi-las no histórico da app.</small></p>
      </section>
      <section id="fila" data-vivo>
        <h2 style="margin-top:0">No telemóvel</h2>
        ${
          estado.ligado
            ? html`<p class="devem_me">A app está aberta: o que registares entra em segundos.</p>`
            : estado.telemovel
              ? html`<p class="suave">A app não está ligada. O que registares entra quando a abrires na mesma rede.</p>`
              : html`<p class="suave">O que registares fica à espera até <a href="/ligar">emparelhares o telemóvel</a>.</p>`
        }
        ${estado.fila.map((f) => linhaDaFila(f, tipo))}
      </section>
    </div>`;
}

function linhaDaFila({ registo, entregue, resultado }: NaFila, tipo: Tipo): Html {
  const nota = [registo.descricao, formatarDataHora(registo.data)].filter(Boolean).join(' · ');
  const situacao = !resultado
    ? html`<span class="suave">${entregue ? 'A entrar…' : 'À espera'}</span>`
    : resultado.erro
      ? html`<span class="erro">Não entrou: ${resultado.erro}</span>`
      : html`<span class="devem_me">Entrou às ${formatarHora(resultado.em)}</span>`;
  return html`<div class="registo">
    <div><strong>${descreverRemoto(registo)}</strong><br /><small class="suave">${nota}</small><br />${situacao}</div>
    ${!entregue && html`<form method="post" action="/cancelar?tipo=${tipo}"><button name="id" value="${registo.id}">Cancelar</button></form>`}
  </div>`;
}
