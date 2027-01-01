import { useRouter } from 'expo-router';
import { use, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { formatarEuros, lerCarteira, lerContas, lerTotaisDividas, resumir, type Bd, type Direcao, type Sentido } from 'nucleo';
import { nome } from '../../nome.json';
import { useDados } from '../bd/contexto';
import { useVersaoNova } from '../atualizar';
import { Aviso } from '../componentes/Aviso';
import { Botao } from '../componentes/Botao';
import { BotaoOlho } from '../componentes/BotaoOlho';
import { Ecra } from '../componentes/Ecra';
import { EtiquetaSentido } from '../componentes/Sentido';
import { Texto } from '../componentes/Texto';
import { Escondidos } from '../escondidos';
import { useCores } from '../tema';

async function lerInicio(bd: Bd) {
  const [carteira, contas, dividas] = await Promise.all([lerCarteira(bd), lerContas(bd), lerTotaisDividas(bd)]);
  return { ...resumir(carteira), contas, dividas };
}

export default function Inicio() {
  const router = useRouter();
  const cores = useCores();
  const escondidos = use(Escondidos);
  const { dados, erro, recarregar } = useDados(lerInicio);
  const nova = useVersaoNova();

  if (erro) return <Aviso titulo="Não consegui ler os dados" texto={erro} acao="Tentar outra vez" aoTocar={recarregar} />;
  if (!dados) return null;

  const { total, notas, moedas, contas, dividas } = dados;
  // Quantas são também diz quanto há.
  const quantas = (n: number, uma: string, varias: string) => (escondidos ? `•• ${varias}` : `${n} ${n === 1 ? uma : varias}`);
  const verCarteira = () => router.push('/carteira');
  const verMovimento = (direcao: Direcao) => router.push({ pathname: '/movimento', params: { direcao } });
  const verDividas = (sentido: Sentido) => router.push({ pathname: '/dividas', params: { ver: sentido } });
  return (
    <Ecra
      titulo={nome}
      canto={
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <BotaoOlho />
          <Botao texto="Definições" secundario aoTocar={() => router.push('/definicoes')} estilo={{ minHeight: 48 }} />
        </View>
      }
      rodape={
        <View style={estilos.lado}>
          <Botao texto="Gastei" estilo={estilos.terco} aoTocar={() => verMovimento('sai')} />
          <Botao texto="Recebi" estilo={estilos.terco} aoTocar={() => verMovimento('entra')} />
          <Botao texto="Dívida" estilo={estilos.terco} aoTocar={() => router.push('/nova-divida')} />
        </View>
      }
    >
      {nova && <Botao texto={`Há uma versão nova: ${nova.versao}`} secundario aoTocar={() => router.push('/versao')} />}
      <Pressable accessibilityRole="button" onPress={verCarteira} style={estilos.total}>
        <Texto suave>Na carteira ›</Texto>
        <Texto tamanho="enorme" forte adjustsFontSizeToFit numberOfLines={1}>
          {formatarEuros(total)}
        </Texto>
      </Pressable>
      <View style={estilos.lado}>
        <Cartao valor={notas.valor} aoTocar={verCarteira}>
          <Texto suave>{quantas(notas.quantidade, 'nota', 'notas')}</Texto>
        </Cartao>
        <Cartao valor={moedas.valor} aoTocar={verCarteira}>
          <Texto suave>{quantas(moedas.quantidade, 'moeda', 'moedas')}</Texto>
        </Cartao>
      </View>
      {contas.length > 1 && (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/contas')}
          style={({ pressed }) => [
            estilos.contas,
            { backgroundColor: cores.cartao, borderColor: cores.contorno, opacity: pressed ? 0.7 : 1 },
          ]}
        >
          {contas.map((c) => (
            <View key={c.id} style={estilos.conta}>
              <Texto style={{ flex: 1 }}>{c.nome}</Texto>
              <Texto forte style={c.saldo < 0 && { color: cores.erro }}>
                {formatarEuros(c.saldo)}
              </Texto>
            </View>
          ))}
        </Pressable>
      )}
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
      <View style={[estilos.lado, { marginTop: 20 }]}>
        <Botao texto="Histórico" secundario estilo={estilos.terco} aoTocar={() => router.push('/historico')} />
        <Botao texto="Contas" secundario estilo={estilos.terco} aoTocar={() => router.push('/contas')} />
        <Botao texto="Câmara" secundario estilo={estilos.terco} aoTocar={() => router.push('/camara')} />
      </View>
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
  contas: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 12, gap: 8 },
  conta: { flexDirection: 'row', gap: 12 },
  cartao: { flex: 1, borderWidth: 1, borderRadius: 16, padding: 16, gap: 4 },
});
