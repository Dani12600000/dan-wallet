import { Directory, File, Paths } from 'expo-file-system';
import type { Exemplo, Peca } from 'nucleo';

/** Fotografias que se corrigiram, à espera de irem para o computador, onde servem para treinar a câmara. */
const PASTA = () => new Directory(Paths.document, 'exemplos');
/** Sem computador emparelhado, ficam só as mais recentes. */
const MAXIMO = 200;

export function guardarExemplo(uri: string, pecas: readonly Peca[]): void {
  const pasta = PASTA();
  pasta.create({ intermediates: true, idempotent: true });
  const nome = String(Date.now());
  new File(uri).copySync(new File(pasta, `${nome}.jpg`));
  const caixas = pecas.map(({ x, y, w, h, denominacao }) => ({ x, y, w, h, denominacao }));
  // Escreve-se em último lugar: sem ele, a fotografia não conta.
  new File(pasta, `${nome}.json`).write(JSON.stringify(caixas));
  for (const antigo of listar().slice(0, -MAXIMO)) apagarExemplo(antigo);
}

/** Do mais antigo para o mais recente. */
function listar(): string[] {
  const pasta = PASTA();
  if (!pasta.exists) return [];
  return pasta
    .list()
    .filter((f) => f.name.endsWith('.json'))
    .map((f) => f.name.slice(0, -5))
    .sort();
}

export async function proximoExemplo(): Promise<Exemplo | null> {
  const [nome] = listar();
  if (!nome) return null;
  const [imagem, caixas] = await Promise.all([new File(PASTA(), `${nome}.jpg`).base64(), new File(PASTA(), `${nome}.json`).text()]);
  return { nome, imagem, caixas: JSON.parse(caixas) as Exemplo['caixas'] };
}

export function apagarExemplo(nome: string): void {
  for (const f of [new File(PASTA(), `${nome}.json`), new File(PASTA(), `${nome}.jpg`)]) if (f.exists) f.delete();
}
