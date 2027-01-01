/**
 * Abre o programa já empacotado, numa pasta à parte, e confirma o essencial:
 *   node testes/janela.mjs <programa>
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as esperar } from 'node:timers/promises';

const PORTA = 9333;
const pasta = mkdtempSync(join(tmpdir(), 'dan-wallet-'));
const programa = spawn(resolve(process.argv[2]), [`--remote-debugging-port=${PORTA}`], {
  env: { ...process.env, CARTEIRA_PASTA: pasta },
  stdio: 'inherit',
});
const fechou = new Promise((certo) => programa.once('exit', certo).once('error', certo));

async function ate(oQue, tarefa, tempo = 20_000) {
  for (const fim = Date.now() + tempo; Date.now() < fim; await esperar(200)) {
    const resultado = await Promise.resolve().then(tarefa).catch(() => null);
    if (resultado) return resultado;
  }
  throw new Error(`Passou o tempo: ${oQue}`);
}

try {
  const pagina = await ate('abrir a janela', async () => {
    const abertas = await (await fetch(`http://127.0.0.1:${PORTA}/json`)).json();
    return abertas.find((p) => p.type === 'page' && p.url.startsWith('http://127.0.0.1:'));
  });
  const canal = new WebSocket(pagina.webSocketDebuggerUrl);
  await new Promise((certo, falhou) => Object.assign(canal, { onopen: certo, onerror: falhou }));
  const respostas = new Map();
  canal.onmessage = ({ data }) => {
    const { id, result } = JSON.parse(data);
    respostas.get(id)?.(result);
  };
  let pedidos = 0;
  const mandar = (method, params = {}) =>
    new Promise((certo) => {
      respostas.set(++pedidos, certo);
      canal.send(JSON.stringify({ id: pedidos, method, params }));
    });
  const correr = async (expression) => (await mandar('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true })).result.value;

  await ate('a página de entrada', () => correr(`!!document.querySelector('[name=repetida]')`));
  await correr(`for (const c of document.querySelectorAll('input')) c.value = 'cavalo certo bateria'; document.querySelector('form').requestSubmit()`);
  await ate('o QR para emparelhar', () => correr(`location.pathname === '/ligar' && !!document.querySelector('.qr')`));

  const aqui = await correr('location.href');
  await correr(`location.href = 'https://example.com/'`);
  await esperar(1000);
  assert.equal(await correr('location.href'), aqui, 'a janela saiu da página do programa');
  assert.equal(await correr(`String(window.open('https://example.com/'))`), 'null', 'abriu outra janela');
  assert.equal(await correr('typeof process + typeof require'), 'undefinedundefined', 'a página chega ao sistema');

  void mandar('Browser.close');
  await Promise.race([fechou, esperar(10_000).then(() => Promise.reject(new Error('O programa não fechou.')))]);
  console.log('O programa abre, entra, mostra o QR, não sai da página e fecha.');
} finally {
  programa.kill();
  await Promise.race([fechou, esperar(3000)]);
  rmSync(pasta, { recursive: true, force: true, maxRetries: 5 });
}
process.exit(0);
