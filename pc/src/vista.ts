import { acaoDaRef, contaDaRef, gravarRemoto, type Ref, type RegistoRemoto } from 'nucleo';
import { abrirEmMemoria, type BdMemoria } from './bdMemoria';
import type { NaFila } from './emparelhamento';

/**
 * Os dados como vão ficar no telemóvel: a cópia mais recente com os pedidos à
 * espera já feitos, pelas mesmas regras que a app usa. Só existe em memória.
 */
export class Vista {
  /** Porque é que um pedido, a olhar para esta cópia, já não vai entrar. */
  readonly problemas = new Map<string, string>();

  private constructor(readonly bd: BdMemoria) {}

  /** `fila` vem do mais recente para o mais antigo. */
  static async abrir(copia: Uint8Array, fila: readonly NaFila[]): Promise<Vista> {
    const vista = new Vista(await abrirEmMemoria(copia));
    for (const { registo, resultado } of [...fila].reverse()) {
      // Os que já entraram também contam: a cópia que os traz pode ainda não ter chegado.
      if (resultado?.erro) continue;
      try {
        await vista.fazer(registo);
      } catch (e) {
        if (!resultado) vista.problemas.set(registo.id, e instanceof Error ? e.message : String(e));
      }
    }
    return vista;
  }

  /** Dá erro, sem mudar nada, se não bater certo. */
  async fazer(registo: RegistoRemoto): Promise<void> {
    await gravarRemoto(this.bd, registo, Date.now());
  }

  /** O que as páginas precisam para ligar cada registo ao seu pedido. */
  async marcas(fila: readonly NaFila[]): Promise<Marcas> {
    const pedidos = await this.bd.ler<{ id: string; acao: number | null; conta: number | null }>(
      'SELECT id, acao_id AS acao, conta_id AS conta FROM recebido',
    );
    const refs = new Map(pedidos.map((p) => [p.acao, p.id]));
    const contas = new Map(pedidos.map((p) => [p.conta, p.id]));
    const aEspera = new Set<number>();
    const contasAEspera = new Set<number>();
    for (const { registo, resultado } of fila) {
      if (resultado) continue;
      const acao = await acaoDaRef(this.bd, 'acao' in registo ? registo.acao : registo.id);
      if (acao !== null) aEspera.add(acao);
      if (registo.tipo !== 'conta' && registo.tipo !== 'nome_conta') continue;
      const conta = await contaDaRef(this.bd, registo.tipo === 'conta' ? registo.id : registo.conta);
      if (conta) contasAEspera.add(conta.id);
    }
    return { ref: (acao) => refs.get(acao) ?? acao, conta: (id) => contas.get(id) ?? id, aEspera, contasAEspera };
  }
}

export interface Marcas {
  /** Como se escreve uma ação num endereço ou num pedido. */
  ref(acaoId: number): Ref;
  /** O mesmo para uma conta. */
  conta(contaId: number): Ref;
  /** As ações com pedidos que o telemóvel ainda não gravou. */
  aEspera: ReadonlySet<number>;
  contasAEspera: ReadonlySet<number>;
}

/** Contrário de escrever uma `Ref` num endereço. */
export function lerRef(texto: string | null): Ref {
  return /^\d{1,15}$/.test(texto ?? '') ? Number(texto) : (texto ?? '');
}
