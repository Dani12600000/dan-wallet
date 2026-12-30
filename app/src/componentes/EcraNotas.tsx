import { useEffect } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';
import { formatarEuros, type Direcao, type Troca } from 'nucleo';
import { Botao } from './Botao';
import { Ecra } from './Ecra';
import { EscolherConta, useConta } from './EscolherConta';
import { Texto } from './Texto';
import { ListaTroca, resumoDaTroca, useTroca } from './Troca';

interface Props {
  direcao: Direcao;
  valor: number;
  /** De que se trata, por exemplo "Pai · dívida nova". */
  nota: string;
  aGravar: boolean;
  aoGravar: (troca: Troca, conta: number) => void;
  aoRecuar: () => void;
}

/** As notas e moedas de uma dívida que mexeu na carteira. Ocupa o lugar do ecrã que o mostra. */
export function EcraNotas({ direcao, valor, nota, aGravar, aoGravar, aoRecuar }: Props) {
  const estado = useTroca(direcao, valor);
  const { contas, conta, mudar: mudarConta } = useConta();

  useEffect(() => {
    const subscricao = BackHandler.addEventListener('hardwareBackPress', () => {
      aoRecuar();
      return true;
    });
    return () => subscricao.remove();
  }, [aoRecuar]);

  return (
    <Ecra
      titulo={`${direcao === 'sai' ? 'Entregas' : 'Recebes'} ${formatarEuros(valor)}`}
      rodape={
        <>
          <Texto suave style={{ textAlign: 'center' }}>
            {resumoDaTroca(estado)}
          </Texto>
          <View style={estilos.lado}>
            <Botao texto="Voltar" secundario estilo={{ flex: 1 }} desativado={aGravar} aoTocar={aoRecuar} />
            <Botao
              texto="Gravar"
              estilo={{ flex: 1 }}
              desativado={!estado.pronta || estado.problema !== null || aGravar}
              aoTocar={() => aoGravar(estado.troca, conta)}
            />
          </View>
        </>
      }
    >
      <Texto suave>{nota}</Texto>
      <EscolherConta contas={contas} conta={conta} aoMudar={mudarConta} muda={direcao === 'sai' ? -valor : valor} />
      <ListaTroca estado={estado} />
    </Ecra>
  );
}

const estilos = StyleSheet.create({ lado: { flexDirection: 'row', gap: 12 } });
