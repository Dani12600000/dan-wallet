import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  calcularJuros,
  chaveDoNome,
  criarDivida,
  diaDe,
  direcaoAoEmprestar,
  formatarEuros,
  lerDia,
  lerPessoas,
  limparNome,
  type Sentido,
  type Troca,
} from 'nucleo';
import { useBd, useDados, useGravar, useMexeCarteira } from '../bd/contexto';
import { Botao } from '../componentes/Botao';
import { Campo } from '../componentes/Campo';
import { CampoValor, valorDe } from '../componentes/CampoValor';
import { Ecra } from '../componentes/Ecra';
import { EcraNotas } from '../componentes/EcraNotas';
import { Opcao } from '../componentes/Opcao';
import { SENTIDOS } from '../componentes/Sentido';
import { Texto } from '../componentes/Texto';
import { useCores } from '../tema';

const SUGESTOES = 6;

/** "3112" → "31/12", para se escrever a data só com o teclado numérico. */
function comBarras(texto: string): string {
  const d = texto.replace(/\D/g, '').slice(0, 8);
  return [d.slice(0, 2), d.slice(2, 4), d.slice(4)].filter(Boolean).join('/');
}

export default function NovaDivida() {
  const router = useRouter();
  const parametros = useLocalSearchParams<{ pessoa?: string }>();
  const { bd, avisarGravada } = useBd();
  const { aGravar, gravar } = useGravar();
  const { dados: pessoas = [] } = useDados(lerPessoas);

  const [valor, setValor] = useState('');
  const [pessoa, setPessoa] = useState(parametros.pessoa ?? '');
  const [maisOpcoes, setMaisOpcoes] = useState(false);
  const [descricao, setDescricao] = useState('');
  const [limite, setLimite] = useState('');
  const [comJuros, setComJuros] = useState(false);
  const { mexe, mudar: mudarMexe } = useMexeCarteira();
  /** Preenchido enquanto se escolhem as notas e moedas. */
  const [aEscolher, setAEscolher] = useState<Sentido | null>(null);

  const centimos = valorDe(valor);
  const juros = comJuros && centimos !== null ? calcularJuros(centimos) : 0;
  const fica = (centimos ?? 0) + juros;
  const nome = limparNome(pessoa);
  const dataLimite = limite ? lerDia(limite, diaDe(Date.now())) : null;
  const limiteInvalido = limite !== '' && !dataLimite;
  const pronta = centimos !== null && nome !== '' && !limiteInvalido;

  const chave = chaveDoNome(pessoa);
  const escolhida = pessoas.some((p) => chaveDoNome(p.nome) === chave);
  const sugestoes = pessoas.filter((p) => escolhida || chaveDoNome(p.nome).includes(chave)).slice(0, SUGESTOES);

  const gravarComo = (sentido: Sentido, troca?: Troca) =>
    gravar(async () => {
      if (!centimos) return;
      const { acaoId } = await criarDivida(
        bd,
        { pessoa: nome, sentido, valor: centimos, descricao, dataLimite: dataLimite ?? undefined, juros, troca },
        Date.now(),
      );
      avisarGravada(
        sentido === 'devem_me' ? `${nome} deve-te ${formatarEuros(fica)}` : `Deves ${formatarEuros(fica)} a ${nome}`,
        acaoId,
      );
      router.back();
    });

  const botao = (sentido: Sentido) => (
    <Botao
      texto={`${SENTIDOS[sentido].seta} ${SENTIDOS[sentido].pessoa}`}
      estilo={{ flex: 1 }}
      desativado={!pronta || aGravar}
      aoTocar={() => (mexe ? setAEscolher(sentido) : gravarComo(sentido))}
    />
  );

  if (aEscolher && centimos !== null) {
    return (
      <EcraNotas
        direcao={direcaoAoEmprestar(aEscolher)}
        valor={centimos}
        nota={`${nome} · dívida de ${formatarEuros(fica)}`}
        aGravar={aGravar}
        aoGravar={(troca) => gravarComo(aEscolher, troca)}
        aoRecuar={() => setAEscolher(null)}
      />
    );
  }

  return (
    <Ecra
      titulo="Nova dívida"
      canto={<Botao texto="Cancelar" secundario aoTocar={() => router.back()} estilo={{ minHeight: 48 }} />}
      rodape={
        <>
          <View style={estilos.opcoes}>
            <Opcao texto="Com juros" ligada={comJuros} aoMudar={setComJuros} />
            <Opcao texto="Mexeu na carteira" ligada={mexe} aoMudar={mudarMexe} />
          </View>
          <Texto tamanho="pequeno" suave style={{ textAlign: 'center' }}>
            {juros > 0 && `${formatarEuros(fica - juros)} + ${formatarEuros(juros)} de juros. `}
            {pronta ? `Gravar ${formatarEuros(fica)} · ${nome}` : 'Escreve o valor e a pessoa'}
          </Texto>
          <View style={estilos.lado}>
            {botao('devem_me')}
            {botao('eu_devo')}
          </View>
        </>
      }
    >
      <CampoValor texto={valor} aoMudar={setValor} />
      {sugestoes.length > 0 && (
        <View style={estilos.sugestoes}>
          {sugestoes.map((p) => (
            <Sugestao key={p.id} nome={p.nome} escolhida={chaveDoNome(p.nome) === chave} aoTocar={() => setPessoa(p.nome)} />
          ))}
        </View>
      )}
      <Campo
        nome="Pessoa"
        value={pessoa}
        onChangeText={setPessoa}
        placeholder="Nome"
        autoCapitalize="words"
        autoCorrect={false}
      />
      {maisOpcoes ? (
        // Lado a lado: uma por baixo da outra, a data ficava tapada pelo teclado.
        <View style={estilos.lado}>
          <View style={{ flex: 1 }}>
            <Campo nome="Descrição" value={descricao} onChangeText={setDescricao} autoFocus />
          </View>
          <View style={{ width: 150 }}>
            <Campo
              nome="Data-limite"
              value={limite}
              onChangeText={(texto) => setLimite(comBarras(texto))}
              keyboardType="number-pad"
              placeholder="dia/mês"
              erro={limiteInvalido ? 'Ex.: 31/12' : null}
            />
          </View>
        </View>
      ) : (
        <Botao texto="Juntar descrição ou data-limite" secundario aoTocar={() => setMaisOpcoes(true)} />
      )}
    </Ecra>
  );
}

function Sugestao({ nome, escolhida, aoTocar }: { nome: string; escolhida: boolean; aoTocar: () => void }) {
  const cores = useCores();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: escolhida }}
      onPress={aoTocar}
      style={[estilos.sugestao, { backgroundColor: escolhida ? cores.principal : cores.botao }]}
    >
      <Texto forte={escolhida} style={{ color: escolhida ? cores.sobrePrincipal : cores.texto }}>
        {nome}
      </Texto>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  lado: { flexDirection: 'row', gap: 12 },
  opcoes: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginVertical: -4 },
  sugestoes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sugestao: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 18, borderRadius: 24 },
});
