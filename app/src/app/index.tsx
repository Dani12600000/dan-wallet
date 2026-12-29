import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { formatarEuros, lerCarteira, resumir } from 'nucleo';
import { nome } from '../../nome.json';
import { useDados } from '../bd/contexto';
import { Aviso } from '../componentes/Aviso';
import { Botao } from '../componentes/Botao';
import { Ecra } from '../componentes/Ecra';
import { Texto } from '../componentes/Texto';
import { useCores } from '../tema';

export default function Inicio() {
  const router = useRouter();
  const { dados: carteira, erro, recarregar } = useDados(lerCarteira);

  if (erro) return <Aviso titulo="Não consegui ler a carteira" texto={erro} acao="Tentar outra vez" aoTocar={recarregar} />;
  if (!carteira) return null;

  const { total, notas, moedas } = resumir(carteira);
  return (
    <Ecra
      titulo={nome}
      canto={<Botao texto="Definições" secundario aoTocar={() => router.push('/definicoes')} estilo={{ minHeight: 48 }} />}
      rodape={
        <View style={estilos.lado}>
          <Botao texto="Ver carteira" secundario estilo={estilos.metade} aoTocar={() => router.push('/carteira')} />
          <Botao
            texto="Recontar"
            estilo={estilos.metade}
            aoTocar={() => router.push({ pathname: '/carteira', params: { recontar: '1' } })}
          />
        </View>
      }
    >
      <View style={estilos.total}>
        <Texto suave>Na carteira</Texto>
        <Texto tamanho="enorme" forte adjustsFontSizeToFit numberOfLines={1}>
          {formatarEuros(total)}
        </Texto>
      </View>
      <View style={estilos.lado}>
        <Grupo nome={notas.quantidade === 1 ? 'nota' : 'notas'} {...notas} />
        <Grupo nome={moedas.quantidade === 1 ? 'moeda' : 'moedas'} {...moedas} />
      </View>
    </Ecra>
  );
}

function Grupo({ nome, quantidade, valor }: { nome: string; quantidade: number; valor: number }) {
  const cores = useCores();
  return (
    <View style={[estilos.grupo, { backgroundColor: cores.cartao, borderColor: cores.contorno }]}>
      <Texto suave>
        {quantidade} {nome}
      </Texto>
      <Texto tamanho="titulo" forte adjustsFontSizeToFit numberOfLines={1}>
        {formatarEuros(valor)}
      </Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  total: { paddingVertical: 28 },
  lado: { flexDirection: 'row', gap: 12 },
  metade: { flex: 1 },
  grupo: { flex: 1, borderWidth: 1, borderRadius: 16, padding: 16, gap: 4 },
});
