import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';
import { nome } from '../../nome.json';
import { useBd, useGravar } from '../bd/contexto';
import { Botao } from '../componentes/Botao';
import { Ecra } from '../componentes/Ecra';
import { LeitorQr } from '../componentes/LeitorQr';
import { Texto } from '../componentes/Texto';
import { enviarCopia, estadoBluetooth, permitirBluetooth } from '../computador';
import { useComputador } from '../emparelhado';
import { useCores } from '../tema';

export default function Computador() {
  const router = useRouter();
  const cores = useCores();
  const { bd } = useBd();
  const { destino, ligacao, emparelhar, desemparelhar } = useComputador();
  const { aGravar, gravar } = useGravar('Não consegui');
  const [aLerQr, setALerQr] = useState(false);

  if (aLerQr) {
    return (
      <LeitorQr
        titulo="Emparelhar"
        aFazer="A emparelhar…"
        aoLer={async (qr) => {
          await emparelhar(qr);
          setALerQr(false);
        }}
        aoVoltar={() => setALerQr(false)}
      />
    );
  }

  const guardar = (para: NonNullable<typeof destino>) =>
    gravar(async () => {
      await enviarCopia(bd, para);
      Alert.alert('Cópia guardada', 'Ficou no computador, cifrada com a tua palavra-passe.');
    });
  const confirmarDesemparelhar = () =>
    Alert.alert('Desemparelhar o computador?', 'Deixam de se ligar. Os teus dados ficam como estão, aqui e no computador.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Desemparelhar', style: 'destructive', onPress: () => void gravar(desemparelhar) },
    ]);

  return (
    <Ecra titulo="Computador" rodape={<Botao texto="Voltar" secundario aoTocar={() => router.back()} />}>
      {destino ? (
        <>
          <Texto forte style={ligacao.estado === 'ligado' && { color: cores.devemMe }}>
            {ligacao.estado === 'ligado'
              ? `Ligado ao computador ${ligacao.via === 'rede' ? 'pela rede' : 'por Bluetooth'}`
              : { 'a-ligar': 'A ligar…', 'sem-ligacao': 'Emparelhado, mas sem ligação' }[ligacao.estado]}
          </Texto>
          <Texto suave>
            Com a app aberta, o que registares no computador entra aqui, e o que mudares aqui aparece na página. Vão pela rede e, se ela
            falhar, por Bluetooth.
          </Texto>
          {ligacao.estado === 'sem-ligacao' && <Texto tamanho="pequeno">{ligacao.erro}</Texto>}
          {ligacao.estado === 'sem-ligacao' && estadoBluetooth() === 'sem-permissao' && (
            <Botao texto="Permitir o Bluetooth" secundario desativado={aGravar} aoTocar={() => void gravar(permitirBluetooth)} />
          )}
          <Botao texto="Guardar cópia no computador" desativado={aGravar} aoTocar={() => guardar(destino)} />
          <Botao texto="Emparelhar outra vez" secundario desativado={aGravar} aoTocar={() => setALerQr(true)} />
          <Botao texto="Desemparelhar" perigo desativado={aGravar} aoTocar={confirmarDesemparelhar} />
        </>
      ) : (
        <>
          <Texto>
            Emparelha uma vez, e a partir daí a app e a página {nome} do computador ligam-se sozinhas, pela rede ou por Bluetooth.
          </Texto>
          <Botao texto="Emparelhar" aoTocar={() => setALerQr(true)} />
        </>
      )}
    </Ecra>
  );
}
