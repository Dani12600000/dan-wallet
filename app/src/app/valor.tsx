import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { ErroExcesso, acrescentarExtra, formatarEuros, lerDivida, registarPagamento, type Bd } from 'nucleo';
import { useBd, useDados, useGravar } from '../bd/contexto';
import { Botao } from '../componentes/Botao';
import { Campo } from '../componentes/Campo';
import { CampoValor, valorDe } from '../componentes/CampoValor';
import { Ecra } from '../componentes/Ecra';
import { Texto } from '../componentes/Texto';

/** Escrever um valor extra ou um pagamento parcial de uma dívida. */
export default function Valor() {
  const router = useRouter();
  const parametros = useLocalSearchParams<{ id: string; tipo: 'extra' | 'pagamento' }>();
  const id = Number(parametros.id);
  const extra = parametros.tipo === 'extra';
  const { bd, avisarGravada } = useBd();
  const { aGravar, gravar } = useGravar();
  const { dados: divida } = useDados(useCallback((b: Bd) => lerDivida(b, id), [id]));
  const [texto, setTexto] = useState('');
  const [motivo, setMotivo] = useState('');
  if (!divida) return null;

  const valor = valorDe(texto);
  const devemMe = divida.sentido === 'devem_me';

  const pagar = (centimos: number, excessoComoDivida: boolean) =>
    gravar(async () => {
      try {
        const { acaoId } = await registarPagamento(bd, id, centimos, { motivo, excessoComoDivida }, Date.now());
        avisarGravada(`Pagamento de ${formatarEuros(centimos)} gravado`, acaoId);
        router.back();
      } catch (e) {
        if (!(e instanceof ErroExcesso)) throw e;
        const quem = devemMe
          ? `ficares a dever ${formatarEuros(e.excesso)} a ${divida.pessoa}`
          : `${divida.pessoa} ficar a dever-te ${formatarEuros(e.excesso)}`;
        Alert.alert('Pagamento a mais', `${e.message}\n\nQueres pagar esta dívida e ${quem}?`, [
          { text: 'Corrigir valor', style: 'cancel' },
          { text: 'Sim, registar', onPress: () => pagar(centimos, true) },
        ]);
      }
    });

  const acrescentar = (centimos: number) =>
    gravar(async () => {
      const { acaoId } = await acrescentarExtra(bd, id, centimos, motivo, Date.now());
      avisarGravada(`Acrescentado: ${formatarEuros(centimos)}`, acaoId);
      router.back();
    });

  return (
    <Ecra
      titulo={extra ? 'Acrescentar valor' : devemMe ? 'Pagou parte' : 'Paguei parte'}
      canto={<Botao texto="Cancelar" secundario aoTocar={() => router.back()} estilo={{ minHeight: 48 }} />}
      rodape={
        <Botao
          texto={valor === null ? 'Gravar' : `Gravar ${extra ? '+' : '−'}${formatarEuros(valor)}`}
          desativado={valor === null || aGravar}
          aoTocar={() => valor !== null && (extra ? acrescentar(valor) : pagar(valor, false))}
        />
      }
    >
      <Texto suave>
        {divida.pessoa} · {divida.falta === 0 ? 'paga' : `faltam ${formatarEuros(divida.falta)}`}
        {extra && valor !== null && ` · passa a ${formatarEuros(divida.falta + valor)}`}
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
