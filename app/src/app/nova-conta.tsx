import { useRouter } from 'expo-router';
import { useState } from 'react';
import { criarConta, limparNome } from 'nucleo';
import { useBd, useGravar } from '../bd/contexto';
import { Botao } from '../componentes/Botao';
import { Campo } from '../componentes/Campo';
import { valorDe } from '../componentes/CampoValor';
import { Ecra } from '../componentes/Ecra';
import { Texto } from '../componentes/Texto';

export default function NovaConta() {
  const router = useRouter();
  const { bd } = useBd();
  const { aGravar, gravar } = useGravar('Não criei a conta');
  const [nome, setNome] = useState('');
  const [texto, setTexto] = useState('');
  const valor = valorDe(texto);
  const invalido = texto.trim() !== '' && valor === null;

  const criar = () =>
    gravar(async () => {
      await criarConta(bd, nome, valor ?? 0, Date.now());
      router.back();
    });

  return (
    <Ecra
      titulo="Nova conta"
      canto={<Botao texto="Cancelar" secundario aoTocar={() => router.back()} estilo={{ minHeight: 48 }} />}
      rodape={<Botao texto="Criar conta" desativado={!limparNome(nome) || invalido || aGravar} aoTocar={criar} />}
    >
      <Campo nome="Nome" value={nome} onChangeText={setNome} placeholder="Clube" autoFocus autoCapitalize="sentences" />
      <Campo
        nome="Quanto do que tens na carteira é desta conta?"
        value={texto}
        onChangeText={setTexto}
        keyboardType="decimal-pad"
        placeholder="0,00"
        erro={invalido ? 'Escreve um valor como 12,50' : null}
      />
      <Texto suave>Se ainda não tem nada, deixa vazio. O total da carteira não muda.</Texto>
    </Ecra>
  );
}
