/** O único JavaScript da página: envia os filtros sozinhos e espera pelo telemóvel. */
export const CLIENTE = `
for (const s of document.querySelectorAll('select[data-enviar]')) s.addEventListener('change', () => s.form.requestSubmit());

const espera = document.querySelector('[data-espera]');
if (espera) {
  const inicio = Number(espera.dataset.espera);
  const ver = async () => {
    try {
      const { numero, recebida } = await (await fetch('/estado')).json();
      if (numero !== inicio) return void location.assign(recebida ? '/carteira' : '/ligar');
      setTimeout(ver, 1500);
    } catch {
      espera.textContent = 'O programa foi fechado. Abre-o outra vez para teres um QR novo.';
      espera.className = 'erro';
      document.querySelector('.qr')?.remove();
    }
  };
  setTimeout(ver, 1500);
}
`;
