import { createContext, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, BackHandler, View } from 'react-native';
import { lerBloqueio } from 'nucleo';
import { nome } from '../../nome.json';
import { useBd } from '../bd/contexto';
import { confirmarIdentidade } from '../identidade';
import { Aviso } from './Aviso';

/** Sair por pouco tempo, para partilhar ou ver uma mensagem, não volta a trancar. */
const TEMPO_FORA = 60_000;

/** Se a app está à vista do dono, e não trancada. */
export const Aberta = createContext(false);

/** Se estiver ligado nas definições, esconde a app até se confirmar que sou eu. */
export function Bloqueio({ children }: { children: ReactNode }) {
  const { bd } = useBd();
  const [estado, setEstado] = useState<'a-ler' | 'trancada' | 'aberta'>('a-ler');
  const aPedir = useRef(false);

  const pedir = useCallback(async () => {
    if (aPedir.current) return;
    aPedir.current = true;
    try {
      if (await confirmarIdentidade(`Abrir ${nome}`)) setEstado('aberta');
    } catch {
      // Fica trancada, com o botão para tentar outra vez.
    } finally {
      aPedir.current = false;
    }
  }, []);

  const trancarSePreciso = useCallback(async () => {
    const ligado = await lerBloqueio(bd).catch(() => true);
    setEstado(ligado ? 'trancada' : 'aberta');
    if (ligado) await pedir();
  }, [bd, pedir]);

  useEffect(() => {
    void trancarSePreciso();
  }, [trancarSePreciso]);

  useEffect(() => {
    let saiu: number | null = null;
    const subscricao = AppState.addEventListener('change', (novo) => {
      if (novo === 'background') saiu = Date.now();
      if (novo !== 'active' || saiu === null) return;
      const fora = Date.now() - saiu;
      saiu = null;
      if (fora <= TEMPO_FORA) return;
      // Tapa já, antes de saber se é para trancar: senão ainda se viam os dados por um instante.
      setEstado('a-ler');
      void trancarSePreciso();
    });
    return () => subscricao.remove();
  }, [trancarSePreciso]);

  useEffect(() => {
    if (estado !== 'trancada') return;
    const subscricao = BackHandler.addEventListener('hardwareBackPress', () => {
      BackHandler.exitApp();
      return true;
    });
    return () => subscricao.remove();
  }, [estado]);

  return (
    <>
      {/* Escondida e não desmontada, para não se perder o que estava a meio. */}
      <View style={{ flex: 1, display: estado === 'aberta' ? 'flex' : 'none' }}>
        <Aberta value={estado === 'aberta'}>{children}</Aberta>
      </View>
      {estado === 'trancada' && (
        <Aviso titulo={`${nome} trancada`} texto="Usa a impressão digital ou o PIN do telemóvel." acao="Desbloquear" aoTocar={pedir} />
      )}
    </>
  );
}
