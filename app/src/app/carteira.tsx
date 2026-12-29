import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, BackHandler, StyleSheet, View } from 'react-native';
import {
  DENOMINACOES,
  NOTA_500,
  diferenca,
  formatarDiferenca,
  formatarEuros,
  gravarRecontagem,
  lerCarteira,
  lerMostrar500,
  nomeDenominacao,
  total,
  type Bd,
  type Quantidades,
} from 'nucleo';
import { useBd, useDados } from '../bd/contexto';
import { Aviso } from '../componentes/Aviso';
import { Botao } from '../componentes/Botao';
import { Ecra } from '../componentes/Ecra';
import { FormaDinheiro } from '../componentes/FormaDinheiro';
import { LinhaContagem } from '../componentes/LinhaContagem';
import { Texto } from '../componentes/Texto';
import { mensagemDeErro } from '../erros';

async function lerEcra(bd: Bd) {
  const [carteira, mostrar500] = await Promise.all([lerCarteira(bd), lerMostrar500(bd)]);
  return { carteira, mostrar500 };
}

export default function Carteira() {
  const { recontar } = useLocalSearchParams<{ recontar?: string }>();
  const [aRecontar, setARecontar] = useState(recontar === '1');
  const { dados, erro, recarregar } = useDados(lerEcra);

  if (erro) return <Aviso titulo="Não consegui ler a carteira" texto={erro} acao="Tentar outra vez" aoTocar={recarregar} />;
  if (!dados) return null;

  const visiveis = DENOMINACOES.filter((d) => d !== NOTA_500 || dados.mostrar500 || dados.carteira[d]);
  if (aRecontar) {
    return (
      <Recontar
        registada={dados.carteira}
        visiveis={visiveis}
        aoSair={() => setARecontar(false)}
        aoGravar={async () => {
          await recarregar();
          setARecontar(false);
        }}
      />
    );
  }
  return <Ver carteira={dados.carteira} visiveis={visiveis} aoRecontar={() => setARecontar(true)} />;
}

type Denominacoes = readonly (typeof DENOMINACOES)[number][];

function Ver({ carteira, visiveis, aoRecontar }: { carteira: Quantidades; visiveis: Denominacoes; aoRecontar: () => void }) {
  const router = useRouter();
  return (
    <Ecra
      titulo={formatarEuros(total(carteira))}
      rodape={
        <View style={estilos.lado}>
          <Botao texto="Voltar" secundario estilo={estilos.metade} aoTocar={() => router.back()} />
          <Botao texto="Recontar" estilo={estilos.metade} aoTocar={aoRecontar} />
        </View>
      }
    >
      {visiveis.map((d) => {
        const quantidade = carteira[d] ?? 0;
        return (
          <View
            key={d}
            accessible
            accessibilityLabel={`${quantidade} de ${nomeDenominacao(d)}, ${formatarEuros(quantidade * d)}`}
            style={[estilos.linha, { opacity: quantidade ? 1 : 0.45 }]}
          >
            <FormaDinheiro denominacao={d} />
            <Texto style={{ flex: 1 }}>{nomeDenominacao(d)}</Texto>
            <Texto tamanho="titulo" forte>
              {quantidade}×
            </Texto>
            <Texto suave style={estilos.valor}>
              {formatarEuros(quantidade * d)}
            </Texto>
          </View>
        );
      })}
    </Ecra>
  );
}

interface PropsRecontar {
  registada: Quantidades;
  visiveis: Denominacoes;
  aoSair: () => void;
  aoGravar: () => Promise<void>;
}

function Recontar({ registada, visiveis, aoSair, aoGravar }: PropsRecontar) {
  const bd = useBd();
  const [contadas, setContadas] = useState<Quantidades>(registada);
  const [aConfirmar, setAConfirmar] = useState(false);
  const [aGravarAgora, setAGravarAgora] = useState(false);

  const acerto = diferenca(registada, contadas);
  const mudou = Object.keys(acerto).length > 0;
  const acertoTotal = total(contadas) - total(registada);

  const recuar = useCallback(() => {
    if (aConfirmar) {
      setAConfirmar(false);
    } else if (!mudou) {
      aoSair();
    } else {
      Alert.alert('Sair sem gravar?', 'Perdes o que contaste agora.', [
        { text: 'Continuar a contar', style: 'cancel' },
        { text: 'Sair', style: 'destructive', onPress: aoSair },
      ]);
    }
  }, [aConfirmar, mudou, aoSair]);

  useEffect(() => {
    const subscricao = BackHandler.addEventListener('hardwareBackPress', () => {
      recuar();
      return true;
    });
    return () => subscricao.remove();
  }, [recuar]);

  const gravar = async () => {
    setAGravarAgora(true);
    try {
      await gravarRecontagem(bd, contadas, Date.now());
      await aoGravar();
    } catch (e) {
      Alert.alert('Não gravei', mensagemDeErro(e));
      setAGravarAgora(false);
    }
  };

  if (aConfirmar) {
    return (
      <Ecra
        titulo={mudou ? 'Diferença encontrada' : 'Está tudo certo'}
        rodape={
          <View style={estilos.lado}>
            <Botao texto="Corrigir" secundario estilo={estilos.metade} desativado={aGravarAgora} aoTocar={recuar} />
            <Botao texto={mudou ? 'Gravar acerto' : 'Gravar'} estilo={estilos.metade} desativado={aGravarAgora} aoTocar={gravar} />
          </View>
        }
      >
        <Conta nome="Estava registado" valor={formatarEuros(total(registada))} />
        <Conta nome="Contaste" valor={formatarEuros(total(contadas))} />
        <Conta nome="Diferença" valor={formatarDiferenca(acertoTotal)} forte />
        {!mudou && <Texto suave>O que contaste é igual ao que estava registado.</Texto>}
        {DENOMINACOES.filter((d) => acerto[d]).map((d) => {
          const quantas = acerto[d]!;
          return (
            <View key={d} style={estilos.linha}>
              <FormaDinheiro denominacao={d} />
              <Texto style={{ flex: 1 }}>
                {quantas > 0 ? `mais ${quantas}` : `menos ${-quantas}`} de {nomeDenominacao(d)}
              </Texto>
              <Texto forte>{formatarDiferenca(quantas * d)}</Texto>
            </View>
          );
        })}
      </Ecra>
    );
  }

  return (
    <Ecra
      titulo="Recontar"
      rodape={
        <>
          <View style={estilos.entre}>
            <Texto tamanho="titulo" forte>
              {formatarEuros(total(contadas))}
            </Texto>
            <Texto suave>{mudou ? formatarDiferenca(acertoTotal) : 'igual ao registado'}</Texto>
          </View>
          <View style={estilos.lado}>
            <Botao texto="Cancelar" secundario estilo={estilos.metade} aoTocar={recuar} />
            <Botao texto="Continuar" estilo={estilos.metade} aoTocar={() => setAConfirmar(true)} />
          </View>
        </>
      }
    >
      {visiveis.map((d) => (
        <LinhaContagem
          key={d}
          denominacao={d}
          quantidade={contadas[d] ?? 0}
          aoMudar={(quantidade) => setContadas((atuais) => ({ ...atuais, [d]: quantidade }))}
        />
      ))}
    </Ecra>
  );
}

function Conta({ nome, valor, forte }: { nome: string; valor: string; forte?: boolean }) {
  return (
    <View style={estilos.entre}>
      <Texto suave={!forte} forte={forte}>
        {nome}
      </Texto>
      <Texto tamanho={forte ? 'titulo' : 'normal'} forte={forte}>
        {valor}
      </Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  lado: { flexDirection: 'row', gap: 12 },
  metade: { flex: 1 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  valor: { minWidth: 88, textAlign: 'right' },
  entre: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
