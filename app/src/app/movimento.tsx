import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { formatarEuros, gravarMovimento, type Direcao } from 'nucleo';
import { useBd, useGravar } from '../bd/contexto';
import { Botao } from '../componentes/Botao';
import { Campo } from '../componentes/Campo';
import { CampoValor, valorDe } from '../componentes/CampoValor';
import { Ecra } from '../componentes/Ecra';
import { EscolherConta, useConta } from '../componentes/EscolherConta';
import { Texto } from '../componentes/Texto';
import { ListaTroca, resumoDaTroca, useTroca } from '../componentes/Troca';

/** Gastei e Recebi. */
export default function Movimento() {
  const router = useRouter();
  const direcao: Direcao = useLocalSearchParams<{ direcao: Direcao }>().direcao === 'entra' ? 'entra' : 'sai';
  const gastei = direcao === 'sai';
  const { bd, avisarGravada } = useBd();
  const { aGravar, gravar } = useGravar();
  const [texto, setTexto] = useState('');
  const [descricao, setDescricao] = useState('');
  const valor = valorDe(texto);
  const estado = useTroca(direcao, valor);
  const { contas, conta, mudar: mudarConta } = useConta();

  const gravarTudo = () =>
    gravar(async () => {
      if (!valor) return;
      const { acaoId } = await gravarMovimento(bd, direcao, { valor, descricao, conta, troca: estado.troca }, Date.now());
      avisarGravada(`${gastei ? 'Gastaste' : 'Recebeste'} ${formatarEuros(valor)}`, acaoId);
      router.back();
    });

  return (
    <Ecra
      titulo={gastei ? 'Gastei' : 'Recebi'}
      canto={<Botao texto="Cancelar" secundario aoTocar={() => router.back()} estilo={{ minHeight: 48 }} />}
      rodape={
        <>
          <Texto suave style={{ textAlign: 'center' }}>
            {estado.pronta ? resumoDaTroca(estado) : 'Escreve o valor'}
          </Texto>
          <Botao
            texto={valor ? `Gravar ${gastei ? '−' : '+'}${formatarEuros(valor)}` : 'Gravar'}
            desativado={!estado.pronta || estado.problema !== null || aGravar}
            aoTocar={gravarTudo}
          />
        </>
      }
    >
      <CampoValor texto={texto} aoMudar={setTexto} />
      <EscolherConta contas={contas} conta={conta} aoMudar={mudarConta} muda={(gastei ? -1 : 1) * (valor ?? 0)} />
      <Campo
        nome="Descrição (opcional)"
        value={descricao}
        onChangeText={setDescricao}
        placeholder={gastei ? 'café' : 'mesada'}
      />
      <ListaTroca estado={estado} />
    </Ecra>
  );
}
