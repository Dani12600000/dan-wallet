import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { formatarEuros, lerPessoa, saldo, type Bd } from 'nucleo';
import { useDados } from '../../bd/contexto';
import { Aviso } from '../../componentes/Aviso';
import { Botao } from '../../componentes/Botao';
import { Ecra } from '../../componentes/Ecra';
import { LinhaDivida } from '../../componentes/LinhaDivida';
import { LinhaRegisto } from '../../componentes/LinhaRegisto';
import { EtiquetaSentido, SENTIDOS } from '../../componentes/Sentido';
import { Texto } from '../../componentes/Texto';

export default function EcraPessoa() {
  const router = useRouter();
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const { dados: pessoa, erro, recarregar } = useDados(useCallback((b: Bd) => lerPessoa(b, id), [id]));

  if (erro) return <Aviso titulo="Não consegui ler a pessoa" texto={erro} acao="Tentar outra vez" aoTocar={recarregar} />;
  if (pessoa === undefined) return null;
  if (!pessoa) return <Aviso titulo="Esta pessoa já não tem dívidas" texto="A última foi desfeita." acao="Voltar" aoTocar={() => router.back()} />;

  const final = saldo(pessoa.dividas);
  const abertas = pessoa.dividas.filter((d) => d.falta > 0);
  const pagas = pessoa.dividas.filter((d) => d.falta === 0);
  return (
    <Ecra
      titulo={pessoa.nome}
      rodape={
        <View style={estilos.lado}>
          <Botao texto="Voltar" secundario estilo={{ flex: 1 }} aoTocar={() => router.back()} />
          <Botao
            texto="Nova dívida"
            estilo={{ flex: 1 }}
            aoTocar={() => router.push({ pathname: '/nova-divida', params: { pessoa: pessoa.nome } })}
          />
        </View>
      }
    >
      <View style={{ paddingVertical: 12, gap: 4 }}>
        {final === 0 ? <Texto suave>Contas certas</Texto> : <EtiquetaSentido sentido={final > 0 ? 'devem_me' : 'eu_devo'} pessoa forte />}
        <Texto tamanho="enorme" forte adjustsFontSizeToFit numberOfLines={1}>
          {formatarEuros(Math.abs(final))}
        </Texto>
      </View>
      <Botao
        texto="Enviar imagem"
        secundario
        aoTocar={() => router.push({ pathname: '/imagem', params: { pessoa: id } })}
      />
      {abertas.length > 0 && <Texto forte>Por pagar</Texto>}
      {abertas.map((d) => (
        <LinhaDivida key={d.id} divida={d} titulo="descricao" />
      ))}
      {pagas.length > 0 && <Texto forte>Pagas</Texto>}
      {pagas.map((d) => (
        <LinhaDivida key={d.id} divida={d} titulo="descricao" />
      ))}
      <Texto forte style={{ marginTop: 12 }}>
        Histórico
      </Texto>
      {pessoa.registos.map((r) => (
        <LinhaRegisto key={r.id} registo={r} nota={SENTIDOS[r.sentido].pessoa.toLowerCase()} />
      ))}
    </Ecra>
  );
}

const estilos = StyleSheet.create({ lado: { flexDirection: 'row', gap: 12 } });
