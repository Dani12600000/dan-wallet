import {
  DENOMINACOES,
  categoriaDoItem,
  contaDoItem,
  formatarData,
  formatarDia,
  formatarHora,
  lerCarteira,
  lerContas,
  lerDividas,
  lerHistorico,
  nomeDenominacao,
  tituloDoItem,
  type Bd,
  type Centimos,
} from 'nucleo';

export type Tabela = 'carteira' | 'dividas' | 'historico';

const TABELAS: Record<Tabela, (bd: Bd) => Promise<(string | number)[][]>> = {
  async carteira(bd) {
    const quantidades = await lerCarteira(bd);
    const linhas = DENOMINACOES.filter((d) => quantidades[d]).map((d) => [
      nomeDenominacao(d),
      quantidades[d]!,
      euros(d * quantidades[d]!),
    ]);
    const contas = (await lerContas(bd)).map((c) => [texto(c.nome), '', euros(c.saldo)]);
    return [['Nota ou moeda', 'Quantidade', 'Valor'], ...linhas, ...(contas.length > 1 ? [[], ['Conta', '', 'Valor'], ...contas] : [])];
  },
  async dividas(bd) {
    const linhas = (await lerDividas(bd)).map((d) => [
      texto(d.pessoa),
      d.sentido === 'devem_me' ? 'Deve-me' : 'Eu devo',
      texto(d.descricao),
      euros(d.falta),
      formatarData(d.criadaEm),
      d.dataLimite ? formatarDia(d.dataLimite) : '',
    ]);
    return [['Pessoa', 'Sentido', 'Descrição', 'Falta', 'Desde', 'Data-limite'], ...linhas];
  },
  async historico(bd) {
    const linhas = (await lerHistorico(bd)).map((i) => [
      formatarData(i.data),
      formatarHora(i.data),
      texto(tituloDoItem(i)),
      texto(i.divida?.pessoa),
      texto([i.divida?.descricao, i.descricao].filter(Boolean).join(' · ')),
      i.divida ? euros(i.divida.valor) : '',
      i.divida ? euros(i.divida.juros) : '',
      i.carteira === null ? '' : euros(i.carteira),
      texto(i.transferencia ? `${i.conta.nome} → ${i.transferencia.para.nome}` : contaDoItem(i)),
      i.transferencia ? euros(i.transferencia.valor) : '',
      texto(categoriaDoItem(i)),
    ]);
    return [['Data', 'Hora', 'Registo', 'Pessoa', 'Descrição', 'Valor da dívida', 'Juros', 'Carteira', 'Conta', 'Entre contas', 'Categoria'], ...linhas];
  },
};

/** Para o Excel em português: ponto e vírgula entre colunas, e BOM por causa dos acentos. */
export async function exportarCsv(bd: Bd, tabela: Tabela): Promise<string> {
  const linhas = await TABELAS[tabela](bd);
  return '\uFEFF' + linhas.map((l) => l.map(celula).join(';') + '\r\n').join('');
}

function celula(valor: string | number): string {
  const t = String(valor);
  return /[";\r\n]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t;
}

/** O que foi escrito à mão: começado por um destes sinais, o Excel lia-o como fórmula. */
function texto(valor: string | null | undefined): string {
  return valor && /^[=+\-@\t\r]/.test(valor) ? `'${valor}` : (valor ?? '');
}

/** "-12,50", para o Excel somar. */
function euros(valor: Centimos): string {
  return (valor / 100).toFixed(2).replace('.', ',');
}
