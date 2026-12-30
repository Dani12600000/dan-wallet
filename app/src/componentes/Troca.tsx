import { useMemo, useState } from 'react';
import { View } from 'react-native';
import {
  DENOMINACOES,
  NOTA_500,
  formatarEuros,
  lerCarteira,
  lerMostrar500,
  problemaDaTroca,
  propor,
  sugerirTroco,
  total,
  type Bd,
  type Denominacao,
  type Direcao,
  type Quantidades,
  type Troca,
} from 'nucleo';
import { useDados } from '../bd/contexto';
import { Botao } from './Botao';
import { LinhaContagem } from './LinhaContagem';
import { Texto } from './Texto';

const VAZIA: Troca = { sai: {}, entra: {} };

async function lerNotas(bd: Bd) {
  const [carteira, mostrar500] = await Promise.all([lerCarteira(bd), lerMostrar500(bd)]);
  return { carteira, mostrar500 };
}

interface Registada {
  /** O que havia na carteira antes do registo. */
  carteira: Quantidades;
  corrigida: { valor: number; troca: Troca } | null;
}

/**
 * A proposta de notas e moedas para um valor, com as correções feitas à mão. Ao
 * alterar um registo antigo, `registada` traz o que ele tinha gravado.
 */
export function useTroca(direcao: Direcao, valor: number | null, registada?: Registada) {
  const { dados: lidos } = useDados(lerNotas);
  const carteira = registada?.carteira;
  const dados = useMemo(() => lidos && { ...lidos, carteira: carteira ?? lidos.carteira }, [lidos, carteira]);
  const [corrigida, setCorrigida] = useState(registada?.corrigida ?? null);

  const proposta = useMemo(
    () => (dados && valor ? (propor(direcao, valor, dados.carteira) ?? VAZIA) : VAZIA),
    [direcao, valor, dados],
  );
  // As correções só valem para o valor em que foram feitas.
  const troca = corrigida && corrigida.valor === valor ? corrigida.troca : proposta;

  const mudar = (lado: Direcao, denominacao: Denominacao, quantidade: number) => {
    if (!dados || !valor) return;
    const novo: Quantidades = { ...troca[lado], [denominacao]: quantidade };
    const nova: Troca = { ...troca, [lado]: novo };
    // Mudar o que se entrega ou recebe refaz o troco. Mudar o troco não mexe no resto.
    if (lado === direcao) nova[direcao === 'sai' ? 'entra' : 'sai'] = sugerirTroco(direcao, valor, novo, dados.carteira);
    setCorrigida({ valor, troca: nova });
  };

  return {
    direcao,
    valor,
    dados,
    proposta,
    troca,
    mudar,
    problema: dados && valor ? problemaDaTroca(direcao, valor, troca, dados.carteira) : null,
    pronta: !!dados && !!valor,
  };
}

type EstadoTroca = ReturnType<typeof useTroca>;

/** "Entregas 5,00 € e recebes 1,60 € de troco", ou o que falta acertar. */
export function resumoDaTroca({ direcao, troca, problema }: EstadoTroca): string {
  if (problema) return problema;
  const passa = formatarEuros(total(troca[direcao]));
  const troco = total(troca[direcao === 'sai' ? 'entra' : 'sai']);
  if (direcao === 'sai') return troco ? `Entregas ${passa} e recebes ${formatarEuros(troco)} de troco` : `Entregas ${passa} certos`;
  return troco ? `Recebes ${passa} e dás ${formatarEuros(troco)} de troco` : `Recebes ${passa} certos`;
}

export function ListaTroca({ estado }: { estado: EstadoTroca }) {
  const { direcao, valor, dados, troca, proposta, mudar } = estado;
  const [todas, setTodas] = useState(false);
  if (!dados || !valor) return null;

  const lista = (lado: Direcao, titulo: string) => {
    const doTroco = lado !== direcao;
    if (doTroco && !todas && total(troca[lado]) === 0 && total(troca[direcao]) <= valor) return null;
    const linhas = DENOMINACOES.filter((d) => {
      // As da proposta ficam à vista mesmo a zero, para as linhas não saltarem ao corrigir.
      if (troca[lado][d] || proposta[lado][d]) return true;
      if (!todas) return false;
      return lado === 'sai' ? !!dados.carteira[d] : d !== NOTA_500 || dados.mostrar500;
    });
    return (
      <View style={{ gap: 10, marginTop: 8 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Texto forte>{titulo}</Texto>
          <Texto forte>{formatarEuros(total(troca[lado]))}</Texto>
        </View>
        {linhas.map((d) => (
          <LinhaContagem
            key={d}
            denominacao={d}
            quantidade={troca[lado][d] ?? 0}
            maximo={lado === 'sai' ? (dados.carteira[d] ?? 0) : undefined}
            aoMudar={(quantidade) => mudar(lado, d, quantidade)}
          />
        ))}
      </View>
    );
  };

  return (
    <>
      {direcao === 'sai' ? lista('sai', 'Entregas') : lista('entra', 'Recebes')}
      {direcao === 'sai' ? lista('entra', 'Troco que recebes') : lista('sai', 'Troco que dás')}
      {!todas && <Botao texto="Outras notas e moedas" secundario aoTocar={() => setTodas(true)} />}
    </>
  );
}
