import { BrowserWindow, app, dialog, net, shell } from 'electron';
import { autoUpdater } from 'electron-updater';
import { ULTIMA_RELEASE, lerVersaoNova } from 'nucleo';
import { nome } from '../../app/nome.json';

const SEIS_HORAS = 6 * 60 * 60 * 1000;

/** Procura uma versão nova ao abrir e de vez em quando. Sem internet, não incomoda: tenta mais tarde. */
export function procurarAtualizacoes(): void {
  if (!app.isPackaged) return;
  const procurar = process.platform === 'darwin' ? avisarNoMac : prepararAutomatica();
  const tentar = () => void procurar().catch(() => undefined);
  tentar();
  setInterval(tentar, SEIS_HORAS);
}

/** Mostra a pergunta por cima da janela e devolve se foi escolhida a primeira opção. */
async function perguntar(message: string, detail: string, sim: string, nao: string): Promise<boolean> {
  const opcoes = { type: 'info' as const, title: nome, message, detail, buttons: [sim, nao], defaultId: 0, cancelId: 1, noLink: true };
  const janela = BrowserWindow.getAllWindows()[0];
  const { response } = await (janela ? dialog.showMessageBox(janela, opcoes) : dialog.showMessageBox(opcoes));
  return response === 0;
}

/** Windows e Linux: descarrega sozinho, confere o ficheiro e pergunta quando o instala. */
function prepararAutomatica(): () => Promise<unknown> {
  // Os pacotes de Linux pedem a palavra-passe do computador: nunca a pedir só por se fechar o programa.
  const aoFechar = process.platform === 'win32' || !!process.env.APPIMAGE;
  autoUpdater.logger = null;
  autoUpdater.autoInstallOnAppQuit = aoFechar;

  let pronta = '';
  let aInstalar = false;
  autoUpdater.on('update-downloaded', async ({ version }) => {
    if (pronta === version) return;
    pronta = version;
    const agora = await perguntar(
      `A versão ${version} está pronta a instalar`,
      aoFechar ? 'Se não for agora, instala-se quando fechares o programa.' : 'O sistema vai pedir a palavra-passe do computador.',
      'Reiniciar e atualizar',
      aoFechar ? 'Quando fechar' : 'Agora não',
    );
    if (!agora) return;
    aInstalar = true;
    autoUpdater.quitAndInstall(true, true);
    aInstalar = false;
  });
  // Sem quem o ouça, um erro destes fechava o programa.
  autoUpdater.on('error', () => {
    if (aInstalar) dialog.showErrorBox('Não consegui atualizar', `O ${nome} continua na versão ${app.getVersion()}. Podes tentar outra vez ao abri-lo de novo.`);
  });
  return () => autoUpdater.checkForUpdates();
}

/** O Mac só deixa atualizar sozinhos os programas assinados com uma conta paga da Apple. */
let avisada = '';
async function avisarNoMac(): Promise<void> {
  const resposta = await net.fetch(ULTIMA_RELEASE);
  const nova = resposta.ok ? lerVersaoNova(await resposta.json(), app.getVersion()) : null;
  if (!nova || nova.versao === avisada) return;
  avisada = nova.versao;
  const abrir = await perguntar(`Há uma versão nova: ${nova.versao}`, 'No Mac, descarrega-se e instala-se à mão.', 'Abrir a página', 'Agora não');
  if (abrir) await shell.openExternal(nova.pagina);
}
