import type { Bd } from './bd';

export async function lerDefinicao(bd: Bd, chave: string): Promise<string | undefined> {
  const [linha] = await bd.ler<{ valor: string }>('SELECT valor FROM definicao WHERE chave = ?', [chave]);
  return linha?.valor;
}

/** Chama-se dentro de uma transação. */
export async function gravarDefinicao(bd: Bd, chave: string, valor: string): Promise<void> {
  await bd.correr(
    'INSERT INTO definicao (chave, valor) VALUES (?, ?) ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor',
    [chave, valor],
  );
}

/** A última escolha de "Mexeu na minha carteira", para não a repetir em cada dívida. */
export async function lerMexeCarteira(bd: Bd): Promise<boolean> {
  return (await lerDefinicao(bd, 'mexe_carteira')) === '1';
}

export async function gravarMexeCarteira(bd: Bd, mexe: boolean): Promise<void> {
  await bd.transacao(() => gravarDefinicao(bd, 'mexe_carteira', mexe ? '1' : '0'));
}

/** Se a app pede a impressão digital ou o PIN para abrir. */
export async function lerBloqueio(bd: Bd): Promise<boolean> {
  return (await lerDefinicao(bd, 'bloqueio')) === '1';
}

export async function gravarBloqueio(bd: Bd, ligado: boolean): Promise<void> {
  await bd.transacao(() => gravarDefinicao(bd, 'bloqueio', ligado ? '1' : '0'));
}

/** Se os valores aparecem tapados, para mostrar a app a outras pessoas. */
export async function lerEsconderValores(bd: Bd): Promise<boolean> {
  return (await lerDefinicao(bd, 'esconder_valores')) === '1';
}

export async function gravarEsconderValores(bd: Bd, esconder: boolean): Promise<void> {
  await bd.transacao(() => gravarDefinicao(bd, 'esconder_valores', esconder ? '1' : '0'));
}
