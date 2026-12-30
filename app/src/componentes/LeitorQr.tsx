import { CameraView, useCameraPermissions } from 'expo-camera';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Linking, StyleSheet, View } from 'react-native';
import { lerQr, type Destino } from 'nucleo';
import { nome } from '../../nome.json';
import { mensagemDeErro } from '../erros';
import { useCores } from '../tema';
import { Botao } from './Botao';
import { Ecra } from './Ecra';
import { Texto } from './Texto';

interface Props {
  titulo: string;
  /** Aparece enquanto fala com o computador. */
  aFazer: string;
  aoLer: (destino: Destino) => Promise<void>;
  aoVoltar: () => void;
}

/** Lê o QR da página do computador e faz o pedido. Se falhar, diz porquê e volta a ler. */
export function LeitorQr({ titulo, aFazer, aoLer, aoVoltar }: Props) {
  const cores = useCores();
  const [permissao, pedirPermissao] = useCameraPermissions();
  const [estado, setEstado] = useState<'a-ler' | 'ocupado' | 'parado'>('a-ler');
  const [aviso, setAviso] = useState<string | null>(null);
  // A câmara lê o mesmo QR várias vezes seguidas; só conta a primeira.
  const lido = useRef(false);

  const porPedir = permissao?.status === 'undetermined';
  useEffect(() => {
    if (porPedir) void pedirPermissao();
  }, [porPedir, pedirPermissao]);

  const ler = async (texto: string) => {
    if (lido.current) return;
    const destino = lerQr(texto);
    if (!destino) return setAviso(`Esse QR não é da página ${nome} no computador.`);
    lido.current = true;
    setAviso(null);
    setEstado('ocupado');
    try {
      await aoLer(destino);
    } catch (e) {
      setEstado('parado');
      Alert.alert('Não consegui', mensagemDeErro(e));
    }
  };

  const outraVez = () => {
    lido.current = false;
    setEstado('a-ler');
  };

  return (
    <Ecra
      titulo={titulo}
      rolar={false}
      rodape={
        <>
          {estado === 'parado' && <Botao texto="Ler outra vez" aoTocar={outraVez} />}
          <Botao texto="Voltar" secundario desativado={estado === 'ocupado'} aoTocar={aoVoltar} />
        </>
      }
    >
      <View style={estilos.conteudo}>
        {estado === 'ocupado' && (
          <View style={estilos.meio}>
            <ActivityIndicator size="large" color={cores.principal} />
            <Texto>{aFazer}</Texto>
          </View>
        )}
        {estado === 'a-ler' && permissao?.granted && (
          <>
            <Texto>No computador, abre a página {nome} em &quot;Ligar o telemóvel&quot; e aponta a câmara ao QR.</Texto>
            <CameraView
              style={estilos.camara}
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={({ data }) => void ler(data)}
              onMountError={({ message }) => setAviso(`A câmara não abriu: ${message}`)}
            />
          </>
        )}
        {permissao && !permissao.granted && !porPedir && (
          <>
            <Texto>A app precisa da câmara para ler o QR do computador. Não a usa para mais nada.</Texto>
            <Botao
              texto={permissao.canAskAgain ? 'Permitir a câmara' : 'Abrir as definições da app'}
              aoTocar={() => void (permissao.canAskAgain ? pedirPermissao() : Linking.openSettings())}
            />
          </>
        )}
        {aviso && <Texto style={{ color: cores.erro }}>{aviso}</Texto>}
      </View>
    </Ecra>
  );
}

const estilos = StyleSheet.create({
  conteudo: { flex: 1, padding: 20, paddingTop: 8, gap: 16 },
  camara: { flex: 1, borderRadius: 16, overflow: 'hidden' },
  meio: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 },
});
