import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { formatarEuros, gravarMovimento, total, type Categoria, type Direcao, type Quantidades } from 'nucleo';
import { useBd, useGravar } from '../bd/contexto';
import { Botao } from '../componentes/Botao';
import { Campo } from '../componentes/Campo';
import { CampoValor, paraEscrever, valorDe } from '../componentes/CampoValor';
import { Ecra } from '../componentes/Ecra';
import { EscolherCategoria } from '../componentes/EscolherCategoria';
import { EscolherConta, useConta } from '../componentes/EscolherConta';
import { Texto } from '../componentes/Texto';
import { ListaTroca, resumoDaTroca, useTroca } from '../componentes/Troca';

/** Gastei e Recebi. `contado` é o que a câmara contou, se se veio de lá. */
export default function Movimento() {
  const router = useRouter();
  const parametros = useLocalSearchParams<{ direcao: Direcao; contado?: string }>();
  const direcao: Direcao = parametros.direcao === 'entra' ? 'entra' : 'sai';
  const [contado] = useState(() => (parametros.contado ? (JSON.parse(parametros.contado) as Quantidades) : undefined));
  const gastei = direcao === 'sai';
  const { bd, avisarGravada } = useBd();
  const { aGravar, gravar } = useGravar();
  const [texto, setTexto] = useState(contado ? paraEscrever(total(contado)) : '');
  const [descricao, setDescricao] = useState('');
  const [categoria, setCategoria] = useState<Categoria | null>(null);
  const valor = valorDe(texto);
  const estado = useTroca(direcao, valor, undefined, contado);
  const { contas, conta, mudar: mudarConta } = useConta();

  const gravarTudo = () =>
    gravar(async () => {
      if (!valor) return;
      const { acaoId } = await gravarMovimento(bd, direcao, { valor, descricao, categoria, conta, troca: estado.troca }, Date.now());
      avisarGravada(`${gastei ? 'Gastaste' : 'Recebeste'} ${formatarEuros(valor)}`, acaoId);
      router.back();
    });

  return (
    <Ecra
      titulo={gastei ? 'Gastei' : 'Recebi'}
      canto={<Botao texto="Cancelar" secundario aoTocar={() => router.back()} estilo={{ minHeight: 48 }} />}
      rodape={
        <>
          <Texto suave style={{ textAlign: 'center' }}>
            {estado.pronta ? resumoDaTroca(estado) : 'Escreve o valor'}
          </Texto>
          <Botao
            texto={valor ? `Gravar ${gastei ? '−' : '+'}${formatarEuros(valor)}` : 'Gravar'}
            desativado={!estado.pronta || estado.problema !== null || aGravar}
            aoTocar={gravarTudo}
          />
        </>
      }
      alto={
        <View style={estilos.alto}>
          <CampoValor texto={texto} aoMudar={setTexto} semFoco={!!contado} />
          <EscolherConta contas={contas} conta={conta} aoMudar={mudarConta} muda={(gastei ? -1 : 1) * (valor ?? 0)} />
          {gastei && <EscolherCategoria categoria={categoria} aoMudar={setCategoria} />}
          <Campo
            nome="Descrição (opcional)"
            value={descricao}
            onChangeText={setDescricao}
            placeholder={gastei ? 'café' : 'mesada'}
          />
        </View>
      }
    >
      <ListaTroca estado={estado} />
    </Ecra>
  );
}

const estilos = StyleSheet.create({ alto: { paddingHorizontal: 20, paddingBottom: 16, gap: 12 } });
