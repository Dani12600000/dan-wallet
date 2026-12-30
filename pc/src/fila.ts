import { descreverRemoto, formatarDataHora, formatarHora } from 'nucleo';
import type { Emparelhamento, NaFila } from './emparelhamento';
import { html, type Html } from './html';
import type { Vista } from './vista';

/** Quantos pedidos já respondidos se mostram. */
const RESPONDIDOS = 10;
/** Durante quanto tempo a barra mostra um pedido que já entrou, e um que foi recusado. */
const TEMPO_DO_CERTO = 60_000;
const TEMPO_DO_ERRO = 24 * 60 * 60_000;

/** O que se pediu ao telemóvel e o que ele respondeu. */
export function listaDaFila(par: Emparelhamento, vista: Vista): Html {
  let respondidos = 0;
  const visiveis = par.fila.filter((f) => !f.resultado || ++respondidos <= RESPONDIDOS);
  return html`<section id="fila" data-vivo>
    <h2>Enviado para o telemóvel</h2>
    ${estadoDaLigacao(par)}
    ${visiveis.map(
      (f) => html`<div class="registo">
        <div>
          <strong>${descreverRemoto(f.registo)}</strong><br />
          <small class="suave">${[descricaoDe(f), formatarDataHora(f.registo.data)].filter(Boolean).join(' · ')}</small><br />
          ${situacao(f, vista)}
        </div>
        ${voltarAtras(f)}
      </div>`,
    )}
  </section>`;
}

/** Em todas as páginas: o último pedido, para se poder desfazer logo, e quantos faltam entrar. */
export function barraDaFila(par: Emparelhamento, vista: Vista): Html {
  const [ultimo] = par.fila;
  const espera = par.fila.filter((f) => !f.resultado).length;
  const idade = ultimo?.resultado ? Date.now() - ultimo.resultado.em : 0;
  const mostrar = ultimo && (!ultimo.resultado || idade < (ultimo.resultado.erro ? TEMPO_DO_ERRO : TEMPO_DO_CERTO));
  return html`<div id="barra" data-vivo>
    ${mostrar &&
    html`<div class="barra">
      <div>
        <strong>${descreverRemoto(ultimo.registo)}</strong> · ${situacao(ultimo, vista)}
        ${espera > 1 && html`<br /><a href="/registar#fila">${espera} à espera do telemóvel</a>`}
      </div>
      ${voltarAtras(ultimo)}
    </div>`}
  </div>`;
}

function estadoDaLigacao(par: Emparelhamento): Html {
  if (par.appAntiga) return html`<p class="erro">Atualiza a app no telemóvel. A que lá está não sabe gravar o que fazes aqui.</p>`;
  if (par.ligado) return html`<p class="devem_me">A app está aberta: o que fizeres aqui entra em segundos.</p>`;
  if (par.telemovel) return html`<p class="suave">A app não está ligada. O que fizeres aqui entra quando a abrires na mesma rede.</p>`;
  return html`<p class="suave">O que fizeres aqui fica à espera até <a href="/ligar">emparelhares o telemóvel</a>.</p>`;
}

function situacao({ registo, entregue, resultado }: NaFila, vista: Vista): Html {
  if (resultado?.erro) return html`<span class="erro">Não entrou: ${resultado.erro}</span>`;
  if (resultado) return html`<span class="devem_me">Entrou às ${formatarHora(resultado.em)}</span>`;
  const problema = vista.problemas.get(registo.id);
  if (problema) return html`<span class="erro">Assim não vai entrar: ${problema}</span>`;
  return html`<span class="suave">${entregue ? 'A entrar…' : 'À espera do telemóvel'}</span>`;
}

/** O que ainda não saiu daqui cancela-se; o que já entrou apaga-se com outro pedido. */
function voltarAtras({ registo, entregue, resultado }: NaFila): Html | false {
  if (!entregue) return html`<form method="post" action="/cancelar"><button name="id" value="${registo.id}">Desfazer</button></form>`;
  const criou = registo.tipo !== 'alterar' && registo.tipo !== 'apagar';
  if (!resultado || resultado.erro || !criou) return false;
  return html`<form method="post" action="/desfazer"><button name="id" value="${registo.id}">Desfazer</button></form>`;
}

const descricaoDe = ({ registo: r }: NaFila) => ('descricao' in r ? r.descricao : '');
