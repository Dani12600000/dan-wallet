import { useCameraPermissions } from 'expo-camera';
import { useEffect, type ReactNode } from 'react';
import { Linking } from 'react-native';
import { Botao } from './Botao';
import { Texto } from './Texto';

/** Mostra o conteúdo só depois de haver licença para usar a câmara. */
export function PermissaoCamara({ motivo, children }: { motivo: string; children: ReactNode }) {
  const [permissao, pedirPermissao] = useCameraPermissions();
  const porPedir = permissao?.status === 'undetermined';
  useEffect(() => {
    if (porPedir) void pedirPermissao();
  }, [porPedir, pedirPermissao]);

  if (permissao?.granted) return children;
  if (!permissao || porPedir) return null;
  return (
    <>
      <Texto>{motivo}</Texto>
      <Botao
        texto={permissao.canAskAgain ? 'Permitir a câmara' : 'Abrir as definições da app'}
        aoTocar={() => void (permissao.canAskAgain ? pedirPermissao() : Linking.openSettings())}
      />
    </>
  );
}
