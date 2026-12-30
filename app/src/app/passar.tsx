import { useLocalSearchParams, useRouter } from 'expo-router';
import { use, useState } from 'react';
import { formatarEuros, lerContas, proporPassagem, transferir } from 'nucleo';
import { useBd, useDados, useGravar } from '../bd/contexto';
import { Botao } from '../componentes/Botao';
import { Campo } from '../componentes/Campo';
import { CampoValor, paraEscrever, valorDe } from '../componentes/CampoValor';
import { Ecra } from '../componentes/Ecra';
import { EscolherConta } from '../componentes/EscolherConta';
import { Escondidos } from '../escondidos';

/** Passar dinheiro de uma conta para outra. As notas e moedas ficam na mesma. */
export default function Passar() {
  const router = useRouter();
  const parametros = useLocalSearchParams<{ de?: string }>();
  const { bd, avisarGravada } = useBd();
  const { aGravar, gravar } = useGravar();
  const escondidos = use(Escondidos);
  const { dados: contas } = useDados(lerContas);
  const [escolhaDe, setDe] = useState<number | null>(null);
  const [escolhaPara, setPara] = useState<number | null>(null);
  const [texto, setTexto] = useState('');
  const [descricao, setDescricao] = useState('');
  if (!contas) return null;

  const { de, para } = proporPassagem(contas, { pedida: Number(parametros.de), de: escolhaDe, para: escolhaPara });
  const outras = contas.filter((c) => c.id !== de);
  const origem = contas.find((c) => c.id === de);
  const valor = valorDe(texto);

  const passar = () =>
    gravar(async () => {
      if (!valor || !para) return;
      const { acaoId } = await transferir(bd, { de, para, valor, descricao }, Date.now());
      avisarGravada(`Passaste ${formatarEuros(valor)} para ${contas.find((c) => c.id === para)!.nome}`, acaoId);
      router.back();
    });

  return (
    <Ecra
      titulo="Passar dinheiro"
      canto={<Botao texto="Cancelar" secundario aoTocar={() => router.back()} estilo={{ minHeight: 48 }} />}
      rodape={
        <Botao texto={valor ? `Passar ${formatarEuros(valor)}` : 'Passar'} desativado={!valor || !para || aGravar} aoTocar={passar} />
      }
    >
      <EscolherConta nome="De" contas={contas} conta={de} aoMudar={setDe} />
      <EscolherConta nome="Para" contas={outras} conta={para} aoMudar={setPara} soUma />
      <CampoValor texto={texto} aoMudar={setTexto} />
      {!escondidos && origem && origem.saldo > 0 && (
        <Botao texto={`Tudo: ${formatarEuros(origem.saldo)}`} secundario aoTocar={() => setTexto(paraEscrever(origem.saldo))} />
      )}
      <Campo nome="Descrição (opcional)" value={descricao} onChangeText={setDescricao} />
    </Ecra>
  );
}
