import { useRouter } from 'expo-router';
import { use, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  DENOMINACOES,
  eNota,
  formatarEuros,
  lerCarteira,
  lerContas,
  lerTotaisDividas,
  resumir,
  type Bd,
  type Direcao,
  type Sentido,
} from 'nucleo';
import { nome } from '../../nome.json';
import { useDados } from '../bd/contexto';
import { useVersaoNova } from '../atualizar';
import { Aviso } from '../componentes/Aviso';
import { Botao } from '../componentes/Botao';
import { BotaoIcone } from '../componentes/BotaoIcone';
import { BotaoOlho } from '../componentes/BotaoOlho';
import { CarteiraFechada } from '../componentes/CarteiraFechada';
import { Ecra } from '../componentes/Ecra';
import { Icone, type NomeIcone } from '../componentes/Icone';
import { MoedasJuntas } from '../componentes/MoedasJuntas';
import { NotasNoBolso } from '../componentes/NotasNoBolso';
import { Ranhuras } from '../componentes/Ranhuras';
import { EtiquetaSentido } from '../componentes/Sentido';
import { Texto } from '../componentes/Texto';
import { Escondidos } from '../escondidos';
import { useCores } from '../tema';

async function lerInicio(bd: Bd) {
  const [carteira, contas, dividas] = await Promise.all([lerCarteira(bd), lerContas(bd), lerTotaisDividas(bd)]);
  return { ...resumir(carteira), carteira, contas, dividas };
}

export default function Inicio() {
  const router = useRouter();
  const escondidos = use(Escondidos);
  const { dados, erro, recarregar } = useDados(lerInicio);
  const nova = useVersaoNova();

  if (erro) return <Aviso titulo="Não consegui ler os dados" texto={erro} acao="Tentar outra vez" aoTocar={recarregar} />;
  if (!dados) return null;

  const { total, moedas, carteira, contas, dividas } = dados;
  const verCarteira = () => router.push('/carteira');
  const verMovimento = (direcao: Direcao) => router.push({ pathname: '/movimento', params: { direcao } });
  const verDividas = (sentido: Sentido) => router.push({ pathname: '/dividas', params: { ver: sentido } });
  return (
    <Ecra
      titulo={nome}
      canto={
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <BotaoOlho />
          <BotaoIcone icone="definicoes" nome="Definições" aoTocar={() => router.push('/definicoes')} />
        </View>
      }
      alto={
        <>
          {nova && (
            <View style={estilos.nova}>
              <Botao texto={`Há uma versão nova: ${nova.versao}`} secundario aoTocar={() => router.push('/versao')} />
            </View>
          )}
          {!escondidos && <NotasNoBolso notas={DENOMINACOES.filter((d) => eNota(d) && carteira[d])} quantidades={carteira} aoTocar={verCarteira} />}
        </>
      }
      recorte={!escondidos}
      rodape={
        <>
          <View style={estilos.atalhos}>
            <Atalho icone="historico" texto="Histórico" aoTocar={() => router.push('/historico')} />
            <Atalho icone="graficos" texto="Gráficos" aoTocar={() => router.push('/graficos')} />
            <Atalho icone="contas" texto="Contas" aoTocar={() => router.push('/contas')} />
            <Atalho icone="camara" texto="Câmara" aoTocar={() => router.push('/camara')} />
          </View>
          <View style={estilos.lado}>
            <Botao texto="Gastei" estilo={estilos.terco} aoTocar={() => verMovimento('sai')} />
            <Botao texto="Recebi" estilo={estilos.terco} aoTocar={() => verMovimento('entra')} />
            <Botao texto="Dívida" estilo={estilos.terco} aoTocar={() => router.push('/nova-divida')} />
          </View>
        </>
      }
    >
      {escondidos && <CarteiraFechada />}
      <Pressable accessibilityRole="button" onPress={verCarteira} style={estilos.total}>
        <Texto suave>Na carteira</Texto>
        <Texto tamanho="enorme" forte adjustsFontSizeToFit numberOfLines={1} style={estilos.valor}>
          {formatarEuros(total)}
        </Texto>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={verCarteira} style={estilos.moedas}>
        <MoedasJuntas />
        <Texto style={{ flex: 1 }}>
          {/* Quantas são também diz quanto há. */}
          {escondidos ? 'Moedas' : `${moedas.quantidade} ${moedas.quantidade === 1 ? 'moeda' : 'moedas'}`}
        </Texto>
        <Texto forte style={{ fontSize: 19 }}>
          {formatarEuros(moedas.valor)}
        </Texto>
      </Pressable>
      {contas.length > 1 && <Ranhuras contas={contas} aoTocar={() => router.push('/contas')} />}
      <View style={estilos.lado}>
        <Cartao valor={dividas.devem_me} aoTocar={() => verDividas('devem_me')}>
          <EtiquetaSentido sentido="devem_me" />
        </Cartao>
        <Cartao valor={dividas.eu_devo} aoTocar={() => verDividas('eu_devo')}>
          <EtiquetaSentido sentido="eu_devo" />
        </Cartao>
      </View>
    </Ecra>
  );
}

function Atalho({ icone, texto, aoTocar }: { icone: NomeIcone; texto: string; aoTocar: () => void }) {
  const cores = useCores();
  return (
    <Pressable accessibilityRole="button" onPress={aoTocar} style={({ pressed }) => [estilos.atalho, { opacity: pressed ? 0.6 : 1 }]}>
      <Icone nome={icone} cor={cores.texto} tamanho={23} />
      <Texto tamanho="pequeno" numberOfLines={1} maxFontSizeMultiplier={1.25} style={{ fontWeight: '600' }}>
        {texto}
      </Texto>
    </Pressable>
  );
}

function Cartao({ valor, aoTocar, children }: { valor: number; aoTocar: () => void; children: ReactNode }) {
  const cores = useCores();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={aoTocar}
      style={({ pressed }) => [estilos.cartao, { backgroundColor: cores.cartao, opacity: pressed ? 0.7 : 1 }]}
    >
      {children}
      <Texto tamanho="titulo" forte adjustsFontSizeToFit numberOfLines={1}>
        {formatarEuros(valor)}
      </Texto>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  nova: { paddingHorizontal: 20, paddingBottom: 14 },
  total: { paddingTop: 10 },
  valor: { letterSpacing: -0.6 },
  moedas: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  lado: { flexDirection: 'row', gap: 10 },
  terco: { flex: 1, paddingHorizontal: 8 },
  atalhos: { flexDirection: 'row', marginVertical: -4, marginHorizontal: -8 },
  atalho: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: 50 },
  cartao: { flex: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11, gap: 2 },
});
