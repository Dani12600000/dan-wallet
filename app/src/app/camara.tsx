import { useRouter } from 'expo-router';
import { total, type Direcao, type Quantidades } from 'nucleo';
import { Botao } from '../componentes/Botao';
import { ContadorCamara } from '../componentes/ContadorCamara';

/** Conta o dinheiro que está à frente da câmara. Só mexe na carteira se depois se gravar um Gastei ou um Recebi. */
export default function Camara() {
  const router = useRouter();
  const passar = (direcao: Direcao, quantidades: Quantidades) =>
    router.replace({ pathname: '/movimento', params: { direcao, contado: JSON.stringify(quantidades) } });

  return (
    <ContadorCamara
      titulo="Câmara"
      aoFechar={() => router.back()}
      acoes={(quantidades, acabar) => {
        const botao = (texto: string, direcao: Direcao) => (
          <Botao
            texto={texto}
            desativado={total(quantidades) === 0}
            estilo={{ flex: 1, paddingHorizontal: 8 }}
            aoTocar={() => {
              acabar();
              passar(direcao, quantidades);
            }}
          />
        );
        return (
          <>
            {botao('Estou a tirar', 'sai')}
            {botao('Estou a meter', 'entra')}
          </>
        );
      }}
    />
  );
}
