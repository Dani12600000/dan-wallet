import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type DimensionValue } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { desenharFluxo, desenharSaldo, diaDe, formatarDia, formatarEuros, type Desenho, type FatiaCategoria, type Graficos, type QuemDeve } from 'nucleo';
import { ENTROU, SAIU, useCores } from '../tema';
import { Icone } from './Icone';
import { Texto } from './Texto';

const ALTURA = 160;

/** Um gráfico com o título e, por baixo, o que ele quer dizer. */
export function CartaoGrafico({ titulo, nota, children }: { titulo: string; nota: string; children?: ReactNode }) {
  const cores = useCores();
  return (
    <View style={[estilos.cartao, { backgroundColor: cores.cartao }]}>
      <Texto forte accessibilityRole="header" style={{ fontSize: 19 }}>
        {titulo}
      </Texto>
      <Texto tamanho="pequeno" suave style={{ marginTop: 2 }}>
        {nota}
      </Texto>
      {children && <View style={{ marginTop: 12 }}>{children}</View>}
    </View>
  );
}

export function ParaOndeFoi({ fatias, aoTocar }: { fatias: FatiaCategoria[]; aoTocar: (fatia: FatiaCategoria) => void }) {
  const cores = useCores();
  const maior = Math.max(...fatias.map((f) => f.valor));
  return fatias.map((f) => (
    <Pressable
      key={f.nome}
      accessibilityRole="button"
      accessibilityHint="Ver estes gastos no histórico"
      onPress={() => aoTocar(f)}
      style={({ pressed }) => [estilos.fatia, { opacity: pressed ? 0.6 : 1 }]}
    >
      <View style={[estilos.desenho, { backgroundColor: cores.botao }]}>
        <Icone desenho={f.desenho} cor={cores.texto} tamanho={21} />
      </View>
      <View style={{ flex: 1, gap: 5 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
          <Texto style={{ flexShrink: 1, fontSize: 16, fontWeight: '600' }}>{f.nome}</Texto>
          <Texto forte style={{ fontSize: 16 }}>
            {formatarEuros(f.valor)}
          </Texto>
        </View>
        <Barra parte={f.valor / maior} altura={10} cor={f.categoria ? cores.principal : cores.textoSuave} fraca={!f.categoria} />
      </View>
    </Pressable>
  ));
}

export function QuemTeDeve({ pessoas }: QuemDeve) {
  return pessoas.map(({ nome, valor }) => (
    <View key={nome} style={estilos.pessoa}>
      <Texto numberOfLines={1} style={{ width: '27%', fontSize: 16, fontWeight: '600' }}>
        {nome}
      </Texto>
      <View style={{ flex: 1 }}>
        <Barra parte={valor / pessoas[0]!.valor} altura={14} cor={ENTROU} />
      </View>
      <Texto forte style={{ fontSize: 16, minWidth: 74, textAlign: 'right' }}>
        {formatarEuros(valor)}
      </Texto>
    </View>
  ));
}

function Barra({ parte, altura, cor, fraca }: { parte: number; altura: number; cor: string; fraca?: boolean }) {
  const width: DimensionValue = `${Math.max(parte * 100, 1)}%`;
  return <View style={[estilos.barra, { width, height: altura, backgroundColor: cor, opacity: fraca ? 0.45 : 1 }]} />;
}

/** Tocar num mês mostra os valores dele; outra vez, volta ao período. */
export function EntrouESaiu({ graficos: { fluxo, entrou, saiu } }: { graficos: Graficos }) {
  const [escolhido, setEscolhido] = useState<number | null>(null);
  const mes = escolhido === null ? null : fluxo[escolhido];
  // Só o mês mais recente, quando os outros lá estão para comparar.
  const aCheio = escolhido ?? (fluxo.length === 6 ? 5 : null);
  return (
    <>
      <Moldura desenhar={(largura) => desenharFluxo(fluxo, largura, ALTURA)} forte={aCheio} aoTocar={(x, d) => {
        const i = Math.min(Math.max(Math.floor((x - d.x0) / d.passo), 0), fluxo.length - 1);
        setEscolhido(i === escolhido ? null : i);
      }}>
        {(d) => (
          <>
            <Path d={d.entrou} fill={ENTROU} />
            <Path d={d.saiu} fill={SAIU} />
          </>
        )}
      </Moldura>
      <View style={estilos.legenda}>
        <Legenda cor={ENTROU} nome="Entrou" valor={mes?.entrou ?? entrou} />
        <Legenda cor={SAIU} nome="Saiu" valor={mes?.saiu ?? saiu} />
        {mes && (
          <Texto tamanho="pequeno" suave>
            em {mes.mes}
          </Texto>
        )}
      </View>
    </>
  );
}

function Legenda({ cor, nome, valor }: { cor: string; nome: string; valor: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
      <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: cor }} />
      <Texto tamanho="pequeno">{nome}</Texto>
      <Texto tamanho="pequeno" forte>
        {formatarEuros(valor)}
      </Texto>
    </View>
  );
}

/** Tocar na linha diz quanto havia nesse dia. */
export function DinheiroNaCarteira({ graficos }: { graficos: Graficos }) {
  const cores = useCores();
  const [tocado, setTocado] = useState<number | null>(null);
  return (
    <Moldura
      desenhar={(largura) => desenharSaldo(graficos, largura, ALTURA)}
      aoTocar={(x) => setTocado(x)}
      porCima={(d) => {
        if (tocado === null) return null;
        const zona = d.zonas.findLast((z) => z.x <= tocado) ?? d.zonas[0]!;
        return `${formatarDia(diaDe(zona.data))}: ${formatarEuros(zona.valor)}`;
      }}
    >
      {(d) => {
        const zona = tocado === null ? null : (d.zonas.findLast((z) => z.x <= tocado) ?? d.zonas[0]!);
        const ponto = zona ?? d.fim;
        return (
          <>
            <Path d={d.area} fill={cores.principal} fillOpacity={0.12} />
            <Path d={d.linha} fill="none" stroke={cores.principal} strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round" />
            <Circle cx={ponto.x} cy={ponto.y} r={5} fill={cores.principal} stroke={cores.cartao} strokeWidth={2} />
          </>
        );
      }}
    </Moldura>
  );
}

interface PropsMoldura<D extends Desenho> {
  desenhar: (largura: number) => D;
  /** O rótulo que fica a cheio. */
  forte?: number | null;
  aoTocar: (x: number, desenho: D) => void;
  porCima?: (desenho: D) => string | null;
  children: (desenho: D) => ReactNode;
}

/** As linhas da escala, os números e os meses ou dias à volta de um desenho. */
function Moldura<D extends Desenho>({ desenhar, forte = null, aoTocar, porCima, children }: PropsMoldura<D>) {
  const cores = useCores();
  const [largura, setLargura] = useState(0);
  const d = largura > 0 ? desenhar(largura) : null;
  const dica = d && porCima?.(d);
  return (
    <>
      {dica && (
        <Texto tamanho="pequeno" forte style={{ marginBottom: 6 }}>
          {dica}
        </Texto>
      )}
      <Pressable
        onLayout={({ nativeEvent }) => setLargura(nativeEvent.layout.width)}
        onPress={({ nativeEvent }) => d && aoTocar(nativeEvent.locationX, d)}
        style={{ height: ALTURA }}
      >
        {d && (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Svg width={largura} height={ALTURA}>
              {d.escala.map(({ y }) => (
                <Line key={y} x1={d.x0} x2={largura} y1={y} y2={y} stroke={cores.grelha} strokeWidth={1} />
              ))}
              {children(d)}
            </Svg>
            {d.escala.map(({ y, texto }) => (
              <Texto key={y} suave maxFontSizeMultiplier={1} style={[estilos.numero, { width: d.x0 - 7, top: y - 9 }]}>
                {texto}
              </Texto>
            ))}
            {d.rotulos.map(({ x, texto }, i) => (
              <Texto key={x} suave={i !== forte} forte={i === forte} maxFontSizeMultiplier={1} style={[estilos.rotulo, { left: x - 20 }]}>
                {texto}
              </Texto>
            ))}
          </View>
        )}
      </Pressable>
    </>
  );
}

const estilos = StyleSheet.create({
  cartao: { borderRadius: 18, padding: 16 },
  fatia: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54 },
  desenho: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  pessoa: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 36 },
  barra: { borderTopRightRadius: 4, borderBottomRightRadius: 4 },
  legenda: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 18, rowGap: 4, marginTop: 10 },
  numero: { position: 'absolute', left: 0, fontSize: 12, lineHeight: 18, textAlign: 'right' },
  rotulo: { position: 'absolute', bottom: 0, width: 40, fontSize: 13, lineHeight: 18, textAlign: 'center' },
});
