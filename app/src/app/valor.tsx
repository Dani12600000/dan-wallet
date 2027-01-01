import { useLocalSearchParams, useRouter } from 'expo-router';
import { use, useCallback, useState } from 'react';
import { Alert, View } from 'react-native';
import {
  acrescentarExtra,
  calcularJuros,
  direcaoAoEmprestar,
  direcaoAoPagar,
  dividirPagamento,
  esconder,
  formatarEuros,
  lerDivida,
  lerJuros,
  registarPagamento,
  type Bd,
  type Troca,
} from 'nucleo';
import { useBd, useDados, useGravar, useMexeCarteira } from '../bd/contexto';
import { Botao } from '../componentes/Botao';
import { Campo } from '../componentes/Campo';
import { CampoValor, valorDe } from '../componentes/CampoValor';
import { Ecra } from '../componentes/Ecra';
import { EcraNotas } from '../componentes/EcraNotas';
import { Opcao } from '../componentes/Opcao';
import { Texto } from '../componentes/Texto';
import { Escondidos } from '../escondidos';

/** Escrever um valor extra ou um pagamento parcial de uma dívida. */
export default function Valor() {
  const router = useRouter();
  const parametros = useLocalSearchParams<{ id: string; tipo: 'extra' | 'pagamento' }>();
  const id = Number(parametros.id);
  const extra = parametros.tipo === 'extra';
  const { bd, avisarGravada } = useBd();
  const { aGravar, gravar } = useGravar();
  const { mexe, mudar: mudarMexe } = useMexeCarteira();
  const { dados: divida } = useDados(useCallback((b: Bd) => lerDivida(b, id), [id]));
  const { dados: regra = null } = useDados(lerJuros);
  const [texto, setTexto] = useState('');
  const [motivo, setMotivo] = useState('');
  const [comJuros, setComJuros] = useState(false);
  const [aEscolher, setAEscolher] = useState(false);
  const escondidos = use(Escondidos);
  if (!divida) return null;

  const valor = valorDe(texto);
  const juros = extra && comJuros && valor !== null ? calcularJuros(valor, regra) : 0;
  const devemMe = divida.sentido === 'devem_me';
  const excesso = extra || valor === null ? 0 : dividirPagamento(divida.falta, valor).excesso;

  const gravarTudo = (troca?: Troca, conta?: number) =>
    gravar(async () => {
      if (valor === null) return;
      const { acaoId } = extra
        ? await acrescentarExtra(bd, id, valor, { motivo, juros, troca, conta }, Date.now())
        : await registarPagamento(bd, id, valor, { motivo, troca, conta, excessoComoDivida: excesso > 0 }, Date.now());
      avisarGravada(
        extra ? `Acrescentado: ${formatarEuros(valor + juros)}` : `Pagamento de ${formatarEuros(valor)} gravado`,
        acaoId,
      );
      router.back();
    });

  const avancar = () => (mexe ? setAEscolher(true) : gravarTudo());

  const continuar = () => {
    if (excesso === 0) return avancar();
    const quem = devemMe
      ? `ficares a dever ${formatarEuros(excesso)} a ${divida.pessoa}`
      : `${divida.pessoa} ficar a dever-te ${formatarEuros(excesso)}`;
    const aviso = `Só faltavam ${formatarEuros(divida.falta)}. Há ${formatarEuros(excesso)} a mais.\n\nQueres pagar esta dívida e ${quem}?`;
    Alert.alert(
      'Pagamento a mais',
      escondidos ? esconder(aviso) : aviso,
      [
        { text: 'Corrigir valor', style: 'cancel' },
        { text: 'Sim, registar', onPress: avancar },
      ],
    );
  };

  const titulo = extra ? 'Acrescentar valor' : devemMe ? 'Pagou parte' : 'Paguei parte';
  if (aEscolher && valor !== null) {
    return (
      <EcraNotas
        direcao={extra ? direcaoAoEmprestar(divida.sentido) : direcaoAoPagar(divida.sentido)}
        valor={valor}
        nota={`${divida.pessoa} · ${titulo.toLowerCase()}`}
        aGravar={aGravar}
        aoGravar={gravarTudo}
        aoRecuar={() => setAEscolher(false)}
      />
    );
  }

  return (
    <Ecra
      titulo={titulo}
      canto={<Botao texto="Cancelar" secundario aoTocar={() => router.back()} estilo={{ minHeight: 48 }} />}
      rodape={
        <>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
            {extra && regra && <Opcao texto="Com juros" ligada={comJuros} aoMudar={setComJuros} />}
            <Opcao texto="Mexeu na carteira" ligada={mexe} aoMudar={mudarMexe} />
          </View>
          <Botao
            texto={valor === null ? 'Gravar' : `Gravar ${extra ? '+' : '−'}${formatarEuros(valor + juros)}`}
            desativado={valor === null || aGravar}
            aoTocar={continuar}
          />
        </>
      }
    >
      <Texto suave>
        {divida.pessoa} · {divida.falta === 0 ? 'paga' : `faltam ${formatarEuros(divida.falta)}`}
        {juros > 0 && ` · juros ${formatarEuros(juros)}`}
        {extra && valor !== null && ` · passa a ${formatarEuros(divida.falta + valor + juros)}`}
      </Texto>
      <CampoValor texto={texto} aoMudar={setTexto} />
      <Campo
        nome="Motivo (opcional)"
        value={motivo}
        onChangeText={setMotivo}
        placeholder={extra ? 'mais o almoço' : 'por MB Way'}
      />
    </Ecra>
  );
}
