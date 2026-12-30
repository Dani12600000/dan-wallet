/** O único JavaScript da página: envia os filtros, refaz as contas dos formulários e mostra o que chega do telemóvel. */
export const CLIENTE = `
const enviarSozinhos = () => {
  for (const s of document.querySelectorAll('select[data-enviar]')) s.onchange = () => s.form.requestSubmit();
};
enviarSozinhos();

const esperar = (ms) => new Promise((certo) => setTimeout(certo, ms));
const lerPagina = async (...pedido) => new DOMParser().parseFromString(await (await fetch(...pedido)).text(), 'text/html');

/** Troca as partes marcadas pelas da página nova, sem perder o cursor nem o que está aberto. */
const trocar = (nova, marca) => {
  const abertas = [...document.querySelectorAll('details[open]')].map((d) => d.id);
  const foco = document.activeElement?.id;
  for (const parte of document.querySelectorAll(marca)) {
    const outra = nova.getElementById(parte.id);
    if (outra && outra.innerHTML !== parte.innerHTML) parte.replaceWith(outra);
  }
  for (const id of abertas) document.getElementById(id)?.setAttribute('open', '');
  const campo = foco && document.getElementById(foco);
  if (campo && campo !== document.activeElement) {
    campo.focus({ preventScroll: true });
    // Põe o cursor no fim.
    if (campo.type === 'number') [campo.value, campo.value] = ['', campo.value];
  }
  enviarSozinhos();
};

// Um botão trocado enquanto se carrega nele perdia o clique.
let premido = false;
addEventListener('pointerdown', () => (premido = true));
addEventListener('pointerup', () => setTimeout(() => (premido = false)));
addEventListener('pointercancel', () => (premido = false));

/** As contas fazem-se todas no programa, com as regras da app. */
let vez = 0;
const calcular = async (form, mudou) => {
  const minha = ++vez;
  await esperar(150);
  if (minha !== vez) return;
  const dados = new URLSearchParams(new FormData(form));
  dados.set('calcular', '1');
  dados.set('mudou', mudou);
  const nova = await lerPagina(form.action, { method: 'POST', body: dados });
  while (premido) await esperar(30);
  if (minha === vez) trocar(nova, '[data-calculado]');
};

addEventListener('input', ({ target }) => {
  const form = target.form;
  if (!form?.matches('[data-calcular]')) return;
  // Um campo de quantidade vazio está a meio de ser escrito.
  if (target.type === 'number' && target.value === '') return void vez++;
  if (/^(sai|entra)_/.test(target.name)) form.elements.corrigidas.value = form.elements.notas_de.value;
  calcular(form, target.name).catch(() => {});
});

addEventListener('click', ({ target }) => {
  const botao = target.closest?.('button[data-passo], button[data-todas], button[data-valor]');
  if (!botao) return;
  if (botao.dataset.valor) {
    const { valor } = botao.form.elements;
    valor.value = botao.dataset.valor;
    return void valor.dispatchEvent(new Event('input', { bubbles: true }));
  }
  const campo = botao.dataset.passo ? botao.parentElement.querySelector('input') : botao.form.elements.todas;
  if (botao.dataset.passo) {
    const novo = Number(campo.value) + Number(botao.dataset.passo);
    campo.value = Math.max(Number(campo.min), Math.min(Number(campo.max), novo));
  } else {
    campo.value = '1';
  }
  campo.dispatchEvent(new Event('input', { bubbles: true }));
});

addEventListener('focusin', ({ target }) => {
  if (target.type === 'number' && target.matches(':focus-visible')) target.select();
});

// Carregar duas vezes seguidas não pode gravar duas vezes.
addEventListener('submit', (e) => {
  if (e.target.method !== 'post') return;
  if (e.target.dataset.enviado) return e.preventDefault();
  e.target.dataset.enviado = '1';
  vez++;
});
addEventListener('pageshow', (e) => {
  // Ao voltar atrás, o que o browser guardou pode já não ser verdade, ou ter valores que entretanto se esconderam.
  if (e.persisted) location.reload();
  for (const f of document.forms) delete f.dataset.enviado;
});

const cabecalho = document.querySelector('header[data-estado]');
if (cabecalho) {
  let visto = cabecalho.dataset.estado;
  let falhas = 0;

  const ver = async () => {
    try {
      const { estado } = await (await fetch('/estado')).json();
      if (estado !== visto) {
        const nova = await lerPagina(location.href);
        const outro = nova.querySelector('header[data-estado]');
        // Se os valores se esconderam noutra janela, aqui também não podem ficar à vista.
        if (outro?.dataset.escondidos !== cabecalho.dataset.escondidos) return void location.reload();
        while (premido) await esperar(30);
        // As partes vivas não têm campos por preencher.
        trocar(nova, '[data-vivo]');
        visto = estado;
      }
      falhas = 0;
    } catch {
      if (++falhas === 2) {
        const aviso = document.getElementById('dados');
        aviso.textContent = 'O programa foi fechado. Abre-o outra vez.';
        aviso.className = 'erro';
        document.querySelector('.qr')?.remove();
      }
    }
    setTimeout(ver, 1500);
  };
  setTimeout(ver, 1500);
}
`;
