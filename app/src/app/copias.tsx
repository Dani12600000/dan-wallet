import { useRouter } from 'expo-router';
import { use, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { formatarDataHora, formatarEuros, resumirDados, type ResumoDados } from 'nucleo';
import { useBd, useDados } from '../bd/contexto';
import { Aviso } from '../componentes/Aviso';
import { Botao } from '../componentes/Botao';
import { Ecra } from '../componentes/Ecra';
import { LeitorQr } from '../componentes/LeitorQr';
import { Texto } from '../componentes/Texto';
import { escolherCopia, lerCopia, partilharCopia, repor, ultimaAnterior, type CopiaLida } from '../copias';
import { pedirCopia } from '../computador';
import { mensagemDeErro } from '../erros';
import { useComputador } from '../emparelhado';
import { Escondidos } from '../escondidos';

export default function Copias() {
  const router = useRouter();
  const { bd, dadosMudaram } = useBd();
  const { dados: atual, erro, recarregar } = useDados(resumirDados);
  const [ocupado, setOcupado] = useState(false);
  const [escolhida, setEscolhida] = useState<CopiaLida | null>(null);
  const [aLerQr, setALerQr] = useState(false);
  const { destino, emparelhar } = useComputador();
  const anterior = ultimaAnterior();

  const fazer = async (titulo: string, tarefa: () => Promise<void>) => {
    setOcupado(true);
    try {
      await tarefa();
    } catch (e) {
      Alert.alert(titulo, mensagemDeErro(e));
    } finally {
      setOcupado(false);
    }
  };

  const reporDoComputador = () => {
    if (!destino) return setALerQr(true);
    void fazer('Não abri a cópia', async () => setEscolhida(await lerCopia(await pedirCopia(destino))));
  };

  if (erro) return <Aviso titulo="Não consegui ler os dados" texto={erro} acao="Tentar outra vez" aoTocar={recarregar} />;
  if (!atual) return null;

  if (escolhida) {
    const cancelar = () => {
      setEscolhida(null);
      void escolhida.copia.fechar();
    };
    return (
      <Ecra
        titulo="Repor esta cópia?"
        rodape={
          <View style={estilos.lado}>
            <Botao texto="Cancelar" secundario estilo={{ flex: 1 }} desativado={ocupado} aoTocar={cancelar} />
            <Botao
              texto="Substituir"
              estilo={{ flex: 1 }}
              desativado={ocupado}
              aoTocar={() =>
                fazer('Não repus a cópia', async () => {
                  await repor(bd, escolhida);
                  setEscolhida(null);
                  dadosMudaram();
                  Alert.alert('Cópia reposta', 'O que tinhas antes ficou guardado, caso queiras voltar atrás.');
                })
              }
            />
          </View>
        }
      >
        <Texto>Os dados que tens agora são trocados pelos da cópia. Antes disso, a app guarda o estado atual.</Texto>
        <Comparacao agora={atual} copia={escolhida.resumo} />
      </Ecra>
    );
  }

  if (aLerQr) {
    return (
      <LeitorQr
        titulo="Repor do computador"
        aFazer="A receber a cópia…"
        aoLer={async (qr) => {
          setEscolhida(await lerCopia(await pedirCopia(await emparelhar(qr))));
          setALerQr(false);
        }}
        aoVoltar={() => setALerQr(false)}
      />
    );
  }

  return (
    <Ecra titulo="Cópias de segurança" rodape={<Botao texto="Voltar" secundario aoTocar={() => router.back()} />}>
      <Texto forte>Guardar num ficheiro</Texto>
      <Texto suave>
        Escolhe o Google Drive no menu que aparece. O ficheiro leva tudo: cada nota e moeda, as dívidas e o histórico. Não
        vai cifrado.
      </Texto>
      <Botao texto="Guardar cópia" desativado={ocupado} aoTocar={() => fazer('Não guardei a cópia', () => partilharCopia(bd))} />

      <Texto forte style={estilos.seccao}>
        Repor
      </Texto>
      <Texto suave>Vês o que muda antes de confirmar.</Texto>
      <Botao
        texto="Escolher cópia"
        secundario
        desativado={ocupado}
        aoTocar={() => fazer('Não abri a cópia', async () => setEscolhida(await escolherCopia()))}
      />
      <Botao texto="Repor do computador" secundario desativado={ocupado} aoTocar={reporDoComputador} />
      {anterior && (
        <Botao
          texto="Voltar ao que tinha antes de repor"
          secundario
          desativado={ocupado}
          aoTocar={() => fazer('Não abri a cópia', async () => setEscolhida(await lerCopia(await anterior.bytes())))}
        />
      )}

      <Texto forte style={estilos.seccao}>
        Cópia automática
      </Texto>
      <Texto suave>
        O Android guarda os dados cifrados na tua conta Google, em regra uma vez por dia, com Wi-Fi e o telemóvel parado.
        Precisa de bloqueio de ecrã e da cópia de segurança ligada nas definições do telemóvel. É reposta ao instalares a app
        num telemóvel novo.
      </Texto>
    </Ecra>
  );
}

function Comparacao({ agora, copia }: { agora: ResumoDados; copia: ResumoDados }) {
  const escondidos = use(Escondidos);
  const linhas: [nome: string, valor: (r: ResumoDados) => string, quantas?: boolean][] = [
    ['Na carteira', (r) => formatarEuros(r.carteira.total)],
    ['Contas', (r) => r.contas.map((c) => `${c.nome} ${formatarEuros(c.saldo)}`).join(' · ')],
    ['Notas', (r) => String(r.carteira.notas.quantidade), true],
    ['Moedas', (r) => String(r.carteira.moedas.quantidade), true],
    ['Devem-me', (r) => formatarEuros(r.dividas.devem_me)],
    ['Eu devo', (r) => formatarEuros(r.dividas.eu_devo)],
    ['Ações gravadas', (r) => String(r.acoes)],
    ['Última ação', (r) => (r.ultimaData === null ? 'nenhuma' : formatarDataHora(r.ultimaData))],
  ];
  return (
    <View style={{ gap: 14, marginTop: 8 }}>
      {linhas.map(([nome, valor, quantas]) => {
        // Compara antes de tapar, senão pareciam sempre iguais.
        const muda = valor(agora) !== valor(copia);
        const mostrar = (r: ResumoDados) => (quantas && escondidos ? '•' : valor(r));
        return (
          <View key={nome} style={{ gap: 2 }}>
            <Texto tamanho="pequeno" suave>
              {nome}
            </Texto>
            <Texto forte={muda}>{muda ? `${mostrar(agora)}  →  ${mostrar(copia)}` : `${mostrar(agora)} (igual)`}</Texto>
          </View>
        );
      })}
    </View>
  );
}

const estilos = StyleSheet.create({
  lado: { flexDirection: 'row', gap: 12 },
  seccao: { marginTop: 20 },
});
