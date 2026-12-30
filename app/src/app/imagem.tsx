import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, type ComponentProps, type ComponentRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import {
  formatarData,
  formatarDataHora,
  formatarDia,
  formatarDiferenca,
  formatarEuros,
  lerDivida,
  lerPessoa,
  lerRegistos,
  saldo,
  type Bd,
  type Sentido,
} from 'nucleo';
import { useDados, useGravar } from '../bd/contexto';
import { Aviso } from '../componentes/Aviso';
import { Botao } from '../componentes/Botao';
import { Ecra } from '../componentes/Ecra';
import { nomeDoRegisto } from '../componentes/LinhaRegisto';
import { SoComValores } from '../componentes/SoComValores';
import { Texto } from '../componentes/Texto';
import { partilhar } from '../partilhar';
import { claro } from '../tema';

interface Conteudo {
  frase: string;
  /** null quando está tudo pago. */
  valor: number | null;
  nota?: string;
  linhas: { chave: number; texto: string; nota?: string; valor: number }[];
}

function frase(nome: string, sentido: Sentido, paga: boolean): string {
  if (sentido === 'devem_me') return paga ? `${nome} já me pagou tudo` : `${nome} deve-me`;
  return paga ? `Já paguei tudo a ${nome}` : `Devo a ${nome}`;
}

async function daDivida(bd: Bd, id: number): Promise<Conteudo | null> {
  const divida = await lerDivida(bd, id);
  if (!divida) return null;
  const registos = await lerRegistos(bd, id);
  const paga = divida.falta === 0;
  return {
    frase: frase(divida.pessoa, divida.sentido, paga),
    valor: paga ? null : divida.falta,
    nota: [divida.descricao, !paga && divida.dataLimite && `até ${formatarDia(divida.dataLimite)}`].filter(Boolean).join(' · '),
    linhas: registos.reverse().map((r) => ({
      chave: r.id,
      texto: nomeDoRegisto(r),
      nota: [!r.juros && r.motivo, formatarData(r.data)].filter(Boolean).join(' · '),
      valor: r.tipo === 'pagamento' ? -r.valor : r.valor,
    })),
  };
}

/** O saldo com uma pessoa, a partir das dívidas por pagar. */
async function daPessoa(bd: Bd, id: number): Promise<Conteudo | null> {
  const pessoa = await lerPessoa(bd, id);
  if (!pessoa) return null;
  const final = saldo(pessoa.dividas);
  const sentido = final >= 0 ? 'devem_me' : 'eu_devo';
  return {
    frase: final === 0 ? `Contas certas com ${pessoa.nome}` : frase(pessoa.nome, sentido, false),
    valor: final === 0 ? null : Math.abs(final),
    linhas: pessoa.dividas
      .filter((d) => d.falta > 0)
      .reverse()
      .map((d) => ({
        chave: d.id,
        texto: d.descricao ?? 'Dívida',
        nota: [formatarData(d.criadaEm), d.dataLimite && `até ${formatarDia(d.dataLimite)}`].filter(Boolean).join(' · '),
        valor: d.sentido === sentido ? d.falta : -d.falta,
      })),
  };
}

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
    useCallback((bd: Bd) => (divida ? daDivida(bd, Number(divida)) : daPessoa(bd, Number(pessoa))), [divida, pessoa]),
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
      {/* Sempre no tema claro e com o mesmo tamanho de letra, para a imagem não depender do telemóvel. */}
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
  return <Texto allowFontScaling={false} style={{ color: apagada ? claro.textoSuave : claro.texto }} {...resto} />;
}

const estilos = StyleSheet.create({
  cartao: { backgroundColor: claro.cartao, padding: 24, gap: 10 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  risco: { height: 1, backgroundColor: claro.contorno, marginVertical: 4 },
});
