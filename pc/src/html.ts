/** HTML já pronto. Tudo o resto que entre num modelo é escapado. */
export class Html {
  constructor(readonly texto: string) {}
}

type Valor = Html | string | number | null | undefined | false | readonly Valor[];

export function html(partes: TemplateStringsArray, ...valores: Valor[]): Html {
  return new Html(partes.map((p, i) => p + escrever(valores[i])).join(''));
}

function escrever(valor: Valor): string {
  if (valor === null || valor === undefined || valor === false) return '';
  if (valor instanceof Html) return valor.texto;
  if (Array.isArray(valor)) return valor.map(escrever).join('');
  return String(valor).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}
