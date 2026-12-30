/** O único JavaScript da página: envia os filtros sozinhos e mostra o que chega do telemóvel. */
export const CLIENTE = `
const enviarSozinhos = () => {
  for (const s of document.querySelectorAll('select[data-enviar]')) s.onchange = () => s.form.requestSubmit();
};
enviarSozinhos();

const cabecalho = document.querySelector('header[data-estado]');
if (cabecalho) {
  let visto = cabecalho.dataset.estado;
  let falhas = 0;

  // Troca só as partes marcadas, para não se perder o que está a ser escrito num formulário.
  const atualizar = async () => {
    const nova = new DOMParser().parseFromString(await (await fetch(location.href)).text(), 'text/html');
    if (!nova.querySelector('header[data-estado]')) return void location.reload();
    const abertas = [...document.querySelectorAll('details[open]')].map((d) => d.id);
    for (const parte of document.querySelectorAll('[data-vivo]')) {
      const outra = nova.getElementById(parte.id);
      if (outra) parte.replaceWith(outra);
    }
    for (const id of abertas) document.getElementById(id)?.setAttribute('open', '');
    enviarSozinhos();
  };

  const ver = async () => {
    try {
      const { estado } = await (await fetch('/estado')).json();
      if (estado !== visto) {
        await atualizar();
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
