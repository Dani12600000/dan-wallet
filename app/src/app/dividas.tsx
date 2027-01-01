import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { formatarEuros, lerDividas, type Divida, type Sentido } from 'nucleo';
import { useDados } from '../bd/contexto';
import { Aviso } from '../componentes/Aviso';
import { Botao } from '../componentes/Botao';
import { Ecra } from '../componentes/Ecra';
import { LinhaDivida } from '../componentes/LinhaDivida';
import { SENTIDOS } from '../componentes/Sentido';
import { Texto } from '../componentes/Texto';
import { useCores } from '../tema';

type Vista = Sentido | 'pagas';

const VISTAS: { id: Vista; titulo: string; vazia: string }[] = [
  { id: 'devem_me', titulo: `${SENTIDOS.devem_me.seta} Devem-me`, vazia: 'Ninguém te deve nada.' },
  { id: 'eu_devo', titulo: `${SENTIDOS.eu_devo.seta} Eu devo`, vazia: 'Não deves nada a ninguém.' },
  { id: 'pagas', titulo: 'Pagas', vazia: 'Ainda não há dívidas pagas.' },
];

const pertence = (d: Divida, vista: Vista) => (vista === 'pagas' ? d.falta === 0 : d.falta > 0 && d.sentido === vista);

export default function Dividas() {
  const router = useRouter();
  const cores = useCores();
  const { ver } = useLocalSearchParams<{ ver?: Vista }>();
  const [vista, setVista] = useState<Vista>(ver ?? 'devem_me');
  const { dados, erro, recarregar } = useDados(lerDividas);

  if (erro) return <Aviso titulo="Não consegui ler as dívidas" texto={erro} acao="Tentar outra vez" aoTocar={recarregar} />;
  if (!dados) return null;

  const visiveis = dados.filter((d) => pertence(d, vista));
  return (
    <Ecra
      titulo="Dívidas"
      canto={<Botao texto="Pessoas" secundario aoTocar={() => router.push('/pessoas')} estilo={{ minHeight: 48 }} />}
      rodape={
        <View style={estilos.lado}>
          <Botao texto="Voltar" secundario estilo={{ flex: 1 }} aoTocar={() => router.back()} />
          <Botao texto="Nova dívida" estilo={{ flex: 1 }} aoTocar={() => router.push('/nova-divida')} />
        </View>
      }
    >
      <View style={[estilos.vistas, { backgroundColor: cores.cartao }]}>
        {VISTAS.map(({ id, titulo }) => (
          <Pressable
            key={id}
            accessibilityRole="tab"
            accessibilityState={{ selected: id === vista }}
            onPress={() => setVista(id)}
            style={[estilos.vista, id === vista && { backgroundColor: cores.principal }]}
          >
            <Texto forte={id === vista} numberOfLines={1} adjustsFontSizeToFit style={id === vista && { color: cores.sobrePrincipal }}>
              {titulo}
            </Texto>
          </Pressable>
        ))}
      </View>
      {visiveis.length === 0 ? (
        <Texto suave style={{ textAlign: 'center', paddingVertical: 32 }}>
          {VISTAS.find((v) => v.id === vista)!.vazia}
        </Texto>
      ) : (
        <>
          {vista !== 'pagas' && (
            <Texto suave>Total: {formatarEuros(visiveis.reduce((soma, d) => soma + d.falta, 0))}</Texto>
          )}
          {visiveis.map((d) => (
            <LinhaDivida key={d.id} divida={d} titulo="pessoa" />
          ))}
        </>
      )}
    </Ecra>
  );
}

const estilos = StyleSheet.create({
  lado: { flexDirection: 'row', gap: 12 },
  vistas: { flexDirection: 'row', borderRadius: 16, padding: 4 },
  vista: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 12, paddingHorizontal: 6 },
});
