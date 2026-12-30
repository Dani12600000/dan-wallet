import { useRouter } from 'expo-router';
import { use, useCallback, useEffect, useState } from 'react';
import { Alert, BackHandler, StyleSheet, View } from 'react-native';
import {
  CONTA_INICIAL,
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
import { useBd, useDados, useGravar } from '../bd/contexto';
import { Aviso } from '../componentes/Aviso';
import { Botao } from '../componentes/Botao';
import { Ecra } from '../componentes/Ecra';
import { EscolherConta, useConta } from '../componentes/EscolherConta';
import { FormaDinheiro } from '../componentes/FormaDinheiro';
import { LinhaContagem } from '../componentes/LinhaContagem';
import { Texto } from '../componentes/Texto';
import { Escondidos } from '../escondidos';

async function lerEcra(bd: Bd) {
  const [carteira, mostrar500] = await Promise.all([lerCarteira(bd), lerMostrar500(bd)]);
  return { carteira, mostrar500 };
}

export default function Carteira() {
  const [aRecontar, setARecontar] = useState(false);
  const { alternarValores } = useBd();
  const escondidos = use(Escondidos);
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
  // Contar mostra o que está registado.
  const recontar = async () => {
    if (!escondidos || (await alternarValores())) setARecontar(true);
  };
  return <Ver carteira={dados.carteira} visiveis={visiveis} aoRecontar={recontar} />;
}

type Denominacoes = readonly (typeof DENOMINACOES)[number][];

function Ver({ carteira, visiveis, aoRecontar }: { carteira: Quantidades; visiveis: Denominacoes; aoRecontar: () => void }) {
  const router = useRouter();
  const escondidos = use(Escondidos);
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
        const descricao = `${quantidade} de ${nomeDenominacao(d)}, ${formatarEuros(quantidade * d)}`;
        return (
          <View
            key={d}
            accessible
            accessibilityLabel={escondidos ? nomeDenominacao(d) : descricao}
            style={[estilos.linha, { opacity: quantidade || escondidos ? 1 : 0.45 }]}
          >
            <FormaDinheiro denominacao={d} />
            <Texto style={{ flex: 1 }}>{nomeDenominacao(d)}</Texto>
            <Texto tamanho="titulo" forte>
              {escondidos ? '•' : quantidade}×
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
  const { bd, avisarGravada } = useBd();
  const { aGravar, gravar } = useGravar();
  const [contadas, setContadas] = useState<Quantidades>(registada);
  const [aConfirmar, setAConfirmar] = useState(false);
  const { contas, conta, mudar: mudarConta } = useConta({ id: CONTA_INICIAL, nome: '' });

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

  const gravarContagem = () =>
    gravar(async () => {
      const { acaoId } = await gravarRecontagem(bd, contadas, Date.now(), conta);
      avisarGravada('Recontagem gravada', acaoId);
      await aoGravar();
    });

  if (aConfirmar) {
    return (
      <Ecra
        titulo={mudou ? 'Diferença encontrada' : 'Está tudo certo'}
        rodape={
          <View style={estilos.lado}>
            <Botao texto="Corrigir" secundario estilo={estilos.metade} desativado={aGravar} aoTocar={recuar} />
            <Botao texto={mudou ? 'Gravar acerto' : 'Gravar'} estilo={estilos.metade} desativado={aGravar} aoTocar={gravarContagem} />
          </View>
        }
      >
        <Conta nome="Estava registado" valor={formatarEuros(total(registada))} />
        <Conta nome="Contaste" valor={formatarEuros(total(contadas))} />
        <Conta nome="Diferença" valor={formatarDiferenca(acertoTotal)} forte />
        {acertoTotal !== 0 && (
          <EscolherConta nome="De que conta é a diferença?" contas={contas} conta={conta} aoMudar={mudarConta} muda={acertoTotal} />
        )}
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
