import { View } from 'react-native';
import { CATEGORIAS, type Categoria } from 'nucleo';
import { Etiqueta } from './Etiqueta';
import { Texto } from './Texto';

interface Props {
  categoria: Categoria | null;
  aoMudar: (categoria: Categoria | null) => void;
}

/** Em que se gastou. Estão sempre todas à vista, e tocar na que está escolhida tira-a. */
export function EscolherCategoria({ categoria, aoMudar }: Props) {
  return (
    <View style={{ gap: 6 }}>
      <Texto suave>Em quê (opcional)</Texto>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {CATEGORIAS.map(({ id, nome, desenho }) => (
          <Etiqueta key={id} nome={nome} desenho={desenho} escolhida={id === categoria} aoTocar={() => aoMudar(id === categoria ? null : id)} />
        ))}
      </View>
    </View>
  );
}
