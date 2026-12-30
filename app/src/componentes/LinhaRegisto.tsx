import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { formatarDataHora, formatarEuros, type RegistoDivida } from 'nucleo';
import { Texto } from './Texto';

const NOMES: Record<RegistoDivida['tipo'], string> = { inicial: 'Valor inicial', extra: 'Valor extra', pagamento: 'Pagamento' };

export function nomeDoRegisto(registo: RegistoDivida): string {
  return registo.juros ? 'Juros' : NOMES[registo.tipo];
}

/** Um toque abre o registo, para o alterar ou apagar. */
export function LinhaRegisto({ registo, nota }: { registo: RegistoDivida; nota?: string }) {
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/registo/[id]', params: { id: registo.acaoId } })}
      style={({ pressed }) => [estilos.linha, { opacity: pressed ? 0.6 : 1 }]}
    >
      <View style={{ flex: 1 }}>
        <Texto>{[nomeDoRegisto(registo), nota].filter(Boolean).join(' · ')}</Texto>
        {registo.motivo && !registo.juros && <Texto suave>{registo.motivo}</Texto>}
        <Texto tamanho="pequeno" suave>
          {formatarDataHora(registo.data)}
        </Texto>
      </View>
      <Texto forte>
        {registo.tipo === 'pagamento' ? '−' : '+'}
        {formatarEuros(registo.valor)}
      </Texto>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52 },
});
