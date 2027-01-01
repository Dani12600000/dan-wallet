/** Em que se gastou. O `id` fica na base de dados: nunca se muda. */
export const CATEGORIAS = [
  { id: 'comida', nome: 'Comida', desenho: 'M5 3v7a3 3 0 0 0 6 0V3M8 3v18M17 3c-2 2-3 4-3 7v3h3m0-10v18' },
  {
    id: 'transportes',
    nome: 'Transportes',
    desenho: 'M6 4h12a2 2 0 0 1 2 2v10H4V6a2 2 0 0 1 2-2zM4 11h16M7 16v3M17 16v3M8 13.5h.01M16 13.5h.01',
  },
  { id: 'compras', nome: 'Compras', desenho: 'M5 8h14l1 12H4zM9 8V7a3 3 0 0 1 6 0v1' },
  { id: 'lazer', nome: 'Lazer', desenho: 'M4 7h16v3.5a1.7 1.7 0 0 0 0 3.4V17H4v-3.1a1.7 1.7 0 0 0 0-3.4zM14 7v10' },
  { id: 'outra', nome: 'Outra', desenho: 'M12 3l7.8 4.5v9L12 21l-7.8-4.5v-9zM4.2 7.5L12 12l7.8-4.5M12 12v9' },
] as const;

export type Categoria = (typeof CATEGORIAS)[number]['id'];

export const SEM_CATEGORIA = { nome: 'Sem categoria', desenho: 'M4.7 12a.3.3 0 1 0 .6 0a.3.3 0 1 0-.6 0M11.7 12a.3.3 0 1 0 .6 0a.3.3 0 1 0-.6 0M18.7 12a.3.3 0 1 0 .6 0a.3.3 0 1 0-.6 0' };

/** Null se não for nenhuma que esta versão conheça. */
export function lerCategoria(id: string | null | undefined): Categoria | null {
  return CATEGORIAS.find((c) => c.id === id)?.id ?? null;
}

export function dadosDaCategoria(id: Categoria | null): { nome: string; desenho: string } {
  return CATEGORIAS.find((c) => c.id === id) ?? SEM_CATEGORIA;
}
