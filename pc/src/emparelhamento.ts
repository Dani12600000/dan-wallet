import { randomBytes } from 'node:crypto';
import { VERSAO_REMOTO, type RegistoRemoto, type Resultado } from 'nucleo';
import type { Cofre } from './cofre';
import type { Via } from './recetor';

export interface NaFila {
  registo: RegistoRemoto;
  /** Já foi para o telemóvel, que ainda não respondeu. Já não se pode cancelar. */
  entregue: boolean;
  resultado: { erro: string | null; em: number } | null;
}

interface Guardado {
  /** A chave definitiva e o sítio onde o telemóvel espera encontrar o computador. */
  telemovel: { chave: string; endereco: string; porta: number; procura?: boolean } | null;
  fila: NaFila[];
  /** Se a página tapa os valores. Não muda o olho da app. */
  escondidos?: boolean;
}

/** Quantos registos já respondidos se guardam. Têm de chegar até vir a cópia que já os traz. */
const RESPONDIDOS = 100;
/** A app pergunta de 3 em 3 segundos. */
const TEMPO_LIGADO = 12_000;

/** O telemóvel emparelhado e os registos à espera dele. Fica gravado, cifrado com a palavra-passe. */
export class Emparelhamento {
  private guardado: Guardado = { telemovel: null, fila: [] };
  /** Só passa a definitivo quando o telemóvel o usar: a resposta com a chave pode perder-se. */
  private porConfirmar: Guardado['telemovel'] = null;
  private visto = 0;
  /** Por onde veio o último pedido. */
  via: Via = 'rede';
  /** Muda quando os pedidos à espera deixam de ser os mesmos. */
  versao = 0;
  /** A app que se ligou não sabe gravar todos os pedidos. */
  appAntiga = false;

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

  get escondidos(): boolean {
    return !!this.guardado.escondidos;
  }

  set escondidos(escondidos: boolean) {
    this.guardar({ escondidos });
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
  usou(chave: Buffer, via: Via = 'rede'): boolean {
    this.visto = Date.now();
    this.via = via;
    if (this.porConfirmar?.chave !== chave.toString('hex')) return false;
    this.guardar({ telemovel: this.porConfirmar });
    this.porConfirmar = null;
    return true;
  }

  /** A app sabe procurar o computador: já não faz mal o endereço mudar. */
  sabeProcurar(): void {
    const { telemovel } = this;
    if (telemovel && !telemovel.procura) this.guardar({ telemovel: { ...telemovel, procura: true } });
  }

  desemparelhar(): void {
    this.porConfirmar = null;
    this.visto = 0;
    this.guardar({ telemovel: null });
  }

  /** `registo` já foi experimentado na vista, por isso ela não tem de ser refeita. */
  acrescentar(registo: RegistoRemoto): void {
    this.guardar({ fila: [...this.guardado.fila, { registo, entregue: false, resultado: null }] });
  }

  cancelar(id: string): void {
    this.guardar({ fila: this.guardado.fila.filter((f) => f.registo.id !== id || f.entregue) });
    this.versao++;
  }

  /** Regista as respostas do telemóvel e devolve o que ainda falta entrar. */
  sincronizar(resultados: Resultado[], versaoDaApp?: number): { registos: RegistoRemoto[]; mudou: boolean } {
    const antiga = versaoDaApp !== VERSAO_REMOTO;
    let mudou = antiga !== this.appAntiga;
    this.appAntiga = antiga;
    const fila = this.guardado.fila.map((f) => {
      if (f.resultado) return f;
      const resposta = resultados.find((r) => r.id === f.registo.id);
      if (!resposta && (f.entregue || antiga)) return f;
      mudou = true;
      if (resposta?.erro) this.versao++;
      return { ...f, entregue: true, resultado: resposta ? { erro: resposta.erro, em: Date.now() } : null };
    });
    if (mudou) {
      const antigos = fila.filter((f) => f.resultado).slice(0, -RESPONDIDOS);
      this.guardar({ fila: fila.filter((f) => !antigos.includes(f)) });
    }
    if (antiga) return { registos: [], mudou };
    return { registos: fila.filter((f) => !f.resultado).map((f) => f.registo), mudou };
  }

  private guardar(mudancas: Partial<Guardado>): void {
    const novo = { ...this.guardado, ...mudancas };
    this.cofre.guardarSegredo(Buffer.from(JSON.stringify(novo)));
    this.guardado = novo;
  }
}
