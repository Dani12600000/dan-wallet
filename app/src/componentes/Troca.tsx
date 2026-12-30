import { use, useMemo, useState } from 'react';
import { Modal, View } from 'react-native';
import {
  DENOMINACOES,
  NOTA_500,
  corrigirTroca,
  descreverTroca,
  formatarEuros,
  lerCarteira,
  lerMostrar500,
  problemaDaTroca,
  propor,
  total,
  type Bd,
  type Denominacao,
  type Direcao,
  type Quantidades,
  type Troca,
} from 'nucleo';
import { useDados } from '../bd/contexto';
import { Aberta } from './Bloqueio';
import { Botao } from './Botao';
import { ContadorCamara } from './ContadorCamara';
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
 * alterar um registo antigo, `registada` traz o que ele tinha gravado. `jaContado`
 * é o que a câmara contou antes de se abrir o ecrã.
 */
export function useTroca(direcao: Direcao, valor: number | null, registada?: Registada, jaContado?: Quantidades) {
  const { dados: lidos } = useDados(lerNotas);
  const carteira = registada?.carteira;
  const dados = useMemo(() => lidos && { ...lidos, carteira: carteira ?? lidos.carteira }, [lidos, carteira]);
  const [corrigida, setCorrigida] = useState(registada?.corrigida ?? null);
  // O que se contou continua a valer quando o valor muda: só muda o troco.
  const [contado, setContado] = useState(jaContado ?? null);

  const proposta = useMemo(() => {
    if (!dados || !valor) return VAZIA;
    if (contado) return corrigirTroca(direcao, valor, VAZIA, direcao, contado, dados.carteira);
    return propor(direcao, valor, dados.carteira) ?? VAZIA;
  }, [direcao, valor, dados, contado]);
  // As correções só valem para o valor em que foram feitas.
  const troca = corrigida && corrigida.valor === valor ? corrigida.troca : proposta;

  const mudar = (lado: Direcao, denominacao: Denominacao, quantidade: number) => {
    if (!dados || !valor) return;
    const nova = corrigirTroca(direcao, valor, troca, lado, { ...troca[lado], [denominacao]: quantidade }, dados.carteira);
    setCorrigida({ valor, troca: nova });
  };

  /** Fica com o que a câmara contou, em vez da proposta. */
  const contar = (lado: Direcao, quantidades: Quantidades) => {
    if (lado !== direcao) {
      if (valor) setCorrigida({ valor, troca: { ...troca, [lado]: quantidades } });
      return;
    }
    setCorrigida(null);
    setContado(quantidades);
  };

  return {
    direcao,
    valor,
    dados,
    proposta,
    troca,
    mudar,
    contar,
    problema: dados && valor ? problemaDaTroca(direcao, valor, troca, dados.carteira) : null,
    pronta: !!dados && !!valor,
  };
}

type EstadoTroca = ReturnType<typeof useTroca>;

/** "Entregas 5,00 € e recebes 1,60 € de troco", ou o que falta acertar. */
export function resumoDaTroca({ direcao, troca, problema }: EstadoTroca): string {
  return problema ?? descreverTroca(direcao, troca);
}

export function ListaTroca({ estado }: { estado: EstadoTroca }) {
  const { direcao, valor, dados, troca, proposta, mudar, contar } = estado;
  const [todas, setTodas] = useState(false);
  const [camara, setCamara] = useState<Direcao | null>(null);
  const aberta = use(Aberta);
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
        <Botao texto={doTroco ? 'Conferir o troco com a câmara' : 'Contar com a câmara'} secundario aoTocar={() => setCamara(lado)} />
      </View>
    );
  };

  return (
    <>
      {direcao === 'sai' ? lista('sai', 'Entregas') : lista('entra', 'Recebes')}
      {direcao === 'sai' ? lista('entra', 'Troco que recebes') : lista('sai', 'Troco que dás')}
      {!todas && <Botao texto="Outras notas e moedas" secundario aoTocar={() => setTodas(true)} />}
      {/* Uma janela destas ficava por cima do ecrã de bloqueio: com a app trancada, fecha-se. */}
      <Modal visible={camara !== null && aberta} animationType="slide" onRequestClose={() => setCamara(null)}>
        {camara && (
          <ContadorCamara
            titulo={camara === direcao ? 'Contar' : 'Conferir o troco'}
            esperado={camara === direcao ? undefined : total(troca[direcao]) - valor}
            acoes={(quantidades, acabar) => (
              <Botao
                texto={`Usar ${formatarEuros(total(quantidades))}`}
                desativado={total(quantidades) === 0}
                aoTocar={() => {
                  acabar();
                  contar(camara, quantidades);
                  setCamara(null);
                }}
              />
            )}
            aoFechar={() => setCamara(null)}
          />
        )}
      </Modal>
    </>
  );
}
