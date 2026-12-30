import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { formatarEuros, lerDivida, lerRegistos, registarPagamento, type Bd } from 'nucleo';
import { useBd, useDados, useGravar } from '../../bd/contexto';
import { Aviso } from '../../componentes/Aviso';
import { Botao } from '../../componentes/Botao';
import { Ecra } from '../../componentes/Ecra';
import { Prazo } from '../../componentes/LinhaDivida';
import { LinhaRegisto } from '../../componentes/LinhaRegisto';
import { EtiquetaSentido } from '../../componentes/Sentido';
import { Texto } from '../../componentes/Texto';

export default function EcraDivida() {
  const router = useRouter();
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const { bd, avisarGravada } = useBd();
  const { aGravar, gravar } = useGravar();
  const { dados, erro, recarregar } = useDados(
    useCallback(async (b: Bd) => ({ divida: await lerDivida(b, id), registos: await lerRegistos(b, id) }), [id]),
  );

  if (erro) return <Aviso titulo="Não consegui ler a dívida" texto={erro} acao="Tentar outra vez" aoTocar={recarregar} />;
  if (!dados) return null;
  const { divida, registos } = dados;
  // Acontece ao desfazer a criação da própria dívida.
  if (!divida) return <Aviso titulo="Esta dívida já não existe" texto="Foi desfeita." acao="Voltar" aoTocar={() => router.back()} />;

  const paga = divida.falta === 0;
  const pagou = divida.sentido === 'devem_me' ? 'Pagou' : 'Paguei';
  const escrever = (tipo: 'extra' | 'pagamento') => router.push({ pathname: '/valor', params: { id, tipo } });
  const pagarTudo = () =>
    gravar(async () => {
      const { acaoId } = await registarPagamento(bd, id, divida.falta, {}, Date.now());
      avisarGravada(`Pago: ${formatarEuros(divida.falta)}`, acaoId);
    });

  return (
    <Ecra
      titulo={divida.pessoa}
      canto={
        <Botao
          texto="Ver pessoa"
          secundario
          aoTocar={() => router.push({ pathname: '/pessoa/[id]', params: { id: divida.pessoaId } })}
          estilo={{ minHeight: 48 }}
        />
      }
      rodape={
        <>
          {!paga && (
            <Botao
              texto={`${pagou} tudo (${formatarEuros(divida.falta)})`}
              desativado={aGravar}
              aoTocar={pagarTudo}
            />
          )}
          <View style={estilos.lado}>
            <Botao texto="Acrescentar valor" secundario estilo={{ flex: 1 }} aoTocar={() => escrever('extra')} />
            {paga ? (
              <Botao texto="Voltar" secundario estilo={{ flex: 1 }} aoTocar={() => router.back()} />
            ) : (
              <Botao texto={`${pagou} parte`} secundario estilo={{ flex: 1 }} aoTocar={() => escrever('pagamento')} />
            )}
          </View>
        </>
      }
    >
      <View style={{ paddingVertical: 12, gap: 4 }}>
        <EtiquetaSentido sentido={divida.sentido} pessoa forte paga={paga} />
        <Texto tamanho="enorme" forte adjustsFontSizeToFit numberOfLines={1}>
          {paga ? 'Paga' : formatarEuros(divida.falta)}
        </Texto>
        {divida.descricao && <Texto>{divida.descricao}</Texto>}
        {!paga && <Prazo dataLimite={divida.dataLimite} />}
      </View>
      {registos.map((r) => (
        <LinhaRegisto key={r.id} registo={r} />
      ))}
    </Ecra>
  );
}

const estilos = StyleSheet.create({ lado: { flexDirection: 'row', gap: 12 } });
