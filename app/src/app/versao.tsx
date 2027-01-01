import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import type { VersaoNova } from 'nucleo';
import { versao } from '../../nome.json';
import { instalarVersao, procurarVersao } from '../atualizar';
import { Botao } from '../componentes/Botao';
import { Ecra } from '../componentes/Ecra';
import { Texto } from '../componentes/Texto';
import { mensagemDeErro } from '../erros';
import { useCores } from '../tema';

export default function Versao() {
  const router = useRouter();
  const cores = useCores();
  const [nova, setNova] = useState<VersaoNova | null>();
  const [erro, setErro] = useState<string | null>(null);
  /** De 0 a 1, enquanto descarrega. */
  const [parte, setParte] = useState<number | null>(null);

  const procurar = useCallback(() => {
    setErro(null);
    procurarVersao().then(setNova, (e) => setErro(`Não consegui procurar versões novas. Vê se tens internet.\n\nDetalhe: ${mensagemDeErro(e)}`));
  }, []);
  useEffect(procurar, [procurar]);

  async function instalar(escolhida: VersaoNova) {
    setErro(null);
    setParte(0);
    try {
      await instalarVersao(escolhida, setParte);
    } catch (e) {
      setErro(`Não consegui instalar.\n\nDetalhe: ${mensagemDeErro(e)}`);
    } finally {
      setParte(null);
    }
  }

  return (
    <Ecra
      titulo={nova ? `Versão ${nova.versao}` : `Versão ${versao}`}
      rodape={
        <>
          {nova && (
            <Botao
              texto={parte === null ? 'Descarregar e instalar' : `A descarregar: ${Math.floor(parte * 100)}%`}
              desativado={parte !== null}
              aoTocar={() => instalar(nova)}
            />
          )}
          {erro && !nova && <Botao texto="Tentar outra vez" aoTocar={procurar} />}
          <Botao texto="Voltar" secundario aoTocar={() => router.back()} />
        </>
      }
    >
      {erro && <Texto style={{ color: cores.erro }}>{erro}</Texto>}
      {nova === undefined && !erro && <Texto suave>A procurar versões novas…</Texto>}
      {nova === null && !erro && <Texto>Tens a versão mais recente.</Texto>}
      {nova && (
        <>
          <Texto suave>Tens a {versao}. Os teus dados ficam como estão.</Texto>
          {nova.novidades !== '' && <Texto>{nova.novidades}</Texto>}
          <Texto tamanho="pequeno" suave>
            Da primeira vez, o Android pede autorização para a Dan-Wallet instalar apps: liga-a e volta atrás. O Google Play Protect
            também pode propor analisar a app antes de a instalar.
          </Texto>
        </>
      )}
    </Ecra>
  );
}
