import { StyleSheet, View } from 'react-native';
import { useCores } from '../tema';
import { Botao } from './Botao';
import { Texto } from './Texto';

interface Props {
  titulo: string;
  texto: string;
  acao: string;
  aoTocar: () => void;
  aoVoltar?: () => void;
}

/** Ecrã inteiro para quando não é possível continuar. */
export function Aviso({ titulo, texto, acao, aoTocar, aoVoltar }: Props) {
  const cores = useCores();
  return (
    <View style={[estilos.ecra, { backgroundColor: cores.fundo }]}>
      <Texto tamanho="titulo" forte>
        {titulo}
      </Texto>
      <Texto>{texto}</Texto>
      <Botao texto={acao} aoTocar={aoTocar} />
      {aoVoltar && <Botao texto="Voltar" secundario aoTocar={aoVoltar} />}
    </View>
  );
}

const estilos = StyleSheet.create({
  ecra: { flex: 1, justifyContent: 'center', padding: 24, gap: 20 },
});
