import { randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { carimbo, diaDe } from 'nucleo';
import { chaveDaSenha, cifrar, decifrar } from './cifra';

/**
 * Cada ficheiro: esta marca, 16 bytes de sal e a base de dados cifrada com a
 * chave que sai da palavra-passe e do sal. A marca e o sal vão autenticados.
 */
const MARCA = Buffer.from('CARTEIRA1\n');
const TAMANHO_SAL = 16;
const NOME = /^carteira-(\d{4})-(\d{2})-(\d{2})-(\d{2})(\d{2})(\d{2})(?:-auto)?\.copia$/;
/** O telemóvel emparelhado e o que está à espera dele. */
const SEGREDO = 'ligacao.segredo';
const MARCA_SEGREDO = Buffer.from('CARTEIRA-L\n');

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

/** Já há alguma coisa cifrada com uma palavra-passe. */
export function existeCofre(pasta: string): boolean {
  return listarCopias(pasta).length > 0 || existsSync(join(pasta, SEGREDO));
}

/** Guardada sozinha, depois de uma mudança na app. */
export function eAutomatica(nome: string): boolean {
  return nome.endsWith('-auto.copia');
}

export function dataDaCopia(nome: string): number {
  const [ano, mes, dia, hora, minuto, segundo] = NOME.exec(nome)!.slice(1).map(Number);
  return new Date(ano!, mes! - 1, dia, hora, minuto, segundo).getTime();
}

interface Lido {
  inicio: Buffer;
  sal: Buffer;
  cifrado: Buffer;
}

/** As cópias guardadas, abertas com a palavra-passe. Esta nunca é escrita no disco. */
export class Cofre {
  private readonly chaves = new Map<string, Buffer>();
  private readonly sal: Buffer;

  /** Confirma a palavra-passe com o que já houver. */
  constructor(
    readonly pasta: string,
    private readonly senha: string,
  ) {
    const [ultima] = this.listar();
    const temSegredo = existsSync(join(pasta, SEGREDO));
    this.sal = ultima ? this.lerCopia(ultima).sal : temSegredo ? this.lerFicheiro(SEGREDO, MARCA_SEGREDO).sal : randomBytes(TAMANHO_SAL);
    if (ultima) this.abrir(ultima);
    else if (temSegredo) this.lerSegredo();
  }

  listar(): string[] {
    return listarCopias(this.pasta);
  }

  eEsta(senha: string): boolean {
    return timingSafeEqual(chaveDaSenha(senha, this.sal), this.chave(this.sal));
  }

  guardar(dados: Uint8Array, agora: number, automatica = false): string {
    // Dois envios no mesmo segundo não se podem substituir um ao outro.
    let momento = agora;
    while (this.listar().some((c) => c.startsWith(`carteira-${carimbo(momento)}`))) momento += 1000;
    const nome = `carteira-${carimbo(momento)}${automatica ? '-auto' : ''}.copia`;
    this.escrever(nome, MARCA, dados);
    return nome;
  }

  /** Apaga uma cópia automática que a seguinte, do mesmo dia, já substitui. As outras nunca se apagam. */
  substituir(antiga: string, nova: string): void {
    const mesmoDia = diaDe(dataDaCopia(antiga)) === diaDe(dataDaCopia(nova));
    if (eAutomatica(antiga) && mesmoDia && antiga !== nova && this.listar().includes(antiga)) unlinkSync(join(this.pasta, antiga));
  }

  guardarSegredo(dados: Uint8Array): void {
    this.escrever(SEGREDO, MARCA_SEGREDO, dados);
  }

  lerSegredo(): Buffer | null {
    if (!existsSync(join(this.pasta, SEGREDO))) return null;
    return this.decifrar(this.lerFicheiro(SEGREDO, MARCA_SEGREDO));
  }

  private escrever(nome: string, marca: Buffer, dados: Uint8Array): void {
    mkdirSync(this.pasta, { recursive: true });
    const inicio = Buffer.concat([marca, this.sal]);
    const ficheiro = join(this.pasta, nome);
    // Só fica com o nome certo depois de estar completo.
    writeFileSync(`${ficheiro}.parcial`, Buffer.concat([inicio, cifrar(this.chave(this.sal), dados, inicio)]), { flush: true });
    renameSync(`${ficheiro}.parcial`, ficheiro);
  }

  abrir(nome: string): Buffer {
    return this.decifrar(this.lerCopia(nome));
  }

  private decifrar({ inicio, sal, cifrado }: Lido): Buffer {
    try {
      return decifrar(this.chave(sal), cifrado, inicio);
    } catch {
      throw new SenhaErrada();
    }
  }

  private lerCopia(nome: string): Lido {
    // O nome pode vir da página: só se aceitam os da lista.
    if (!this.listar().includes(nome)) throw new Error('Essa cópia já não existe.');
    return this.lerFicheiro(nome, MARCA);
  }

  private lerFicheiro(nome: string, marca: Buffer): Lido {
    const bytes = readFileSync(join(this.pasta, nome));
    const fim = marca.length + TAMANHO_SAL;
    if (bytes.length <= fim || !bytes.subarray(0, marca.length).equals(marca)) {
      throw new Error(`O ficheiro ${nome} está danificado.`);
    }
    return { inicio: bytes.subarray(0, fim), sal: bytes.subarray(marca.length, fim), cifrado: bytes.subarray(fim) };
  }

  private chave(sal: Buffer): Buffer {
    const id = sal.toString('hex');
    let chave = this.chaves.get(id);
    if (!chave) this.chaves.set(id, (chave = chaveDaSenha(this.senha, sal)));
    return chave;
  }
}
