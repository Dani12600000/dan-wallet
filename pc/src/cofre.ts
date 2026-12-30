import { randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { carimbo } from 'nucleo';
import { chaveDaSenha, cifrar, decifrar } from './cifra';

/**
 * Cada ficheiro: esta marca, 16 bytes de sal e a base de dados cifrada com a
 * chave que sai da palavra-passe e do sal. A marca e o sal vão autenticados.
 */
const MARCA = Buffer.from('CARTEIRA1\n');
const TAMANHO_SAL = 16;
const INICIO = MARCA.length + TAMANHO_SAL;
const NOME = /^carteira-(\d{4})-(\d{2})-(\d{2})-(\d{2})(\d{2})(\d{2})\.copia$/;

export const SENHA_MINIMA = 10;

export class SenhaErrada extends Error {
  constructor() {
    super('A palavra-passe não abre as cópias.');
  }
}

/** Os nomes das cópias, da mais recente para a mais antiga. */
export function listarCopias(pasta: string): string[] {
  if (!existsSync(pasta)) return [];
  return readdirSync(pasta).filter((n) => NOME.test(n)).sort().reverse();
}

export function dataDaCopia(nome: string): number {
  const [ano, mes, dia, hora, minuto, segundo] = NOME.exec(nome)!.slice(1).map(Number);
  return new Date(ano!, mes! - 1, dia, hora, minuto, segundo).getTime();
}

/** As cópias guardadas, abertas com a palavra-passe. Esta nunca é escrita no disco. */
export class Cofre {
  private readonly chaves = new Map<string, Buffer>();
  private readonly sal: Buffer;

  /** Confirma a palavra-passe com a cópia mais recente, se houver alguma. */
  constructor(
    readonly pasta: string,
    private readonly senha: string,
  ) {
    const [ultima] = this.listar();
    this.sal = ultima ? this.lerFicheiro(ultima).sal : randomBytes(TAMANHO_SAL);
    if (ultima) this.abrir(ultima);
  }

  listar(): string[] {
    return listarCopias(this.pasta);
  }

  eEsta(senha: string): boolean {
    return timingSafeEqual(chaveDaSenha(senha, this.sal), this.chave(this.sal));
  }

  guardar(dados: Uint8Array, agora: number): string {
    mkdirSync(this.pasta, { recursive: true });
    // Dois envios no mesmo segundo não se podem substituir um ao outro.
    let momento = agora;
    while (existsSync(join(this.pasta, `carteira-${carimbo(momento)}.copia`))) momento += 1000;
    const nome = `carteira-${carimbo(momento)}.copia`;
    const inicio = Buffer.concat([MARCA, this.sal]);
    const ficheiro = join(this.pasta, nome);
    // Só fica com o nome certo depois de estar completo.
    writeFileSync(`${ficheiro}.parcial`, Buffer.concat([inicio, cifrar(this.chave(this.sal), dados, inicio)]), { flush: true });
    renameSync(`${ficheiro}.parcial`, ficheiro);
    return nome;
  }

  abrir(nome: string): Buffer {
    const { inicio, sal, cifrado } = this.lerFicheiro(nome);
    try {
      return decifrar(this.chave(sal), cifrado, inicio);
    } catch {
      throw new SenhaErrada();
    }
  }

  private lerFicheiro(nome: string) {
    // O nome pode vir da página: só se aceitam os da lista.
    if (!this.listar().includes(nome)) throw new Error('Essa cópia já não existe.');
    const bytes = readFileSync(join(this.pasta, nome));
    if (bytes.length <= INICIO || !bytes.subarray(0, MARCA.length).equals(MARCA)) {
      throw new Error(`O ficheiro ${nome} está danificado.`);
    }
    return { inicio: bytes.subarray(0, INICIO), sal: bytes.subarray(MARCA.length, INICIO), cifrado: bytes.subarray(INICIO) };
  }

  private chave(sal: Buffer): Buffer {
    const id = sal.toString('hex');
    let chave = this.chaves.get(id);
    if (!chave) this.chaves.set(id, (chave = chaveDaSenha(this.senha, sal)));
    return chave;
  }
}
