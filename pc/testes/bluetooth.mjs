/**
 * Abre o programa com um telemóvel a fingir, dado pelo próprio Chromium, e confirma que a
 * janela escondida o procura, escolhe, liga e fica à espera dos pedidos:
 *   node instalador.mjs --preparar && node testes/bluetooth.mjs
 * O que passa na ligação está em pc.test.ts: o Chromium não deixa fingir essa parte.
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as esperar } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const PORTA = 9334;
const MORADA = '09:09:09:09:09:09';
const ids = Object.fromEntries(
  [...readFileSync(new URL('../../nucleo/src/ligacao.ts', import.meta.url), 'utf8').matchAll(/(servico|pedido|resposta): '([0-9a-f-]{36})'/g)].map((m) => [m[1], m[2]]),
);
const pasta = mkdtempSync(join(tmpdir(), 'dan-wallet-'));
const electron = createRequire(import.meta.url)('electron');
const programa = spawn(electron, [fileURLToPath(new URL('../pronto', import.meta.url)), `--remote-debugging-port=${PORTA}`], {
  env: { ...process.env, CARTEIRA_PASTA: pasta },
  stdio: 'inherit',
});
const fechou = new Promise((certo) => programa.once('exit', certo).once('error', certo));

async function ate(oQue, tarefa, tempo = 20_000) {
  for (const fim = Date.now() + tempo; Date.now() < fim; await esperar(150)) {
    const resultado = await Promise.resolve().then(tarefa).catch(() => null);
    if (resultado) return resultado;
  }
  throw new Error(`Passou o tempo: ${oQue}`);
}

const perguntar = async (caminho) => (await fetch(`http://127.0.0.1:${PORTA}/json${caminho}`)).json();
/** Liga-se a uma das janelas do programa. */
const janela = async (oQue, qual, tempo) => falarCom((await ate(oQue, async () => (await perguntar('')).find((p) => qual(p.url)), tempo)).webSocketDebuggerUrl);

async function falarCom(endereco) {
  const canal = new WebSocket(endereco);
  await new Promise((certo, falhou) => Object.assign(canal, { onopen: certo, onerror: falhou }));
  const respostas = new Map();
  const ouvintes = [];
  canal.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) respostas.get(m.id)(m);
    else ouvintes.forEach((o) => o(m));
  };
  let pedidos = 0;
  const mandar = (method, params = {}) =>
    new Promise((certo, falhou) => {
      respostas.set(++pedidos, (m) => (m.error ? falhou(new Error(`${method}: ${m.error.message}`)) : certo(m.result)));
      canal.send(JSON.stringify({ id: pedidos, method, params }));
    });
  const correr = async (expression) => (await mandar('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result.value;
  return { mandar, correr, ouvir: (o) => ouvintes.push(o) };
}

try {
  const pagina = await janela('abrir a janela', (u) => u.startsWith('http://127.0.0.1:') && !u.endsWith('/bluetooth'));
  await ate('a página de entrada', () => pagina.correr(`!!document.querySelector('[name=repetida]')`));
  await pagina.correr(`for (const c of document.querySelectorAll('input')) c.value = 'cavalo certo bateria'; document.querySelector('form').requestSubmit()`);

  // O Bluetooth a fingir é do browser inteiro, e não de uma janela.
  const browser = await falarCom((await perguntar('/version')).webSocketDebuggerUrl);
  const passos = [];
  const { mandar } = browser;
  const responder = (m) => {
    const { type: tipo, characteristicId } = m.params ?? {};
    if (m.method === 'BluetoothEmulation.gattOperationReceived') {
      passos.push(tipo);
      return mandar('BluetoothEmulation.simulateGATTOperationResponse', { address: MORADA, type: tipo, code: 0 });
    }
    if (m.method === 'BluetoothEmulation.characteristicOperationReceived') {
      passos.push(tipo);
      return mandar('BluetoothEmulation.simulateCharacteristicOperationResponse', { characteristicId, type: tipo, code: 0 });
    }
  };
  browser.ouvir((m) => void responder(m)?.catch((e) => console.error(String(e))));
  await mandar('BluetoothEmulation.enable', { state: 'powered-on', leSupported: true });
  await mandar('BluetoothEmulation.simulatePreconnectedPeripheral', { address: MORADA, name: 'Telemóvel', manufacturerData: [], knownServiceUuids: [ids.servico] });
  const { serviceId } = await mandar('BluetoothEmulation.addService', { address: MORADA, serviceUuid: ids.servico });
  const { characteristicId } = await mandar('BluetoothEmulation.addCharacteristic', { serviceId, characteristicUuid: ids.pedido, properties: { notify: true } });
  await mandar('BluetoothEmulation.addDescriptor', { characteristicId, descriptorUuid: '00002902-0000-1000-8000-00805f9b34fb' });
  await mandar('BluetoothEmulation.addCharacteristic', { serviceId, characteristicUuid: ids.resposta, properties: { write: true, writeWithoutResponse: true } });
  const escondida = await janela('a janela do Bluetooth', (u) => u.endsWith('/bluetooth'), 40_000);
  await ate('o computador ligar-se ao telemóvel', () => passos.includes('subscribe-to-notifications'), 45_000);
  await ate('a janela ficar à espera de um pedido', () => escondida.correr('resposta !== null && avisar !== null && !caiu'));
  console.log(`O programa encontrou o telemóvel e ligou-se: ${passos.join(', ')}.`);
  void pagina.mandar('Browser.close').catch(() => undefined);
  await Promise.race([fechou, esperar(10_000).then(() => Promise.reject(new Error('O programa não fechou.')))]);
} finally {
  programa.kill();
  await Promise.race([fechou, esperar(3000)]);
  rmSync(pasta, { recursive: true, force: true, maxRetries: 5 });
}
process.exit(0);
