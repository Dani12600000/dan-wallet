import { useRouter } from 'expo-router';
import { useState } from 'react';
import { TAXA_MAXIMA, calcularJuros, descreverRegra, formatarEuros, gravarJuros, lerEuros, lerJuros, type Bd, type RegraJuros } from 'nucleo';
import { useBd, useDados, useGravar } from '../bd/contexto';
import { Aviso } from '../componentes/Aviso';
import { Botao } from '../componentes/Botao';
import { Campo } from '../componentes/Campo';
import { paraEscrever } from '../componentes/CampoValor';
import { Ecra } from '../componentes/Ecra';
import { Texto } from '../componentes/Texto';

const EXEMPLOS = [5000, 20000];

const lerEcra = async (bd: Bd) => ({ regra: await lerJuros(bd) });

/** A regra dos juros das dívidas. Sem ela, a opção "Com juros" não aparece. */
export default function Juros() {
  const { dados, erro, recarregar } = useDados(lerEcra);
  if (erro) return <Aviso titulo="Não consegui ler os juros" texto={erro} acao="Tentar outra vez" aoTocar={recarregar} />;
  return dados ? <Formulario gravada={dados.regra} /> : null;
}

function Formulario({ gravada }: { gravada: RegraJuros | null }) {
  const router = useRouter();
  const { bd } = useBd();
  const { aGravar, gravar } = useGravar();
  // A percentagem também tem duas casas decimais, por isso lê-se e escreve-se como os euros.
  const [textoTaxa, setTextoTaxa] = useState(gravada?.taxa ? paraEscrever(gravada.taxa).replace(/,00$/, '') : '');
  const [textoMinimo, setTextoMinimo] = useState(gravada?.minimo ? paraEscrever(gravada.minimo) : '');

  const taxa = textoTaxa.trim() ? lerEuros(textoTaxa) : 0;
  const minimo = textoMinimo.trim() ? lerEuros(textoMinimo) : 0;
  const taxaErrada = taxa === null || taxa > TAXA_MAXIMA;
  const regra = !taxaErrada && minimo !== null && taxa + minimo > 0 ? { taxa, minimo } : null;

  const mudar = (nova: RegraJuros | null) =>
    gravar(async () => {
      await gravarJuros(bd, nova);
      router.back();
    });

  return (
    <Ecra
      titulo="Juros das dívidas"
      canto={<Botao texto="Cancelar" secundario aoTocar={() => router.back()} estilo={{ minHeight: 48 }} />}
      rodape={
        <>
          {gravada && <Botao texto="Desligar os juros" secundario desativado={aGravar} aoTocar={() => mudar(null)} />}
          <Botao texto="Gravar" desativado={!regra || aGravar} aoTocar={() => mudar(regra)} />
        </>
      }
    >
      <Texto suave>Ao criar ou aumentar uma dívida, podes escolher &quot;Com juros&quot;. As dívidas que já tens não mudam.</Texto>
      <Campo
        nome="Percentagem"
        value={textoTaxa}
        onChangeText={setTextoTaxa}
        keyboardType="decimal-pad"
        placeholder="0"
        erro={taxaErrada ? 'Escreve um número até 100, como 2,5' : null}
      />
      <Campo
        nome="No mínimo, em euros (opcional)"
        value={textoMinimo}
        onChangeText={setTextoMinimo}
        keyboardType="decimal-pad"
        placeholder="0,00"
        erro={minimo === null ? 'Escreve um valor como 12,50' : null}
      />
      {regra && (
        <Texto suave>
          {descreverRegra(regra)}. {EXEMPLOS.map((v) => `${formatarEuros(v)} pagam ${formatarEuros(calcularJuros(v, regra))}`).join(' e ')}.
        </Texto>
      )}
    </Ecra>
  );
}
