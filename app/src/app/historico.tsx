import { useRouter } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, SectionList, StyleSheet, View } from 'react-native';
import {
  diaDe,
  filtrarHistorico,
  formatarData,
  formatarDiferenca,
  formatarEuros,
  formatarHora,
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
import { Texto } from '../componentes/Texto';
import { useCores } from '../tema';

const TIPOS: { id: FiltroTipo; nome: string }[] = [
  { id: 'tudo', nome: 'Tudo' },
  { id: 'gasto', nome: 'Gastei' },
  { id: 'recebimento', nome: 'Recebi' },
  { id: 'divida', nome: 'Dívidas' },
  { id: 'recontagem', nome: 'Recontagens' },
];

async function lerEcra(bd: Bd) {
  const [itens, pessoas] = await Promise.all([lerHistorico(bd), lerPessoas(bd)]);
  return { itens, pessoas };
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
  const [texto, setTexto] = useState('');
  const [tipo, setTipo] = useState<FiltroTipo>('tudo');
  const [pessoaId, setPessoaId] = useState<number | null>(null);
  const seccoes = useMemo(
    () => porDia(filtrarHistorico(dados?.itens ?? [], { texto, tipo, pessoaId })),
    [dados, texto, tipo, pessoaId],
  );

  if (erro) return <Aviso titulo="Não consegui ler o histórico" texto={erro} acao="Tentar outra vez" aoTocar={recarregar} />;
  if (!dados) return null;

  return (
    <Ecra titulo="Histórico" rolar={false} rodape={<Botao texto="Voltar" secundario aoTocar={() => router.back()} />}>
      <View style={{ paddingHorizontal: 20, paddingBottom: 8 }}>
        <Campo nome="Procurar" value={texto} onChangeText={setTexto} placeholder="café, Pai, 3,40…" autoCorrect={false} />
      </View>
      <Fila>
        {TIPOS.map((t) => (
          <Etiqueta key={t.id} nome={t.nome} escolhida={t.id === tipo} aoTocar={() => setTipo(t.id)} />
        ))}
      </Fila>
      {dados.pessoas.length > 0 && (
        <Fila>
          {dados.pessoas.map((p) => (
            <Etiqueta
              key={p.id}
              nome={p.nome}
              escolhida={p.id === pessoaId}
              aoTocar={() => setPessoaId(p.id === pessoaId ? null : p.id)}
            />
          ))}
        </Fila>
      )}
      <SectionList
        sections={seccoes}
        keyExtractor={(item) => String(item.id)}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 20 }}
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
    item.descricao,
    !!divida?.juros && `juros ${formatarEuros(divida.juros)}`,
    divida && carteira !== null && `carteira ${formatarDiferenca(carteira)}`,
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
      <Texto forte>{divida ? formatarEuros(valorDoItem(item)) : formatarDiferenca(valorDoItem(item))}</Texto>
    </Pressable>
  );
}

function Fila({ children }: { children: ReactNode }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={{ flexGrow: 0, flexShrink: 0 }}
      contentContainerStyle={estilos.fila}
    >
      {children}
    </ScrollView>
  );
}

function Etiqueta({ nome, escolhida, aoTocar }: { nome: string; escolhida: boolean; aoTocar: () => void }) {
  const cores = useCores();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: escolhida }}
      onPress={aoTocar}
      style={[estilos.etiqueta, { backgroundColor: escolhida ? cores.principal : cores.botao }]}
    >
      <Texto forte={escolhida} style={{ color: escolhida ? cores.sobrePrincipal : cores.texto }}>
        {nome}
      </Texto>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 6 },
  fila: { gap: 8, paddingHorizontal: 20, paddingBottom: 8 },
  etiqueta: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 18, borderRadius: 24 },
});
