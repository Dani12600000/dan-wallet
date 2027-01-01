import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, type ComponentProps, type ComponentRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import { formatarDataHora, formatarDiferenca, formatarEuros, imagemDaDivida, imagemDaPessoa, type Bd } from 'nucleo';
import { useDados, useGravar } from '../bd/contexto';
import { Aviso } from '../componentes/Aviso';
import { Botao } from '../componentes/Botao';
import { Ecra } from '../componentes/Ecra';
import { SoComValores } from '../componentes/SoComValores';
import { Texto } from '../componentes/Texto';
import { partilhar } from '../partilhar';
import { papel } from '../tema';

/** Mostra a imagem tal como vai ser enviada. Recebe `divida` ou `pessoa`. */
export default function Imagem() {
  return (
    <SoComValores>
      <Conteudos />
    </SoComValores>
  );
}

function Conteudos() {
  const router = useRouter();
  const { divida, pessoa } = useLocalSearchParams<{ divida?: string; pessoa?: string }>();
  const cartao = useRef<ComponentRef<typeof View>>(null);
  const { aGravar, gravar } = useGravar('Não enviei a imagem');
  const { dados, erro, recarregar } = useDados(
    useCallback((bd: Bd) => (divida ? imagemDaDivida(bd, Number(divida)) : imagemDaPessoa(bd, Number(pessoa))), [divida, pessoa]),
  );

  if (erro) return <Aviso titulo="Não consegui fazer a imagem" texto={erro} acao="Tentar outra vez" aoTocar={recarregar} />;
  if (dados === undefined) return null;
  if (!dados) return <Aviso titulo="Esta dívida já não existe" texto="Foi apagada." acao="Voltar" aoTocar={() => router.back()} />;

  const enviar = () =>
    gravar(async () => {
      const uri = await captureRef(cartao, { format: 'png', result: 'tmpfile', fileName: 'divida-' });
      await partilhar(uri, 'image/png', 'Enviar imagem');
    });

  return (
    <Ecra
      titulo="Imagem para enviar"
      rodape={
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Botao texto="Voltar" secundario estilo={{ flex: 1 }} aoTocar={() => router.back()} />
          <Botao texto="Enviar" estilo={{ flex: 1 }} desativado={aGravar} aoTocar={enviar} />
        </View>
      }
    >
      {/* Sempre em papel branco e com o mesmo tamanho de letra, para a imagem não depender do telemóvel. */}
      <View ref={cartao} collapsable={false} style={estilos.cartao}>
        <Letra tamanho="titulo">{dados.frase}</Letra>
        {dados.valor !== null && (
          <Letra tamanho="enorme" forte adjustsFontSizeToFit numberOfLines={1}>
            {formatarEuros(dados.valor)}
          </Letra>
        )}
        {!!dados.nota && <Letra apagada>{dados.nota}</Letra>}
        {dados.linhas.length > 0 && <View style={estilos.risco} />}
        {dados.linhas.map((l) => (
          <View key={l.chave} style={estilos.linha}>
            <View style={{ flex: 1 }}>
              <Letra>{l.texto}</Letra>
              {!!l.nota && (
                <Letra tamanho="pequeno" apagada>
                  {l.nota}
                </Letra>
              )}
            </View>
            <Letra forte>{formatarDiferenca(l.valor)}</Letra>
          </View>
        ))}
        <View style={estilos.risco} />
        <Letra tamanho="pequeno" apagada>
          Em {formatarDataHora(Date.now())}
        </Letra>
      </View>
    </Ecra>
  );
}

function Letra({ apagada, ...resto }: ComponentProps<typeof Texto> & { apagada?: boolean }) {
  return <Texto allowFontScaling={false} style={{ color: apagada ? papel.textoSuave : papel.texto }} {...resto} />;
}

const estilos = StyleSheet.create({
  cartao: { backgroundColor: papel.fundo, padding: 24, gap: 10 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  risco: { height: 1, backgroundColor: papel.contorno, marginVertical: 4 },
});
