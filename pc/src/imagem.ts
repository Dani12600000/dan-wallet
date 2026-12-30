import { formatarDataHora, formatarDiferenca, formatarEuros, type ConteudoImagem } from 'nucleo';
import { html, type Html } from './html';

/** A mesma imagem que a app faz. Quem a desenha é o browser, para se poder copiar e colar numa conversa. */
export function paginaImagem({ frase, valor, nota, linhas }: ConteudoImagem, voltar: string): Html {
  const total = valor === null ? '' : formatarEuros(valor);
  const conteudo = {
    frase,
    valor: total,
    nota,
    linhas: linhas.map((l) => ({ texto: l.texto, nota: l.nota, valor: formatarDiferenca(l.valor) })),
    data: `Em ${formatarDataHora(Date.now())}`,
  };
  const descricao = [`${frase} ${total}`, nota, ...conteudo.linhas.map((l) => `${l.texto} ${l.valor}`)].filter(Boolean).join('. ');
  return html`<h1>Imagem para enviar</h1>
    <p class="suave">Copia-a e cola-a na conversa, ou guarda-a como ficheiro.</p>
    <canvas id="imagem" role="img" aria-label="${descricao}" data-conteudo="${JSON.stringify(conteudo)}"></canvas>
    <p class="botoes">
      <button class="principal" id="copiar">Copiar imagem</button> <button id="guardar">Guardar imagem</button>
      <a class="botao" href="${voltar}">Voltar</a>
    </p>
    <p id="feito" role="status"></p>
    <script src="/imagem.js" defer></script>`;
}

/** Sempre no tema claro, com as medidas e as cores da app (app/src/app/imagem.tsx). */
export const CLIENTE_IMAGEM = `
const tela = document.getElementById('imagem');
const { frase, valor, nota, linhas, data } = JSON.parse(tela.dataset.conteudo);
const LARGURA = 390, MARGEM = 24, ESPACO = 10, NITIDEZ = 3;
const TEXTO = '#17201C', SUAVE = '#56625C', RISCO = '#D5D9D3';
const ENORME = 52, TITULO = 22, NORMAL = 17, PEQUENO = 14;
const util = LARGURA - 2 * MARGEM;
const c = tela.getContext('2d');
const letra = (tamanho, forte) => (forte ? '700 ' : '400 ') + tamanho + 'px "Segoe UI", system-ui, sans-serif';

/** Parte o texto em linhas que caibam, e as palavras que sozinhas não caibam. */
const partir = (texto, tamanho, largura, forte) => {
  c.font = letra(tamanho, forte);
  const saida = [''];
  for (let palavra of texto.split(' ')) {
    const junta = saida.at(-1) ? saida.at(-1) + ' ' + palavra : palavra;
    if (c.measureText(junta).width <= largura) { saida[saida.length - 1] = junta; continue; }
    if (saida.at(-1)) saida.push('');
    while (c.measureText(palavra).width > largura) {
      let n = palavra.length;
      while (n > 1 && c.measureText(palavra.slice(0, n)).width > largura) n--;
      saida.splice(-1, 1, palavra.slice(0, n), '');
      palavra = palavra.slice(n);
    }
    saida[saida.length - 1] = palavra;
  }
  return saida;
};

// Primeiro mede-se tudo, porque mudar o tamanho da tela apaga-a.
let y = MARGEM;
const desenhos = [];
const escrever = (texto, tamanho, { forte = false, cor = TEXTO, largura = util } = {}) => {
  for (const linha of partir(texto, tamanho, largura, forte)) {
    const meio = y + tamanho * 0.68;
    desenhos.push(() => { c.font = letra(tamanho, forte); c.fillStyle = cor; c.fillText(linha, MARGEM, meio); });
    y += tamanho * 1.36;
  }
};
const riscar = () => {
  const onde = Math.round(y + 4);
  desenhos.push(() => { c.fillStyle = RISCO; c.fillRect(MARGEM, onde, util, 1); });
  y += 9 + ESPACO;
};

escrever(frase, TITULO);
y += ESPACO;
if (valor) {
  let tamanho = ENORME;
  while (c.font = letra(tamanho, true), c.measureText(valor).width > util) tamanho--;
  escrever(valor, tamanho, { forte: true });
  y += ESPACO;
}
if (nota) { escrever(nota, NORMAL, { cor: SUAVE }); y += ESPACO; }
if (linhas.length) riscar();
for (const l of linhas) {
  c.font = letra(NORMAL, true);
  const largura = util - c.measureText(l.valor).width - 12;
  const cima = y;
  escrever(l.texto, NORMAL, { largura });
  if (l.nota) escrever(l.nota, PEQUENO, { largura, cor: SUAVE });
  const meio = (cima + y) / 2;
  desenhos.push(() => {
    c.font = letra(NORMAL, true); c.fillStyle = TEXTO; c.textAlign = 'right';
    c.fillText(l.valor, LARGURA - MARGEM, meio);
    c.textAlign = 'left';
  });
  y += ESPACO;
}
riscar();
escrever(data, PEQUENO, { cor: SUAVE });

const altura = Math.ceil(y + MARGEM);
tela.width = LARGURA * NITIDEZ;
tela.height = altura * NITIDEZ;
c.scale(NITIDEZ, NITIDEZ);
c.fillStyle = '#FFFFFF';
c.fillRect(0, 0, LARGURA, altura);
c.textBaseline = 'middle';
for (const desenhar of desenhos) desenhar();

const feito = (texto, correu = true) => {
  const aviso = document.getElementById('feito');
  aviso.textContent = texto;
  aviso.className = correu ? 'devem_me' : 'erro';
};
const png = () => new Promise((certo) => tela.toBlob(certo, 'image/png'));
document.getElementById('copiar').onclick = async () => {
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': png() })]);
    feito('Copiada. Cola-a na conversa com Ctrl+V.');
  } catch {
    feito('O browser não deixou copiar. Usa "Guardar imagem".', false);
  }
};
document.getElementById('guardar').onclick = async () => {
  const ligacao = document.createElement('a');
  ligacao.href = URL.createObjectURL(await png());
  ligacao.download = 'divida.png';
  ligacao.click();
  setTimeout(() => URL.revokeObjectURL(ligacao.href), 10_000);
  feito('Guardada nas transferências.');
};
`;
