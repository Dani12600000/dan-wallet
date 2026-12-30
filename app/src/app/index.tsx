import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { formatarEuros, lerCarteira, lerTotaisDividas, resumir, type Bd, type Direcao, type Sentido } from 'nucleo';
import { nome } from '../../nome.json';
import { useDados } from '../bd/contexto';
import { Aviso } from '../componentes/Aviso';
import { Botao } from '../componentes/Botao';
import { Ecra } from '../componentes/Ecra';
import { EtiquetaSentido } from '../componentes/Sentido';
import { Texto } from '../componentes/Texto';
import { useCores } from '../tema';

async function lerInicio(bd: Bd) {
  const [carteira, dividas] = await Promise.all([lerCarteira(bd), lerTotaisDividas(bd)]);
  return { ...resumir(carteira), dividas };
}

export default function Inicio() {
  const router = useRouter();
  const { dados, erro, recarregar } = useDados(lerInicio);

  if (erro) return <Aviso titulo="Não consegui ler os dados" texto={erro} acao="Tentar outra vez" aoTocar={recarregar} />;
  if (!dados) return null;

  const { total, notas, moedas, dividas } = dados;
  const verCarteira = () => router.push('/carteira');
  const verMovimento = (direcao: Direcao) => router.push({ pathname: '/movimento', params: { direcao } });
  const verDividas = (sentido: Sentido) => router.push({ pathname: '/dividas', params: { ver: sentido } });
  return (
    <Ecra
      titulo={nome}
      canto={<Botao texto="Definições" secundario aoTocar={() => router.push('/definicoes')} estilo={{ minHeight: 48 }} />}
      rodape={
        <View style={estilos.lado}>
          <Botao texto="Gastei" estilo={estilos.terco} aoTocar={() => verMovimento('sai')} />
          <Botao texto="Recebi" estilo={estilos.terco} aoTocar={() => verMovimento('entra')} />
          <Botao texto="Dívida" estilo={estilos.terco} aoTocar={() => router.push('/nova-divida')} />
        </View>
      }
    >
      <Pressable accessibilityRole="button" onPress={verCarteira} style={estilos.total}>
        <Texto suave>Na carteira ›</Texto>
        <Texto tamanho="enorme" forte adjustsFontSizeToFit numberOfLines={1}>
          {formatarEuros(total)}
        </Texto>
      </Pressable>
      <View style={estilos.lado}>
        <Cartao valor={notas.valor} aoTocar={verCarteira}>
          <Texto suave>
            {notas.quantidade} {notas.quantidade === 1 ? 'nota' : 'notas'}
          </Texto>
        </Cartao>
        <Cartao valor={moedas.valor} aoTocar={verCarteira}>
          <Texto suave>
            {moedas.quantidade} {moedas.quantidade === 1 ? 'moeda' : 'moedas'}
          </Texto>
        </Cartao>
      </View>
      <Texto forte style={{ marginTop: 20 }}>
        Dívidas
      </Texto>
      <View style={estilos.lado}>
        <Cartao valor={dividas.devem_me} aoTocar={() => verDividas('devem_me')}>
          <EtiquetaSentido sentido="devem_me" />
        </Cartao>
        <Cartao valor={dividas.eu_devo} aoTocar={() => verDividas('eu_devo')}>
          <EtiquetaSentido sentido="eu_devo" />
        </Cartao>
      </View>
      <Botao texto="Histórico" secundario estilo={{ marginTop: 20 }} aoTocar={() => router.push('/historico')} />
    </Ecra>
  );
}

function Cartao({ valor, aoTocar, children }: { valor: number; aoTocar: () => void; children: ReactNode }) {
  const cores = useCores();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={aoTocar}
      style={({ pressed }) => [
        estilos.cartao,
        { backgroundColor: cores.cartao, borderColor: cores.contorno, opacity: pressed ? 0.7 : 1 },
      ]}
    >
      {children}
      <Texto tamanho="titulo" forte adjustsFontSizeToFit numberOfLines={1}>
        {formatarEuros(valor)}
      </Texto>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  total: { paddingVertical: 20 },
  lado: { flexDirection: 'row', gap: 12 },
  terco: { flex: 1, paddingHorizontal: 8 },
  cartao: { flex: 1, borderWidth: 1, borderRadius: 16, padding: 16, gap: 4 },
});
