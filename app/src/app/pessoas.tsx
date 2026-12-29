import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { formatarEuros, lerPessoas } from 'nucleo';
import { useDados } from '../bd/contexto';
import { Aviso } from '../componentes/Aviso';
import { Botao } from '../componentes/Botao';
import { Ecra } from '../componentes/Ecra';
import { EtiquetaSentido } from '../componentes/Sentido';
import { Texto } from '../componentes/Texto';
import { useCores } from '../tema';

export default function Pessoas() {
  const router = useRouter();
  const cores = useCores();
  const { dados, erro, recarregar } = useDados(lerPessoas);

  if (erro) return <Aviso titulo="Não consegui ler as pessoas" texto={erro} acao="Tentar outra vez" aoTocar={recarregar} />;
  if (!dados) return null;
  return (
    <Ecra titulo="Pessoas" rodape={<Botao texto="Voltar" secundario aoTocar={() => router.back()} />}>
      {dados.length === 0 && <Texto suave>As pessoas aparecem aqui quando registares dívidas.</Texto>}
      {dados.map((p) => (
        <Pressable
          key={p.id}
          accessibilityRole="button"
          onPress={() => router.push({ pathname: '/pessoa/[id]', params: { id: p.id } })}
          style={({ pressed }) => [
            estilos.linha,
            { backgroundColor: cores.cartao, borderColor: cores.contorno, opacity: pressed ? 0.7 : 1 },
          ]}
        >
          <Texto forte style={{ flex: 1 }}>
            {p.nome}
          </Texto>
          <View style={{ alignItems: 'flex-end' }}>
            <Texto tamanho="titulo" forte>
              {formatarEuros(Math.abs(p.saldo))}
            </Texto>
            {p.saldo === 0 ? <Texto suave>Contas certas</Texto> : <EtiquetaSentido sentido={p.saldo > 0 ? 'devem_me' : 'eu_devo'} pessoa />}
          </View>
        </Pressable>
      ))}
    </Ecra>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 16, padding: 16 },
});
