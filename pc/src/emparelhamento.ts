import { randomBytes, randomUUID } from 'node:crypto';
import type { RegistoRemoto, Resultado } from 'nucleo';
import type { Cofre } from './cofre';

export interface NaFila {
  registo: RegistoRemoto;
  /** Já foi para o telemóvel, que ainda não respondeu. Já não se pode cancelar. */
  entregue: boolean;
  resultado: { erro: string | null; em: number } | null;
}

interface Guardado {
  /** A chave definitiva e o sítio onde o telemóvel espera encontrar o computador. */
  telemovel: { chave: string; endereco: string; porta: number } | null;
  fila: NaFila[];
}

/** Quantos registos já respondidos continuam na página. */
const RESPONDIDOS = 10;
/** A app pergunta de 3 em 3 segundos. */
const TEMPO_LIGADO = 12_000;

/** O telemóvel emparelhado e os registos à espera dele. Fica gravado, cifrado com a palavra-passe. */
export class Emparelhamento {
  private guardado: Guardado = { telemovel: null, fila: [] };
  /** Só passa a definitivo quando o telemóvel o usar: a resposta com a chave pode perder-se. */
  private porConfirmar: Guardado['telemovel'] = null;
  private visto = 0;

  constructor(private readonly cofre: Cofre) {
    const texto = cofre.lerSegredo();
    if (texto) this.guardado = JSON.parse(texto.toString()) as Guardado;
  }

  get telemovel() {
    return this.guardado.telemovel;
  }

  /** Do mais recente para o mais antigo. */
  get fila(): readonly NaFila[] {
    return [...this.guardado.fila].reverse();
  }

  get ligado(): boolean {
    return Date.now() - this.visto < TEMPO_LIGADO;
  }

  chaves(): Buffer[] {
    return [this.telemovel, this.porConfirmar].flatMap((t) => (t ? [Buffer.from(t.chave, 'hex')] : []));
  }

  criarChave(endereco: string, porta: number): Buffer {
    const chave = randomBytes(32);
    this.porConfirmar = { chave: chave.toString('hex'), endereco, porta };
    return chave;
  }

  /** O telemóvel fez um pedido com esta chave. Devolve true se acabou de emparelhar. */
  usou(chave: Buffer): boolean {
    this.visto = Date.now();
    if (this.porConfirmar?.chave !== chave.toString('hex')) return false;
    this.guardar({ telemovel: this.porConfirmar });
    this.porConfirmar = null;
    return true;
  }

  desemparelhar(): void {
    this.porConfirmar = null;
    this.visto = 0;
    this.guardar({ telemovel: null });
  }

  acrescentar(registo: Registo): void {
    const novo = { ...registo, id: randomUUID() } as RegistoRemoto;
    this.guardar({ fila: [...this.guardado.fila, { registo: novo, entregue: false, resultado: null }] });
  }

  cancelar(id: string): void {
    this.guardar({ fila: this.guardado.fila.filter((f) => f.registo.id !== id || f.entregue) });
  }

  /** Regista as respostas do telemóvel e devolve o que ainda falta entrar. */
  sincronizar(resultados: Resultado[]): { registos: RegistoRemoto[]; mudou: boolean } {
    let mudou = false;
    const fila = this.guardado.fila.map((f) => {
      if (f.resultado) return f;
      const resposta = resultados.find((r) => r.id === f.registo.id);
      if (!resposta && f.entregue) return f;
      mudou = true;
      return { ...f, entregue: true, resultado: resposta ? { erro: resposta.erro, em: Date.now() } : null };
    });
    if (mudou) {
      const antigos = fila.filter((f) => f.resultado).slice(0, -RESPONDIDOS);
      this.guardar({ fila: fila.filter((f) => !antigos.includes(f)) });
    }
    return { registos: fila.filter((f) => !f.resultado).map((f) => f.registo), mudou };
  }

  private guardar(mudancas: Partial<Guardado>): void {
    const novo = { ...this.guardado, ...mudancas };
    this.cofre.guardarSegredo(Buffer.from(JSON.stringify(novo)));
    this.guardado = novo;
  }
}

type SemId<T> = T extends unknown ? Omit<T, 'id'> : never;
/** Um registo como sai do formulário. */
export type Registo = SemId<RegistoRemoto>;
