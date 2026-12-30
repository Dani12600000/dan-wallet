import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { chaveDoNome, criarDivida, diaDe, formatarEuros, lerDia, lerPessoas, limparNome, type Sentido } from 'nucleo';
import { useBd, useDados, useGravar } from '../bd/contexto';
import { Botao } from '../componentes/Botao';
import { Campo } from '../componentes/Campo';
import { CampoValor, valorDe } from '../componentes/CampoValor';
import { Ecra } from '../componentes/Ecra';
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

  const centimos = valorDe(valor);
  const nome = limparNome(pessoa);
  const dataLimite = limite ? lerDia(limite, diaDe(Date.now())) : null;
  const limiteInvalido = limite !== '' && !dataLimite;
  const pronta = centimos !== null && nome !== '' && !limiteInvalido;

  const chave = chaveDoNome(pessoa);
  const escolhida = pessoas.some((p) => chaveDoNome(p.nome) === chave);
  const sugestoes = pessoas.filter((p) => escolhida || chaveDoNome(p.nome).includes(chave)).slice(0, SUGESTOES);

  const gravarComo = (sentido: Sentido) =>
    gravar(async () => {
      if (!centimos) return;
      const { acaoId } = await criarDivida(
        bd,
        { pessoa: nome, sentido, valor: centimos, descricao, dataLimite: dataLimite ?? undefined },
        Date.now(),
      );
      avisarGravada(
        sentido === 'devem_me' ? `${nome} deve-te ${formatarEuros(centimos)}` : `Deves ${formatarEuros(centimos)} a ${nome}`,
        acaoId,
      );
      router.back();
    });

  const botao = (sentido: Sentido) => (
    <Botao
      texto={`${SENTIDOS[sentido].seta} ${SENTIDOS[sentido].pessoa}`}
      estilo={{ flex: 1 }}
      desativado={!pronta || aGravar}
      aoTocar={() => gravarComo(sentido)}
    />
  );

  return (
    <Ecra
      titulo="Nova dívida"
      canto={<Botao texto="Cancelar" secundario aoTocar={() => router.back()} estilo={{ minHeight: 48 }} />}
      rodape={
        <>
          <Texto tamanho="pequeno" suave style={{ textAlign: 'center' }}>
            {pronta ? `Gravar ${formatarEuros(centimos)} · ${nome}` : 'Escreve o valor e a pessoa'}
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
  sugestoes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sugestao: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 18, borderRadius: 24 },
});
