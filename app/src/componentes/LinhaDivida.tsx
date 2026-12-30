import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { diaDe, formatarData, formatarDia, formatarEuros, type Divida } from 'nucleo';
import { useCores } from '../tema';
import { EtiquetaSentido } from './Sentido';
import { Texto } from './Texto';

/** `titulo`: o nome da pessoa ou, no ecrã dela, a descrição da dívida. */
export function LinhaDivida({ divida, titulo }: { divida: Divida; titulo: 'pessoa' | 'descricao' }) {
  const cores = useCores();
  const router = useRouter();
  const paga = divida.falta === 0;
  const comNome = titulo === 'pessoa';
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/divida/[id]', params: { id: divida.id } })}
      style={({ pressed }) => [
        estilos.linha,
        { backgroundColor: cores.cartao, borderColor: cores.contorno, opacity: pressed ? 0.7 : 1 },
      ]}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Texto forte numberOfLines={1}>
          {comNome ? divida.pessoa : (divida.descricao ?? `Dívida de ${formatarData(divida.criadaEm)}`)}
        </Texto>
        <Texto tamanho="pequeno" suave numberOfLines={2}>
          {[comNome && divida.descricao, formatarData(divida.criadaEm)].filter(Boolean).join(' · ')}
        </Texto>
        {!paga && <Prazo dataLimite={divida.dataLimite} />}
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Texto tamanho="titulo" forte>
          {paga ? 'Paga' : formatarEuros(divida.falta)}
        </Texto>
        <EtiquetaSentido sentido={divida.sentido} pessoa paga={paga} />
      </View>
    </Pressable>
  );
}

export function Prazo({ dataLimite }: { dataLimite: string | null }) {
  const cores = useCores();
  if (!dataLimite) return null;
  const passou = dataLimite < diaDe(Date.now());
  return (
    <Texto tamanho="pequeno" forte={passou} suave={!passou} style={passou && { color: cores.erro }}>
      {passou ? 'O prazo passou: ' : 'Até '}
      {formatarDia(dataLimite)}
    </Texto>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 16, padding: 16 },
});
