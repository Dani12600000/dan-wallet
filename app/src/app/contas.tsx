import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { formatarEuros, lerContas } from 'nucleo';
import { useDados } from '../bd/contexto';
import { Aviso } from '../componentes/Aviso';
import { Botao } from '../componentes/Botao';
import { Ecra } from '../componentes/Ecra';
import { Texto } from '../componentes/Texto';
import { useCores } from '../tema';

export default function Contas() {
  const router = useRouter();
  const cores = useCores();
  const { dados: contas, erro, recarregar } = useDados(lerContas);

  if (erro) return <Aviso titulo="Não consegui ler as contas" texto={erro} acao="Tentar outra vez" aoTocar={recarregar} />;
  if (!contas) return null;
  return (
    <Ecra
      titulo="Contas"
      rodape={
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Botao texto="Voltar" secundario estilo={{ flex: 1 }} aoTocar={() => router.back()} />
          <Botao texto="Nova conta" estilo={{ flex: 1 }} aoTocar={() => router.push('/nova-conta')} />
        </View>
      }
    >
      <Texto suave>De quem é o dinheiro que está na carteira. Juntas, somam sempre o total.</Texto>
      {contas.map((c) => (
        <Pressable
          key={c.id}
          accessibilityRole="button"
          onPress={() => router.push({ pathname: '/conta/[id]', params: { id: c.id } })}
          style={({ pressed }) => [
            estilos.linha,
            { backgroundColor: cores.cartao, borderColor: cores.contorno, opacity: pressed ? 0.7 : 1 },
          ]}
        >
          <Texto forte style={{ flex: 1 }}>
            {c.nome}
          </Texto>
          <Texto tamanho="titulo" forte style={c.saldo < 0 && { color: cores.erro }}>
            {formatarEuros(c.saldo)}
          </Texto>
        </Pressable>
      ))}
      {contas.length > 1 && <Botao texto="Passar dinheiro entre contas" secundario aoTocar={() => router.push('/passar')} />}
    </Ecra>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 16, padding: 16, minHeight: 64 },
});
