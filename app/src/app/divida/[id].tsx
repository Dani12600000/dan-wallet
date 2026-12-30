import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { direcaoAoPagar, formatarEuros, lerDivida, lerRegistos, registarPagamento, type Bd, type Troca } from 'nucleo';
import { useBd, useDados, useGravar, useMexeCarteira } from '../../bd/contexto';
import { Aviso } from '../../componentes/Aviso';
import { Botao } from '../../componentes/Botao';
import { Ecra } from '../../componentes/Ecra';
import { EcraNotas } from '../../componentes/EcraNotas';
import { Prazo } from '../../componentes/LinhaDivida';
import { LinhaRegisto } from '../../componentes/LinhaRegisto';
import { Opcao } from '../../componentes/Opcao';
import { EtiquetaSentido } from '../../componentes/Sentido';
import { Texto } from '../../componentes/Texto';

export default function EcraDivida() {
  const router = useRouter();
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const { bd, avisarGravada } = useBd();
  const { aGravar, gravar } = useGravar();
  const { mexe, mudar: mudarMexe } = useMexeCarteira();
  const [aEscolher, setAEscolher] = useState(false);
  const { dados, erro, recarregar } = useDados(
    useCallback(async (b: Bd) => ({ divida: await lerDivida(b, id), registos: await lerRegistos(b, id) }), [id]),
  );

  if (erro) return <Aviso titulo="Não consegui ler a dívida" texto={erro} acao="Tentar outra vez" aoTocar={recarregar} />;
  if (!dados) return null;
  const { divida, registos } = dados;
  // Acontece ao desfazer a criação da própria dívida.
  if (!divida) return <Aviso titulo="Esta dívida já não existe" texto="Foi apagada." acao="Voltar" aoTocar={() => router.back()} />;

  const paga = divida.falta === 0;
  const pagou = divida.sentido === 'devem_me' ? 'Pagou' : 'Paguei';
  const escrever = (tipo: 'extra' | 'pagamento') => router.push({ pathname: '/valor', params: { id, tipo } });
  const pagarTudo = (troca?: Troca, conta?: number) =>
    gravar(async () => {
      const { acaoId } = await registarPagamento(bd, id, divida.falta, { troca, conta }, Date.now());
      setAEscolher(false);
      avisarGravada(`Pago: ${formatarEuros(divida.falta)}`, acaoId);
    });

  if (aEscolher && !paga) {
    return (
      <EcraNotas
        direcao={direcaoAoPagar(divida.sentido)}
        valor={divida.falta}
        nota={`${divida.pessoa} · ${pagou.toLowerCase()} tudo`}
        aGravar={aGravar}
        aoGravar={pagarTudo}
        aoRecuar={() => setAEscolher(false)}
      />
    );
  }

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
          {!paga && <Opcao texto="Mexeu na minha carteira" ligada={mexe} aoMudar={mudarMexe} />}
          {!paga && (
            <Botao
              texto={`${pagou} tudo (${formatarEuros(divida.falta)})`}
              desativado={aGravar}
              aoTocar={() => (mexe ? setAEscolher(true) : pagarTudo())}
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
      <Botao
        texto="Enviar imagem"
        secundario
        aoTocar={() => router.push({ pathname: '/imagem', params: { divida: id } })}
      />
      {registos.map((r) => (
        <LinhaRegisto key={r.id} registo={r} />
      ))}
    </Ecra>
  );
}

const estilos = StyleSheet.create({ lado: { flexDirection: 'row', gap: 12 } });
