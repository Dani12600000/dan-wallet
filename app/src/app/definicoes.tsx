import { useRouter } from 'expo-router';
import { StyleSheet, Switch, View } from 'react-native';
import { descreverRegra, gravarBloqueio, gravarMostrar500, lerBloqueio, lerJuros, lerMostrar500, type Bd } from 'nucleo';
import { versao } from '../../nome.json';
import { useBd, useDados, useGravar } from '../bd/contexto';
import { Aviso } from '../componentes/Aviso';
import { Botao } from '../componentes/Botao';
import { Ecra } from '../componentes/Ecra';
import { Texto } from '../componentes/Texto';
import { confirmarIdentidade, temBloqueioDeEcra } from '../identidade';
import { useCores } from '../tema';

async function lerEcra(bd: Bd) {
  const [mostrar500, bloqueio, juros] = await Promise.all([lerMostrar500(bd), lerBloqueio(bd), lerJuros(bd)]);
  return { mostrar500, bloqueio, juros };
}

export default function Definicoes() {
  const router = useRouter();
  const { bd } = useBd();
  const { dados, erro, recarregar } = useDados(lerEcra);
  const { gravar } = useGravar('Não mudei');

  if (erro) return <Aviso titulo="Não consegui ler as definições" texto={erro} acao="Tentar outra vez" aoTocar={recarregar} />;
  if (!dados) return null;

  const mudar = (tarefa: () => Promise<void>) => gravar(tarefa).then(recarregar);
  const mudar500 = (mostrar: boolean) => mudar(() => gravarMostrar500(bd, mostrar));
  const mudarBloqueio = (ligar: boolean) =>
    mudar(async () => {
      if (ligar && !(await temBloqueioDeEcra())) {
        throw new Error('O telemóvel não tem bloqueio de ecrã. Põe primeiro um PIN ou uma impressão digital nas definições dele.');
      }
      // Também para desligar: senão, bastava apanhar a app aberta.
      if (await confirmarIdentidade(ligar ? 'Ligar o bloqueio' : 'Desligar o bloqueio')) await gravarBloqueio(bd, ligar);
    });

  return (
    <Ecra titulo="Definições" rodape={<Botao texto="Voltar" secundario aoTocar={() => router.back()} />}>
      <Interruptor
        nome="Impressão digital"
        nota="Pede-a, ou o PIN do telemóvel, ao abrir a app e depois de 1 minuto fora dela"
        ligado={dados.bloqueio}
        aoMudar={mudarBloqueio}
      />
      <Interruptor
        nome="Nota de 500 €"
        nota="Aparece na lista de notas e moedas"
        ligado={dados.mostrar500}
        aoMudar={mudar500}
      />
      <Botao
        texto={`Juros das dívidas: ${dados.juros ? descreverRegra(dados.juros) : 'desligados'}`}
        secundario
        aoTocar={() => router.push('/juros')}
      />
      <Botao texto="Computador" secundario aoTocar={() => router.push('/computador')} />
      <Botao texto="Cópias de segurança" secundario aoTocar={() => router.push('/copias')} />
      <Botao texto={`Versão ${versao}`} secundario aoTocar={() => router.push('/versao')} />
    </Ecra>
  );
}

interface PropsInterruptor {
  nome: string;
  nota: string;
  ligado: boolean;
  aoMudar: (ligado: boolean) => void;
}

function Interruptor({ nome, nota, ligado, aoMudar }: PropsInterruptor) {
  const cores = useCores();
  return (
    <View style={estilos.linha}>
      <View style={{ flex: 1 }}>
        <Texto forte>{nome}</Texto>
        <Texto tamanho="pequeno" suave>
          {nota}
        </Texto>
      </View>
      <Switch
        accessibilityLabel={nome}
        value={ligado}
        onValueChange={aoMudar}
        trackColor={{ true: cores.principal, false: cores.contorno }}
        thumbColor={cores.cartao}
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 64 },
});
