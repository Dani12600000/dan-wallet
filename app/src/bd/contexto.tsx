import { useFocusEffect } from 'expo-router';
import { createContext, use, useCallback, useEffect, useState, type ReactNode } from 'react';
import type { Bd } from 'nucleo';
import { Aviso } from '../componentes/Aviso';
import { mensagemDeErro } from '../erros';
import { abrirBd } from './ligacao';

const Contexto = createContext<Bd | null>(null);

/** Só mostra a app depois de a base de dados estar aberta e atualizada. */
export function FornecedorBd({ children }: { children: ReactNode }) {
  const [bd, setBd] = useState<Bd | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const abrir = useCallback(() => {
    setErro(null);
    abrirBd().then(setBd, (e: unknown) => setErro(mensagemDeErro(e)));
  }, []);
  useEffect(abrir, [abrir]);

  if (erro) {
    return <Aviso titulo="Não consegui abrir os teus dados" texto={`${erro}\n\nNada foi apagado.`} acao="Tentar outra vez" aoTocar={abrir} />;
  }
  if (!bd) return null;
  return <Contexto value={bd}>{children}</Contexto>;
}

export function useBd(): Bd {
  const bd = use(Contexto);
  if (!bd) throw new Error('useBd só funciona dentro de FornecedorBd');
  return bd;
}

/** Lê dados sempre que o ecrã fica visível. `ler` tem de ser uma função estável. */
export function useDados<T>(ler: (bd: Bd) => Promise<T>) {
  const bd = useBd();
  const [dados, setDados] = useState<T | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const recarregar = useCallback(async () => {
    try {
      setDados(await ler(bd));
      setErro(null);
    } catch (e) {
      setErro(mensagemDeErro(e));
    }
  }, [bd, ler]);

  useFocusEffect(
    useCallback(() => {
      void recarregar();
    }, [recarregar]),
  );
  return { dados, erro, recarregar };
}
