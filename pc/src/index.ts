import { spawn } from 'node:child_process';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { nome } from '../../app/nome.json';
import { escolherPasta, explicarArranque, portaDaPagina } from './pasta';
import { arrancar } from './servidor';

/** O programa sem a janela, com a página no browser. Serve para o desenvolver; quem o usa instala o de janela.ts. */
const pasta = escolherPasta([join(homedir(), 'Documents')]);

try {
  const { url } = await arrancar(pasta, portaDaPagina());
  console.log(`\n  ${nome} no computador\n\n  Página:  ${url}\n  Cópias:  ${pasta}\n\n  Fecha esta janela para terminar.\n`);
  const abrir = { win32: 'explorer.exe', darwin: 'open' }[process.platform as string] ?? 'xdg-open';
  if (!process.env.CARTEIRA_SEM_BROWSER) spawn(abrir, [url], { detached: true, stdio: 'ignore' }).unref();
} catch (e) {
  console.error(`\n  ${explicarArranque(e)}\n`);
  process.exitCode = 1;
}
