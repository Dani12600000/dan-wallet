import { useRouter } from 'expo-router';
import { Alert, StyleSheet, Switch, View } from 'react-native';
import { gravarMostrar500, lerMostrar500 } from 'nucleo';
import { useBd, useDados } from '../bd/contexto';
import { Aviso } from '../componentes/Aviso';
import { Botao } from '../componentes/Botao';
import { Ecra } from '../componentes/Ecra';
import { Texto } from '../componentes/Texto';
import { mensagemDeErro } from '../erros';
import { useCores } from '../tema';

export default function Definicoes() {
  const router = useRouter();
  const { bd } = useBd();
  const cores = useCores();
  const { dados: mostrar500, erro, recarregar } = useDados(lerMostrar500);

  if (erro) return <Aviso titulo="Não consegui ler as definições" texto={erro} acao="Tentar outra vez" aoTocar={recarregar} />;
  if (mostrar500 === undefined) return null;

  const mudar = async (mostrar: boolean) => {
    try {
      await gravarMostrar500(bd, mostrar);
    } catch (e) {
      Alert.alert('Não mudei', mensagemDeErro(e));
    }
    await recarregar();
  };

  return (
    <Ecra titulo="Definições" rodape={<Botao texto="Voltar" secundario aoTocar={() => router.back()} />}>
      <View style={estilos.linha}>
        <View style={{ flex: 1 }}>
          <Texto forte>Nota de 500 €</Texto>
          <Texto tamanho="pequeno" suave>
            Aparece na lista de notas e moedas
          </Texto>
        </View>
        <Switch
          accessibilityLabel="Mostrar a nota de 500 euros"
          value={mostrar500}
          onValueChange={mudar}
          trackColor={{ true: cores.principal, false: cores.contorno }}
          thumbColor={cores.cartao}
        />
      </View>
      <Botao texto="Cópias de segurança" secundario aoTocar={() => router.push('/copias')} />
    </Ecra>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 64 },
});
