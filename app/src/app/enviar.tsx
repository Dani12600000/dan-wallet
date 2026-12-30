import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useBd } from '../bd/contexto';
import { Aviso } from '../componentes/Aviso';
import { LeitorQr } from '../componentes/LeitorQr';
import { enviarParaComputador } from '../computador';

export default function Enviar() {
  const router = useRouter();
  const { bd } = useBd();
  const [enviado, setEnviado] = useState(false);

  if (enviado) {
    return (
      <Aviso
        titulo="Enviado"
        texto="Os dados já estão na página do computador, e ficou lá uma cópia cifrada."
        acao="Voltar"
        aoTocar={() => router.back()}
      />
    );
  }
  return (
    <LeitorQr
      titulo="Enviar para o computador"
      aFazer="A enviar…"
      aoLer={async (destino) => {
        await enviarParaComputador(bd, destino);
        setEnviado(true);
      }}
      aoVoltar={() => router.back()}
    />
  );
}
