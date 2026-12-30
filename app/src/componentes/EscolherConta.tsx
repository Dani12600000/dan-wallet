import { useState } from 'react';
import { View } from 'react-native';
import { CONTA_INICIAL, formatarEuros, lerContas, lerUltimaConta, type Bd, type Conta } from 'nucleo';
import { useDados } from '../bd/contexto';
import { useCores } from '../tema';
import { Etiqueta } from './Etiqueta';
import { Texto } from './Texto';

async function lerEscolha(bd: Bd) {
  const [contas, ultima] = await Promise.all([lerContas(bd), lerUltimaConta(bd)]);
  return { contas, ultima };
}

/** A conta de um registo. Começa em `inicial` ou, sem ela, na última que se usou. */
export function useConta(inicial?: { id: number; nome: string }) {
  const { dados } = useDados(lerEscolha);
  const [escolhida, setEscolhida] = useState(inicial?.id);
  let contas = dados?.contas ?? [];
  // A de um registo antigo pode já ter sido apagada.
  if (dados && inicial && !contas.some((c) => c.id === inicial.id)) contas = [...contas, { ...inicial, saldo: 0 }];
  return { contas, conta: escolhida ?? dados?.ultima ?? CONTA_INICIAL, mudar: setEscolhida };
}

interface Props {
  nome?: string;
  contas: Conta[];
  conta: number | null;
  aoMudar: (id: number) => void;
  /** Quanto o registo soma à conta, para avisar se ela ficar negativa. */
  muda?: number;
  /** Mostra-a mesmo que não haja o que escolher. */
  soUma?: boolean;
}

/** Não aparece enquanto só houver uma conta. */
export function EscolherConta({ nome = 'Conta', contas, conta, aoMudar, muda = 0, soUma }: Props) {
  const cores = useCores();
  if (contas.length < (soUma ? 1 : 2)) return null;
  const escolhida = contas.find((c) => c.id === conta);
  const fica = (escolhida?.saldo ?? 0) + muda;
  return (
    <View style={{ gap: 6 }}>
      <Texto suave>{nome}</Texto>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {contas.map((c) => (
          <Etiqueta key={c.id} nome={c.nome} escolhida={c.id === conta} aoTocar={() => aoMudar(c.id)} />
        ))}
      </View>
      {escolhida && muda < 0 && fica < 0 && (
        <Texto tamanho="pequeno" style={{ color: cores.erro }}>
          {`${escolhida.nome} fica com ${formatarEuros(fica)}, à custa das outras contas.`}
        </Texto>
      )}
    </View>
  );
}
