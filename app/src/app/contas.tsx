import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { lerContas } from 'nucleo';
import { useDados } from '../bd/contexto';
import { Aviso } from '../componentes/Aviso';
import { Botao } from '../componentes/Botao';
import { Ecra } from '../componentes/Ecra';
import { Ranhuras } from '../componentes/Ranhuras';
import { Texto } from '../componentes/Texto';

export default function Contas() {
  const router = useRouter();
  const { dados: contas, erro, recarregar } = useDados(lerContas);

  if (erro) return <Aviso titulo="Não consegui ler as contas" texto={erro} acao="Tentar outra vez" aoTocar={recarregar} />;
  if (!contas) return null;
  return (
    <Ecra
      titulo="Contas"
      rodape={
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Botao texto="Voltar" secundario estilo={{ flex: 1 }} aoTocar={() => router.back()} />
          <Botao texto="Nova conta" estilo={{ flex: 1 }} aoTocar={() => router.push('/nova-conta')} />
        </View>
      }
    >
      <Texto suave>De quem é o dinheiro que está na carteira. Juntas, somam sempre o total.</Texto>
      <Ranhuras contas={contas} aoTocar={(c) => router.push({ pathname: '/conta/[id]', params: { id: c.id } })} />
      {contas.length > 1 && <Botao texto="Passar dinheiro entre contas" secundario aoTocar={() => router.push('/passar')} />}
    </Ecra>
  );
}
