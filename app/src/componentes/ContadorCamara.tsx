import { use, useCallback, useRef, useState, type ReactNode } from 'react';
import { Image, Pressable, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import {
  DENOMINACOES,
  NADA,
  acompanhar,
  conferir,
  contarPecas,
  formatarEuros,
  nomeDenominacao,
  pecasDe,
  porPeca,
  reconhecer,
  temCerteza,
  total,
  type Denominacao,
  type Peca,
  type Quantidades,
} from 'nucleo';
import { VistaContador, type Contador } from '../../modules/contador';
import { Escondidos } from '../escondidos';
import { guardarExemplo } from '../exemplos';
import { useCores } from '../tema';
import { Aberta } from './Bloqueio';
import { Botao } from './Botao';
import { Ecra } from './Ecra';
import { FormaDinheiro } from './FormaDinheiro';
import { PermissaoCamara } from './PermissaoCamara';
import { Texto } from './Texto';

interface Props {
  titulo: string;
  /** O troco que devia estar à vista. */
  esperado?: number;
  /** Os botões para depois de contar. Chama `acabar` antes de sair, para guardar o que se corrigiu. */
  acoes: (quantidades: Quantidades, acabar: () => void) => ReactNode;
  aoFechar: () => void;
}

/** A imagem parada, para se confirmar o que foi contado. */
interface Parada {
  uri: string;
  pecas: Peca[];
  corrigida: boolean;
}

/** `peca` null: é uma que falta, no sítio onde se tocou. */
interface Escolha {
  peca: Peca | null;
  x: number;
  y: number;
}

/** A câmara a dizer quanto dinheiro está à vista. Ao parar, toca-se no que estiver errado para o corrigir. */
export function ContadorCamara({ titulo, esperado, acoes, aoFechar }: Props) {
  const cores = useCores();
  const aberta = use(Aberta);
  const camara = useRef<Contador>(null);
  const seguidas = useRef(NADA);
  const [vivas, setVivas] = useState<Peca[]>([]);
  const [lanterna, setLanterna] = useState(false);
  const [parada, setParada] = useState<Parada | null>(null);
  const [escolha, setEscolha] = useState<Escolha | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [lado, setLado] = useState({ largura: 0, altura: 0 });

  const pecas = parada?.pecas ?? vivas;
  const quantidades = contarPecas(pecas);
  const soma = total(quantidades);
  // A imagem inteira, sem cortes, no espaço que houver.
  const largura = Math.min(lado.largura, lado.altura * 0.75);
  const altura = largura / 0.75;

  const parar = async () => {
    const foto = await camara.current?.tirar();
    if (!foto) return;
    // Só o que está nesta imagem, mas com a opinião que já se formou sobre cada peça.
    const agora = acompanhar(seguidas.current, foto.caixas);
    const vistas = agora.lista.filter((s) => temCerteza(s) && foto.caixas.some((c) => Math.hypot(c.x - s.x, c.y - s.y) < 0.06));
    setLanterna(false);
    setParada({ uri: foto.uri, pecas: reconhecer(vistas), corrigida: false });
  };

  const continuar = () => {
    seguidas.current = NADA;
    setVivas([]);
    setParada(null);
    setEscolha(null);
  };

  const escolher = (denominacao: Denominacao | null) => {
    if (!parada || !escolha) return;
    const { peca, x, y } = escolha;
    setEscolha(null);
    if (peca?.denominacao === denominacao) return;
    const novas = !peca
      ? denominacao
        ? porPeca(parada.pecas, x, y, denominacao)
        : parada.pecas
      : parada.pecas.flatMap((p) => (p.id !== peca.id ? [p] : denominacao ? [{ ...p, denominacao }] : []));
    setParada({ ...parada, pecas: novas, corrigida: true });
  };

  const acabar = useCallback(() => {
    // Se não der para guardar o exemplo, a conta continua a valer.
    try {
      if (parada?.corrigida) guardarExemplo(parada.uri, parada.pecas);
    } catch {}
  }, [parada]);

  const tocar = (e: GestureResponderEvent) => {
    const x = e.nativeEvent.locationX / largura;
    const y = e.nativeEvent.locationY / altura;
    // A mais pequena das que estão ali, para se poder escolher uma moeda em cima de uma nota.
    const [peca = null] = pecas
      .filter((p) => Math.abs(p.x - x) < Math.max(p.w / 2, 0.04) && Math.abs(p.y - y) < Math.max(p.h / 2, 0.03))
      .sort((a, b) => a.w * a.h - b.w * b.h);
    setEscolha({ peca, x, y });
  };

  const troco = esperado === undefined ? null : conferir(soma, esperado);
  const corDoTotal = troco ? (troco.estado === 'certo' ? cores.devemMe : cores.erro) : cores.texto;

  return (
    // O dinheiro está à frente da câmara: esconder aqui o total não escondia nada.
    <Escondidos value={false}>
      <Ecra
        titulo={titulo}
        rolar={false}
        canto={
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {!parada && <Botao texto={lanterna ? 'Apagar luz' : 'Luz'} secundario estilo={{ minHeight: 48 }} aoTocar={() => setLanterna(!lanterna)} />}
            <Botao texto="Fechar" secundario estilo={{ minHeight: 48 }} aoTocar={aoFechar} />
          </View>
        }
        rodape={
          escolha ? (
            <Escolher peca={escolha.peca} aoEscolher={escolher} aoCancelar={() => setEscolha(null)} />
          ) : (
            <>
              <View accessibilityLiveRegion="polite">
                <Texto tamanho="enorme" forte style={{ color: corDoTotal }} adjustsFontSizeToFit numberOfLines={1}>
                  {formatarEuros(soma)}
                </Texto>
                {troco && (
                  <Texto forte style={{ color: corDoTotal }}>
                    {troco.estado === 'certo'
                      ? 'O troco está certo'
                      : `${troco.estado === 'falta' ? 'Faltam' : 'Há a mais'} ${formatarEuros(troco.diferenca)} · deviam ser ${formatarEuros(esperado!)}`}
                  </Texto>
                )}
                {/* Sempre com o mesmo espaço, para a imagem não saltar. */}
                <Texto suave numberOfLines={2} style={{ lineHeight: 23, minHeight: 46 }}>
                  {descrever(quantidades) || 'Aponta para as notas e moedas, de cima e sem se taparem.'}
                </Texto>
              </View>
              {parada ? (
                <>
                  <View style={estilos.lado}>{acoes(quantidades, acabar)}</View>
                  <View style={estilos.lado}>
                    <Botao texto="Contar outra vez" secundario estilo={estilos.metade} aoTocar={continuar} />
                    <Botao
                      texto="Só contar"
                      secundario
                      estilo={estilos.metade}
                      aoTocar={() => {
                        acabar();
                        aoFechar();
                      }}
                    />
                  </View>
                </>
              ) : (
                <Botao texto="Parar e confirmar" desativado={pecas.length === 0} aoTocar={() => void parar().catch((e: unknown) => setErro(String(e)))} />
              )}
            </>
          )
        }
      >
        <View style={estilos.espaco}>
          <View style={estilos.imagem} onLayout={({ nativeEvent: { layout } }) => setLado({ largura: layout.width, altura: layout.height })}>
            <PermissaoCamara motivo="A app precisa da câmara para contar as notas e moedas. As imagens não saem do telemóvel, a não ser as que corrigires, que vão para o teu computador para ela aprender.">
              {erro ? (
                <Texto style={{ color: cores.erro }}>A câmara não abriu: {erro}</Texto>
              ) : (
                <Pressable disabled={!parada} onPress={tocar} accessible={false} style={{ width: largura, height: altura, borderRadius: 16, overflow: 'hidden' }}>
                  {parada ? (
                    <Image source={{ uri: parada.uri }} style={StyleSheet.absoluteFill} resizeMode="stretch" />
                  ) : aberta && (
                    <VistaContador
                      ref={camara}
                      style={StyleSheet.absoluteFill}
                      lanterna={lanterna}
                      onVer={({ nativeEvent }) => {
                        seguidas.current = acompanhar(seguidas.current, nativeEvent.caixas);
                        setVivas(pecasDe(seguidas.current));
                      }}
                      onFalhar={({ nativeEvent }) => setErro(nativeEvent.erro)}
                    />
                  )}
                  {pecas.map((p) => (
                    <Marca key={p.id} peca={p} largura={largura} altura={altura} escolhida={p.id === escolha?.peca?.id} />
                  ))}
                </Pressable>
              )}
            </PermissaoCamara>
          </View>
          {parada && !escolha && (
            <Texto tamanho="pequeno" suave style={{ textAlign: 'center' }}>
              {parada.corrigida ? 'Guardo esta fotografia para a câmara aprender.' : 'Alguma errada? Toca nela. Falta alguma? Toca no sítio dela.'}
            </Texto>
          )}
        </View>
      </Ecra>
    </Escondidos>
  );
}

function descrever(quantidades: Quantidades): string {
  return DENOMINACOES.filter((d) => quantidades[d])
    .map((d) => `${quantidades[d]} × ${nomeDenominacao(d)}`)
    .join(', ');
}

/** O contorno e o nome de uma peça. Os toques passam para a imagem. */
function Marca({ peca, largura, altura, escolhida }: { peca: Peca; largura: number; altura: number; escolhida: boolean }) {
  const w = peca.w * largura;
  const h = peca.h * altura;
  return (
    <View
      pointerEvents="none"
      style={[
        estilos.marca,
        {
          left: peca.x * largura - w / 2,
          top: peca.y * altura - h / 2,
          width: w,
          height: h,
          borderRadius: peca.denominacao < 500 ? h / 2 : 6,
          borderColor: escolhida ? '#FFD24A' : '#3DDC97',
        },
      ]}
    >
      <Texto tamanho="pequeno" forte maxFontSizeMultiplier={1.1} style={estilos.nome}>
        {nomeDenominacao(peca.denominacao).replace('cênt.', 'c')}
      </Texto>
    </View>
  );
}

interface PropsEscolher {
  peca: Peca | null;
  aoEscolher: (denominacao: Denominacao | null) => void;
  aoCancelar: () => void;
}

function Escolher({ peca, aoEscolher, aoCancelar }: PropsEscolher) {
  const cores = useCores();
  return (
    <>
      <Texto forte>{peca ? 'O que é, afinal?' : 'O que falta aqui?'}</Texto>
      <View style={estilos.opcoes}>
        {DENOMINACOES.map((d) => (
          <Pressable
            key={d}
            accessibilityRole="button"
            accessibilityLabel={nomeDenominacao(d)}
            onPress={() => aoEscolher(d)}
            style={({ pressed }) => [
              estilos.opcao,
              { borderColor: peca?.denominacao === d ? cores.principal : 'transparent', opacity: pressed ? 0.6 : 1 },
            ]}
          >
            <FormaDinheiro denominacao={d} />
          </Pressable>
        ))}
      </View>
      <View style={estilos.lado}>
        {peca && <Botao texto="Não é dinheiro" secundario estilo={estilos.metade} aoTocar={() => aoEscolher(null)} />}
        <Botao texto="Cancelar" secundario estilo={estilos.metade} aoTocar={aoCancelar} />
      </View>
    </>
  );
}

const estilos = StyleSheet.create({
  espaco: { flex: 1, gap: 8, paddingHorizontal: 12, paddingBottom: 8 },
  imagem: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  lado: { flexDirection: 'row', gap: 12 },
  metade: { flex: 1, paddingHorizontal: 8 },
  marca: { position: 'absolute', borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  nome: { color: '#FFFFFF', backgroundColor: '#000000AA', borderRadius: 6, paddingHorizontal: 5, overflow: 'hidden' },
  opcoes: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6 },
  opcao: { height: 52, borderWidth: 2, borderRadius: 12, justifyContent: 'center' },
});
