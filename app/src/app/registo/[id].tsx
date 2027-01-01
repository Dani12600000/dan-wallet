import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, View } from 'react-native';
import {
  DENOMINACOES,
  ErroExcesso,
  NOTA_500,
  apagarRegisto,
  diaDe,
  direcaoDoItem,
  editarRegisto,
  formatarData,
  formatarDataHora,
  formatarDia,
  formatarEuros,
  jurosAoAlterar,
  lerDetalhe,
  lerDia,
  lerJuros,
  mudarDia,
  tituloDoItem,
  total,
  valorDoItem,
  type Bd,
  type DetalheRegisto,
} from 'nucleo';
import { useBd, useDados, useGravar } from '../../bd/contexto';
import { Aviso } from '../../componentes/Aviso';
import { Botao } from '../../componentes/Botao';
import { Campo } from '../../componentes/Campo';
import { CampoData } from '../../componentes/CampoData';
import { CampoValor, paraEscrever, valorDe } from '../../componentes/CampoValor';
import { Ecra } from '../../componentes/Ecra';
import { EscolherCategoria } from '../../componentes/EscolherCategoria';
import { EscolherConta, useConta } from '../../componentes/EscolherConta';
import { LinhaContagem } from '../../componentes/LinhaContagem';
import { Opcao } from '../../componentes/Opcao';
import { SoComValores } from '../../componentes/SoComValores';
import { Texto } from '../../componentes/Texto';
import { ListaTroca, resumoDaTroca, useTroca } from '../../componentes/Troca';

/** Ver, alterar ou apagar um registo do histórico. */
export default function Registo() {
  const router = useRouter();
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const { dados, erro, recarregar } = useDados(useCallback((bd: Bd) => lerDetalhe(bd, id), [id]));

  if (erro) return <Aviso titulo="Não consegui ler o registo" texto={erro} acao="Tentar outra vez" aoTocar={recarregar} />;
  if (dados === undefined) return null;
  if (!dados) return <Aviso titulo="Este registo já não existe" texto="Foi apagado." acao="Voltar" aoTocar={() => router.back()} />;
  return (
    <SoComValores>
      <Formulario registo={dados} />
    </SoComValores>
  );
}

function Formulario({ registo }: { registo: DetalheRegisto }) {
  const router = useRouter();
  const { bd, dadosMudaram } = useBd();
  const { aGravar, gravar } = useGravar();
  const { gravar: apagar } = useGravar('Não apaguei');
  const { dados: regra = null } = useDados(lerJuros);
  const { tipo, divida, transferencia } = registo;
  const recontagem = tipo === 'recontagem';
  const nova = tipo === 'divida_nova';
  const valorGravado = divida?.valor ?? transferencia?.valor ?? Math.abs(registo.carteira ?? 0);
  const { contas, conta, mudar: mudarConta } = useConta(registo.conta);
  const { contas: destinos, conta: para, mudar: mudarPara } = useConta(transferencia?.para);

  const [texto, setTexto] = useState(paraEscrever(valorGravado));
  const [descricao, setDescricao] = useState((nova ? divida?.descricao : registo.descricao) ?? '');
  const [data, setData] = useState(formatarData(registo.data));
  const [limite, setLimite] = useState(registo.dataLimite ? formatarDia(registo.dataLimite) : '');
  const [comJuros, setComJuros] = useState(!!divida?.juros);
  const [mexe, setMexe] = useState(!divida || registo.troca !== null);
  const [contagem, setContagem] = useState(registo.contagem ?? {});
  const [categoria, setCategoria] = useState(registo.categoria);

  const agora = Date.now();
  const hoje = diaDe(agora);
  const dia = lerDia(data, hoje, true);
  const dataCerta = dia !== null && dia <= hoje;
  const dataLimite = limite ? lerDia(limite, hoje) : null;
  const limiteInvalido = limite !== '' && !dataLimite;
  const valor = valorDe(texto);
  const juros = comJuros && valor !== null ? jurosAoAlterar(valor, divida, regra) : 0;

  const [registada] = useState({
    carteira: registo.carteiraAntes,
    corrigida: registo.troca && { valor: valorGravado, troca: registo.troca },
  });
  const usaNotas = mexe && !recontagem && !transferencia;
  const estado = useTroca(direcaoDoItem(registo), usaNotas ? valor : null, registada);
  const notasCertas = !usaNotas || (estado.pronta && estado.problema === null);
  const pronta = dataCerta && !limiteInvalido && (recontagem || valor !== null) && notasCertas && (!transferencia || conta !== para);

  const gravarTudo = (excessoComoDivida: boolean) =>
    gravar(async () => {
      if (!dia) return;
      try {
        await editarRegisto(
          bd,
          registo.id,
          {
            data: mudarDia(registo.data, dia, agora),
            descricao,
            categoria,
            valor: valor ?? undefined,
            juros,
            dataLimite,
            troca: usaNotas ? estado.troca : null,
            contagem,
            conta,
            para,
            excessoComoDivida,
          },
          Date.now(),
        );
        dadosMudaram();
        router.back();
      } catch (e) {
        if (!(e instanceof ErroExcesso)) throw e;
        Alert.alert('Pagamento a mais', `${e.message}\n\nQueres registar o que há a mais como dívida ao contrário?`, [
          { text: 'Corrigir valor', style: 'cancel' },
          { text: 'Sim, registar', onPress: () => gravarTudo(true) },
        ]);
      }
    });

  const confirmarApagar = () => {
    const outros = registo.levaConsigo;
    const aviso =
      outros > 0
        ? `Apaga a dívida toda, com ${outros === 1 ? 'mais 1 registo' : `mais ${outros} registos`}, e o que mexeram na carteira.`
        : transferencia
          ? 'O dinheiro volta à conta de onde saiu.'
          : 'O que mexeu na carteira ou na dívida deixa de contar.';
    Alert.alert('Apagar este registo?', `${tituloDoItem(registo)}: ${formatarEuros(valorDoItem(registo))}\n\n${aviso} Não dá para desfazer.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Apagar',
        style: 'destructive',
        onPress: () =>
          apagar(async () => {
            await apagarRegisto(bd, registo.id);
            dadosMudaram();
            router.back();
          }),
      },
    ]);
  };

  return (
    <Ecra
      titulo={tituloDoItem(registo)}
      canto={<Botao texto="Cancelar" secundario aoTocar={() => router.back()} estilo={{ minHeight: 48 }} />}
      rodape={
        <>
          {usaNotas && estado.pronta && (
            <Texto suave style={{ textAlign: 'center' }}>
              {resumoDaTroca(estado)}
            </Texto>
          )}
          <Botao texto="Gravar alterações" desativado={!pronta || aGravar} aoTocar={() => gravarTudo(false)} />
        </>
      }
    >
      <Texto tamanho="pequeno" suave>
        {formatarDataHora(registo.data)}
        {registo.alteradaEm !== null && ` · alterado em ${formatarDataHora(registo.alteradaEm)}`}
      </Texto>
      {!recontagem && <CampoValor texto={texto} aoMudar={setTexto} semFoco />}
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Campo nome={divida && !nova ? 'Motivo' : 'Descrição'} value={descricao} onChangeText={setDescricao} />
        </View>
        <View style={{ width: 150 }}>
          <CampoData nome="Data" texto={data} aoMudar={setData} invalida={!dataCerta} />
        </View>
      </View>
      {tipo === 'gasto' && <EscolherCategoria categoria={categoria} aoMudar={setCategoria} />}
      {nova && <CampoData nome="Data-limite (opcional)" texto={limite} aoMudar={setLimite} invalida={limiteInvalido} />}
      {divida && tipo !== 'divida_pagamento' && (regra || divida.juros > 0) && (
        <Opcao texto={juros > 0 ? `Com juros: +${formatarEuros(juros)}` : 'Com juros'} ligada={comJuros} aoMudar={setComJuros} />
      )}
      {divida && <Opcao texto="Mexeu na minha carteira" ligada={mexe} aoMudar={setMexe} />}
      {transferencia && (
        <>
          <EscolherConta nome="De" contas={contas} conta={conta} aoMudar={mudarConta} />
          <EscolherConta nome="Para" contas={destinos} conta={para} aoMudar={mudarPara} />
          {conta === para && <Texto suave>Escolhe duas contas diferentes.</Texto>}
        </>
      )}
      {(usaNotas || (recontagem && !!registo.carteira)) && (
        <EscolherConta nome={recontagem ? 'De que conta é a diferença' : 'Conta'} contas={contas} conta={conta} aoMudar={mudarConta} />
      )}
      {usaNotas && <ListaTroca estado={estado} />}
      {recontagem && (
        <>
          <Texto forte>Contaste {formatarEuros(total(contagem))}</Texto>
          {DENOMINACOES.filter((d) => d !== NOTA_500 || estado.dados?.mostrar500 || contagem[d]).map((d) => (
            <LinhaContagem
              key={d}
              denominacao={d}
              quantidade={contagem[d] ?? 0}
              aoMudar={(quantidade) => setContagem((atual) => ({ ...atual, [d]: quantidade }))}
            />
          ))}
        </>
      )}
      <Botao texto="Apagar registo" perigo aoTocar={confirmarApagar} estilo={{ marginTop: 20 }} />
    </Ecra>
  );
}
