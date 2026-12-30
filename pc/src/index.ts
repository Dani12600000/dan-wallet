import { spawn } from 'node:child_process';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { nome } from '../../app/nome.json';
import { arrancar } from './servidor';

/** CARTEIRA_PASTA serve para experimentar sem mexer nas cópias a sério. */
const pasta = process.env.CARTEIRA_PASTA ?? join(homedir(), 'Documents', 'Carteira');

const { url } = await arrancar(pasta);
console.log(`\n  ${nome} no computador\n\n  Página:  ${url}\n  Cópias:  ${pasta}\n\n  Fecha esta janela para terminar.\n`);
if (!process.env.CARTEIRA_SEM_BROWSER) spawn('explorer.exe', [url], { detached: true, stdio: 'ignore' }).unref();
