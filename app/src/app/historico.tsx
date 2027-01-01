import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, SectionList, StyleSheet, View } from 'react-native';
import {
  CONTA_INICIAL,
  categoriaDoItem,
  contaDoItem,
  diaDe,
  filtrarHistorico,
  formatarData,
  formatarDiferenca,
  formatarEuros,
  formatarHora,
  lerContas,
  lerHistorico,
  lerPessoas,
  tituloDoItem,
  valorDoItem,
  type Bd,
  type FiltroTipo,
  type ItemHistorico,
} from 'nucleo';
import { useDados } from '../bd/contexto';
import { Aviso } from '../componentes/Aviso';
import { Botao } from '../componentes/Botao';
import { Campo } from '../componentes/Campo';
import { Ecra } from '../componentes/Ecra';
import { Etiqueta, FilaEtiquetas } from '../componentes/Etiqueta';
import { Texto } from '../componentes/Texto';
import { useCores } from '../tema';

const TIPOS: { id: FiltroTipo; nome: string }[] = [
  { id: 'tudo', nome: 'Tudo' },
  { id: 'gasto', nome: 'Gastei' },
  { id: 'recebimento', nome: 'Recebi' },
  { id: 'divida', nome: 'Dívidas' },
  { id: 'recontagem', nome: 'Recontagens' },
  { id: 'transferencia', nome: 'Entre contas' },
];

async function lerEcra(bd: Bd) {
  const [itens, pessoas, contas] = await Promise.all([lerHistorico(bd), lerPessoas(bd), lerContas(bd)]);
  return { itens, pessoas, contas };
}

function porDia(itens: ItemHistorico[]) {
  const dias = new Map<string, { title: string; data: ItemHistorico[] }>();
  for (const item of itens) {
    const dia = diaDe(item.data);
    if (!dias.has(dia)) dias.set(dia, { title: formatarData(item.data), data: [] });
    dias.get(dia)!.data.push(item);
  }
  return [...dias.values()];
}

export default function Historico() {
  const router = useRouter();
  const cores = useCores();
  const { dados, erro, recarregar } = useDados(lerEcra);
  // Os gráficos abrem-no já com uma categoria procurada.
  const parametros = useLocalSearchParams<{ conta?: string; procurar?: string; tipo?: FiltroTipo }>();
  const [texto, setTexto] = useState(parametros.procurar ?? '');
  const [tipo, setTipo] = useState<FiltroTipo>(parametros.tipo ?? 'tudo');
  const [pessoaId, setPessoaId] = useState<number | null>(null);
  const [contaId, setContaId] = useState(Number(parametros.conta) || null);
  const seccoes = useMemo(
    () => porDia(filtrarHistorico(dados?.itens ?? [], { texto, tipo, pessoaId, contaId })),
    [dados, texto, tipo, pessoaId, contaId],
  );

  if (erro) return <Aviso titulo="Não consegui ler o histórico" texto={erro} acao="Tentar outra vez" aoTocar={recarregar} />;
  if (!dados) return null;

  return (
    <Ecra titulo="Histórico" rolar={false} rodape={<Botao texto="Voltar" secundario aoTocar={() => router.back()} />}>
      <View style={{ paddingHorizontal: 24, paddingTop: 8, paddingBottom: 8 }}>
        <Campo nome="Procurar" value={texto} onChangeText={setTexto} placeholder="café, Pai, 3,40…" autoCorrect={false} />
      </View>
      <FilaEtiquetas>
        {TIPOS.filter((t) => t.id !== 'transferencia' || dados.itens.some((i) => i.transferencia)).map((t) => (
          <Etiqueta key={t.id} nome={t.nome} escolhida={t.id === tipo} aoTocar={() => setTipo(t.id)} />
        ))}
      </FilaEtiquetas>
      {dados.contas.length > 1 && (
        <FilaEtiquetas>
          {dados.contas.map((c) => (
            <Etiqueta
              key={c.id}
              nome={c.nome}
              escolhida={c.id === contaId}
              aoTocar={() => setContaId(c.id === contaId ? null : c.id)}
            />
          ))}
        </FilaEtiquetas>
      )}
      {dados.pessoas.length > 0 && (
        <FilaEtiquetas>
          {dados.pessoas.map((p) => (
            <Etiqueta
              key={p.id}
              nome={p.nome}
              escolhida={p.id === pessoaId}
              aoTocar={() => setPessoaId(p.id === pessoaId ? null : p.id)}
            />
          ))}
        </FilaEtiquetas>
      )}
      <SectionList
        sections={seccoes}
        keyExtractor={(item) => String(item.id)}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 20 }}
        renderSectionHeader={({ section }) => (
          <Texto forte suave style={{ backgroundColor: cores.fundo, paddingTop: 14, paddingBottom: 6 }}>
            {section.title}
          </Texto>
        )}
        renderItem={({ item }) => <Linha item={item} />}
        ListEmptyComponent={
          <Texto suave style={{ textAlign: 'center', paddingVertical: 32 }}>
            {dados.itens.length === 0 ? 'Ainda não há nada gravado.' : 'Não encontrei nada.'}
          </Texto>
        }
      />
    </Ecra>
  );
}

function Linha({ item }: { item: ItemHistorico }) {
  const router = useRouter();
  const { divida, carteira } = item;
  const notas = [
    formatarHora(item.data),
    divida?.descricao,
    categoriaDoItem(item),
    item.descricao,
    !!divida?.juros && `juros ${formatarEuros(divida.juros)}`,
    divida && carteira !== null && `carteira ${formatarDiferenca(carteira)}`,
    item.conta.id !== CONTA_INICIAL && contaDoItem(item),
  ];
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/registo/[id]', params: { id: item.id } })}
      style={({ pressed }) => [estilos.linha, { opacity: pressed ? 0.6 : 1 }]}
    >
      <View style={{ flex: 1 }}>
        <Texto>{tituloDoItem(item)}</Texto>
        <Texto tamanho="pequeno" suave>
          {notas.filter(Boolean).join(' · ')}
        </Texto>
      </View>
      <Texto forte>{divida || item.transferencia ? formatarEuros(valorDoItem(item)) : formatarDiferenca(valorDoItem(item))}</Texto>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 6 },
});
