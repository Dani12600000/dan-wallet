import { homedir } from 'node:os';
import { join } from 'node:path';
import { BrowserWindow, Menu, app, dialog, nativeTheme, session } from 'electron';
import { nome } from '../../app/nome.json';
import { procurarAtualizacoes } from './atualizar';
import { Bluetooth } from './bluetooth';
import { escolherPasta, explicarArranque, portaDaPagina } from './pasta';
import { arrancar, type Programa } from './servidor';

/** O programa instalado: a mesma página, numa janela própria. */
let programa: Programa | null = null;
let janela: BrowserWindow | null = null;

/** As cores do fundo em estilo.ts, para a janela não piscar a branco ao abrir. */
const fundo = () => (nativeTheme.shouldUseDarkColors ? '#2B2415' : '#F7C873');

function abrirJanela(url: string): void {
  const origem = new URL(url).origin;
  janela = new BrowserWindow({
    width: 1120,
    height: 800,
    minWidth: 480,
    minHeight: 480,
    title: nome,
    backgroundColor: fundo(),
    show: false,
    ...(process.platform === 'linux' && { icon: join(__dirname, 'icone.png') }),
    // Sem "persist:", os cookies e as páginas vistas só existem em memória.
    webPreferences: { partition: 'pagina', sandbox: true, contextIsolation: true, nodeIntegration: false, devTools: !app.isPackaged, spellcheck: false },
  });
  const { webContents } = janela;
  const { navigationHistory } = webContents;
  janela.once('ready-to-show', () => janela?.show());
  janela.on('closed', () => (janela = null));

  // A janela é só para esta página: nada a leva para outro sítio nem abre outras.
  webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  const soAqui = (e: Electron.Event, destino: string) => {
    if (new URL(destino).origin !== origem) e.preventDefault();
  };
  webContents.on('will-navigate', (e) => soAqui(e, e.url));
  webContents.on('will-redirect', (e) => soAqui(e, e.url));

  // O que os browsers fazem para voltar atrás: os botões do rato e Alt com as setas.
  janela.on('app-command', (_, comando) => {
    if (comando === 'browser-backward') navigationHistory.goBack();
    if (comando === 'browser-forward') navigationHistory.goForward();
  });
  webContents.on('before-input-event', (e, tecla) => {
    if (tecla.type !== 'keyDown' || !tecla.alt || tecla.control || tecla.shift || process.platform === 'darwin') return;
    if (tecla.key === 'ArrowLeft') navigationHistory.goBack();
    else if (tecla.key === 'ArrowRight') navigationHistory.goForward();
    else return;
    e.preventDefault();
  });

  void janela.loadURL(url);
}

/** Uma janela que nunca se mostra, só para o Bluetooth do Chromium. */
function ligarBluetooth({ url, recetor, precisaDeBluetooth }: Programa): Bluetooth {
  const origem = new URL(url).origin;
  let escondida: BrowserWindow | null = null;
  const abrir = (): BrowserWindow => {
    const nova = new BrowserWindow({
      show: false,
      webPreferences: {
        partition: 'bluetooth',
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        backgroundThrottling: false,
        // No Linux, o Chromium ainda o traz desligado.
        enableBlinkFeatures: 'WebBluetooth',
      },
    });
    nova.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    nova.webContents.on('will-navigate', (e) => e.preventDefault());
    nova.webContents.on('select-bluetooth-device', (e, aparelhos, escolher) => {
      e.preventDefault();
      const id = bluetooth.escolher(aparelhos.map((a) => a.deviceId));
      if (id) escolher(id);
    });
    nova.webContents.session.setPermissionRequestHandler((_, __, responder) => responder(false));
    return nova;
  };
  const bluetooth = new Bluetooth(
    {
      correr: (codigo) => escondida!.webContents.executeJavaScript(codigo, true),
      async recomecar() {
        escondida ??= abrir();
        await escondida.loadURL(`${origem}/bluetooth`);
      },
    },
    recetor,
    precisaDeBluetooth,
  );
  // Fechar a janela do programa fecha tudo, mesmo com esta aberta.
  janela?.on('closed', () => {
    bluetooth.parar();
    escondida?.destroy();
  });
  void bluetooth.correr();
  return bluetooth;
}

async function comecar(): Promise<void> {
  await app.whenReady();
  // No Mac, copiar e colar só funcionam com um menu. Nos outros a barra não fazia falta.
  Menu.setApplicationMenu(
    process.platform === 'darwin' ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]) : null,
  );
  // A página só precisa de copiar a imagem da dívida.
  const pagina = session.fromPartition('pagina');
  pagina.setPermissionRequestHandler((_, pedido, responder) => responder(pedido === 'clipboard-sanitized-write'));
  pagina.setPermissionCheckHandler((_, pedido) => pedido === 'clipboard-sanitized-write');

  // A pasta dos documentos pode ter sido mudada de sítio, para o OneDrive por exemplo.
  const pasta = escolherPasta([app.getPath('documents'), join(homedir(), 'Documents')]);
  programa = await arrancar(pasta, portaDaPagina());
  abrirJanela(programa.url);
  ligarBluetooth(programa);
  procurarAtualizacoes();
}

// Abrir outra vez o programa só traz para a frente a janela que já existe.
if (!process.env.CARTEIRA_PASTA && !app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (janela?.isMinimized()) janela.restore();
    janela?.focus();
  });
  app.on('window-all-closed', () => app.quit());
  app.on('will-quit', () => programa?.fechar());
  comecar().catch((e: unknown) => {
    dialog.showErrorBox(`Não consegui abrir o ${nome}`, explicarArranque(e));
    app.exit(1);
  });
}
