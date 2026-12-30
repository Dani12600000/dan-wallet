import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { CONTA_INICIAL, apagarConta, formatarEuros, lerContas, limparNome, mudarNomeDaConta, type Conta } from 'nucleo';
import { useBd, useDados, useGravar } from '../../bd/contexto';
import { Aviso } from '../../componentes/Aviso';
import { Botao } from '../../componentes/Botao';
import { Campo } from '../../componentes/Campo';
import { Ecra } from '../../componentes/Ecra';
import { Texto } from '../../componentes/Texto';
import { useCores } from '../../tema';

export default function EcraConta() {
  const router = useRouter();
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const { dados: contas, erro, recarregar } = useDados(lerContas);

  if (erro) return <Aviso titulo="Não consegui ler a conta" texto={erro} acao="Tentar outra vez" aoTocar={recarregar} />;
  if (!contas) return null;
  const conta = contas.find((c) => c.id === id);
  if (!conta) return <Aviso titulo="Esta conta já não existe" texto="Foi apagada." acao="Voltar" aoTocar={() => router.back()} />;
  return <Formulario key={conta.nome} conta={conta} haOutras={contas.length > 1} />;
}

function Formulario({ conta, haOutras }: { conta: Conta; haOutras: boolean }) {
  const router = useRouter();
  const cores = useCores();
  const { bd, dadosMudaram } = useBd();
  const { aGravar, gravar } = useGravar();
  const { gravar: apagar } = useGravar('Não apaguei');
  const [nome, setNome] = useState(conta.nome);
  const passar = () => router.push({ pathname: '/passar', params: { de: conta.id } });

  const confirmarApagar = () => {
    if (conta.saldo !== 0) {
      Alert.alert('Ainda não está a zero', 'Passa primeiro o dinheiro desta conta para outra.', [
        { text: 'Agora não', style: 'cancel' },
        { text: 'Passar dinheiro', onPress: passar },
      ]);
      return;
    }
    Alert.alert(`Apagar a conta ${conta.nome}?`, 'Os registos dela continuam no histórico.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Apagar',
        style: 'destructive',
        onPress: () =>
          apagar(async () => {
            await apagarConta(bd, conta.id);
            router.back();
          }),
      },
    ]);
  };

  return (
    <Ecra titulo={conta.nome} rodape={<Botao texto="Voltar" secundario aoTocar={() => router.back()} />}>
      <Texto tamanho="enorme" forte adjustsFontSizeToFit numberOfLines={1} style={conta.saldo < 0 && { color: cores.erro }}>
        {formatarEuros(conta.saldo)}
      </Texto>
      {conta.saldo < 0 && <Texto suave>Gastaste dinheiro de outra conta. Para acertar, passa-o para esta.</Texto>}
      <Botao texto="Ver no histórico" secundario aoTocar={() => router.push({ pathname: '/historico', params: { conta: conta.id } })} />
      {haOutras && <Botao texto="Passar dinheiro" secundario aoTocar={passar} />}
      <View style={{ gap: 12, marginTop: 20 }}>
        <Campo nome="Nome" value={nome} onChangeText={setNome} />
        <Botao
          texto="Mudar nome"
          secundario
          desativado={!limparNome(nome) || limparNome(nome) === conta.nome || aGravar}
          aoTocar={() =>
            gravar(async () => {
              await mudarNomeDaConta(bd, conta.id, nome);
              dadosMudaram();
            })
          }
        />
        {conta.id !== CONTA_INICIAL && <Botao texto="Apagar conta" perigo aoTocar={confirmarApagar} />}
      </View>
    </Ecra>
  );
}
