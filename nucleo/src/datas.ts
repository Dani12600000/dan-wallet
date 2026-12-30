const doisDigitos = (n: number) => String(n).padStart(2, '0');

/** "29/12/2026", na hora do telemóvel. */
export function formatarData(momento: number): string {
  const d = new Date(momento);
  return `${doisDigitos(d.getDate())}/${doisDigitos(d.getMonth() + 1)}/${d.getFullYear()}`;
}

/** "23:05". */
export function formatarHora(momento: number): string {
  const d = new Date(momento);
  return `${doisDigitos(d.getHours())}:${doisDigitos(d.getMinutes())}`;
}

/** "29/12/2026 às 23:05". */
export function formatarDataHora(momento: number): string {
  return `${formatarData(momento)} às ${formatarHora(momento)}`;
}

/** Dia sem hora, no formato AAAA-MM-DD. */
export function diaDe(momento: number): string {
  const d = new Date(momento);
  return `${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}-${doisDigitos(d.getDate())}`;
}

/** "2026-12-31" → "31/12/2026". */
export function formatarDia(dia: string): string {
  return dia.split('-').reverse().join('/');
}

/**
 * Lê "31/12/2026", "31/12/26" ou "31/12", que é o próximo 31 de dezembro ou,
 * com `passado`, o último. Devolve AAAA-MM-DD, ou null se a data não existir.
 */
export function lerDia(texto: string, hoje: string, passado = false): string | null {
  const partes = /^(\d{1,2})[/.\- ](\d{1,2})(?:[/.\- ](\d{4}|\d{2}))?$/.exec(texto.trim());
  if (!partes) return null;
  const [, dia = '', mes = '', ano] = partes;
  const montar = (a: number) => {
    const d = new Date(a, Number(mes) - 1, Number(dia));
    const existe = d.getMonth() === Number(mes) - 1 && d.getDate() === Number(dia);
    return existe ? diaDe(d.getTime()) : null;
  };
  if (ano) return montar(ano.length === 2 ? 2000 + Number(ano) : Number(ano));

  const anoAtual = Number(hoje.slice(0, 4));
  const esteAno = montar(anoAtual);
  if (passado) return esteAno && esteAno <= hoje ? esteAno : montar(anoAtual - 1);
  return esteAno && esteAno >= hoje ? esteAno : montar(anoAtual + 1);
}

/** Muda o dia de um momento e mantém a hora, sem passar de `agora`. */
export function mudarDia(momento: number, dia: string, agora: number): number {
  if (dia === diaDe(momento)) return momento;
  const [ano, mes, d] = dia.split('-').map(Number);
  const novo = new Date(momento);
  novo.setFullYear(ano!, mes! - 1, d!);
  return dia === diaDe(agora) ? Math.min(novo.getTime(), agora) : novo.getTime();
}

/** "2026-12-29-2305", para nomes de ficheiros. */
export function carimbo(momento: number): string {
  const d = new Date(momento);
  return `${diaDe(momento)}-${doisDigitos(d.getHours())}${doisDigitos(d.getMinutes())}${doisDigitos(d.getSeconds())}`;
}
