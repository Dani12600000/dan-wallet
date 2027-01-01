import { useRouter } from 'expo-router';
import { use, useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { PERIODOS, formatarEuros, lerGraficos, type Bd, type Periodo } from 'nucleo';
import { useDados } from '../bd/contexto';
import { Aviso } from '../componentes/Aviso';
import { Botao } from '../componentes/Botao';
import { BotaoOlho } from '../componentes/BotaoOlho';
import { CarteiraFechada } from '../componentes/CarteiraFechada';
import { Ecra } from '../componentes/Ecra';
import { CartaoGrafico, DinheiroNaCarteira, EntrouESaiu, ParaOndeFoi, QuemTeDeve } from '../componentes/Graficos';
import { Icone, type NomeIcone } from '../componentes/Icone';
import { Texto } from '../componentes/Texto';
import { Escondidos } from '../escondidos';
import { useCores } from '../tema';

/** Para onde foi o dinheiro, o que entrou e saiu, e quem deve. */
export default function Graficos() {
  const router = useRouter();
  const escondidos = use(Escondidos);
  const [periodo, setPeriodo] = useState<Periodo>({ tipo: 'mes', recuo: 0 });
  const { dados, erro, recarregar } = useDados(useCallback((bd: Bd) => lerGraficos(bd, periodo, Date.now()), [periodo]));

  const voltar = <Botao texto="Voltar" secundario aoTocar={() => router.back()} />;
  if (erro) return <Aviso titulo="Não consegui fazer os gráficos" texto={erro} acao="Tentar outra vez" aoTocar={recarregar} />;
  if (!dados) return null;
  // A forma dos gráficos também diz quanto há: escondidos, não se desenham.
  if (escondidos) {
    return (
      <Ecra titulo="Gráficos" canto={<BotaoOlho />} alto={<View />} rodape={voltar}>
        <CarteiraFechada texto="Gráficos tapados" />
        <Texto suave style={{ textAlign: 'center', paddingVertical: 20 }}>
          Mostra os valores para veres os gráficos.
        </Texto>
      </Ecra>
    );
  }

  const { devemMe } = dados;
  const andar = (quanto: number) => setPeriodo((p) => ({ ...p, recuo: p.recuo + quanto }));
  const haFluxo = dados.fluxo.some((m) => m.entrou || m.saiu);
  const haSaldo = dados.saldo.pontos.some((p) => p.valor);
  return (
    <Ecra
      titulo="Gráficos"
      canto={<BotaoOlho />}
      rodape={voltar}
      alto={
        <View style={estilos.alto}>
          <Periodos atual={periodo.tipo} aoMudar={(tipo) => setPeriodo({ tipo, recuo: 0 })} />
          <View style={estilos.titulo}>
            <Texto style={{ flex: 1, fontWeight: '600' }}>{dados.titulo}</Texto>
            <Seta icone="antes" nome="Período anterior" ha={dados.haAntes} aoTocar={() => andar(1)} />
            <Seta icone="depois" nome="Período seguinte" ha={dados.haDepois} aoTocar={() => andar(-1)} />
          </View>
          <Texto tamanho="enorme" forte adjustsFontSizeToFit numberOfLines={1} style={{ letterSpacing: -0.6 }}>
            {formatarEuros(dados.gastos)}
          </Texto>
          {dados.comparacao && <Texto suave>{dados.comparacao}</Texto>}
        </View>
      }
    >
      <CartaoGrafico titulo="Para onde foi" nota={dados.notaCategorias}>
        {dados.categorias.length > 0 && (
          <ParaOndeFoi fatias={dados.categorias} aoTocar={({ nome }) => router.push({ pathname: '/historico', params: { procurar: nome, tipo: 'gasto' } })} />
        )}
      </CartaoGrafico>
      <CartaoGrafico titulo="Entrou e saiu" nota={dados.notaFluxo}>
        {/* A chave larga o que se tocou no período anterior. */}
        {haFluxo && <EntrouESaiu key={`${periodo.tipo}${periodo.recuo}`} graficos={dados} />}
      </CartaoGrafico>
      <CartaoGrafico titulo="Dinheiro na carteira" nota={dados.notaSaldo}>
        {haSaldo && <DinheiroNaCarteira key={`${periodo.tipo}${periodo.recuo}`} graficos={dados} />}
      </CartaoGrafico>
      <CartaoGrafico
        titulo="Quem te deve"
        nota={
          devemMe.total === 0
            ? 'Ninguém te deve nada'
            : `${formatarEuros(devemMe.total)} ao todo, de ${devemMe.pessoas.length === 1 ? '1 pessoa' : `${devemMe.pessoas.length} pessoas`}`
        }
      >
        {devemMe.total > 0 && <QuemTeDeve {...devemMe} />}
      </CartaoGrafico>
    </Ecra>
  );
}

function Periodos({ atual, aoMudar }: { atual: Periodo['tipo']; aoMudar: (tipo: Periodo['tipo']) => void }) {
  const cores = useCores();
  return (
    <View style={[estilos.periodos, { backgroundColor: cores.botao }]}>
      {PERIODOS.map(({ id, nome }) => (
        <Pressable
          key={id}
          accessibilityRole="button"
          accessibilityState={{ selected: id === atual }}
          onPress={() => aoMudar(id)}
          style={[estilos.periodo, id === atual && { backgroundColor: cores.principal }]}
        >
          <Texto style={{ fontWeight: '600', color: id === atual ? cores.sobrePrincipal : cores.texto }}>{nome}</Texto>
        </Pressable>
      ))}
    </View>
  );
}

function Seta({ icone, nome, ha, aoTocar }: { icone: NomeIcone; nome: string; ha: boolean; aoTocar: () => void }) {
  const cores = useCores();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={nome}
      accessibilityState={{ disabled: !ha }}
      disabled={!ha}
      onPress={aoTocar}
      style={({ pressed }) => [estilos.seta, { opacity: !ha ? 0.3 : pressed ? 0.6 : 1 }]}
    >
      <Icone nome={icone} cor={cores.texto} />
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  alto: { paddingHorizontal: 20, paddingBottom: 16 },
  periodos: { flexDirection: 'row', borderRadius: 24 },
  periodo: { flex: 1, minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  titulo: { flexDirection: 'row', alignItems: 'center', minHeight: 48, marginTop: 8, marginRight: -10 },
  seta: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
});
