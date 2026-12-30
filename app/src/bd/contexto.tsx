import { useFocusEffect } from 'expo-router';
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Alert } from 'react-native';
import { desfazer, gravarEsconderValores, gravarMexeCarteira, lerBloqueio, lerEsconderValores, lerMexeCarteira } from 'nucleo';
import { Aviso } from '../componentes/Aviso';
import { mensagemDeErro } from '../erros';
import { Escondidos, esconder } from '../escondidos';
import { confirmarIdentidade } from '../identidade';
import { abrirBd, type BdDaApp } from './ligacao';

const TEMPO_PARA_DESFAZER = 10_000;

interface Dados {
  bd: BdDaApp;
  /** Muda quando os dados mudam sem se sair do ecrã, para ele os voltar a ler. */
  versao: number;
  dadosMudaram: () => void;
  /** O que ainda se pode desfazer. */
  gravada: { texto: string; acaoIds: number[] } | null;
  avisarGravada: (texto: string, ...acaoIds: number[]) => void;
  desfazerGravada: () => Promise<void>;
  /** Esconde os valores ou volta a mostrá-los. Diz se mudou. */
  alternarValores: () => Promise<boolean>;
}

const Contexto = createContext<Dados | null>(null);

/** Só mostra a app depois de a base de dados estar aberta e atualizada. */
export function FornecedorBd({ children }: { children: ReactNode }) {
  const [bd, setBd] = useState<BdDaApp | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [versao, setVersao] = useState(0);
  const [gravada, setGravada] = useState<Dados['gravada']>(null);
  const [escondidos, setEscondidos] = useState(false);

  const abrir = useCallback(() => {
    setErro(null);
    const preparar = async () => {
      const aberta = await abrirBd();
      // Antes de mostrar a app, para os valores não aparecerem de relance.
      setEscondidos(await lerEsconderValores(aberta));
      setBd(aberta);
    };
    preparar().catch((e: unknown) => setErro(mensagemDeErro(e)));
  }, []);
  useEffect(abrir, [abrir]);

  useEffect(() => {
    if (!gravada) return;
    const espera = setTimeout(() => setGravada(null), TEMPO_PARA_DESFAZER);
    return () => clearTimeout(espera);
  }, [gravada]);

  const dados = useMemo<Dados | null>(() => {
    if (!bd) return null;
    const dadosMudaram = () => {
      setGravada(null);
      setVersao((v) => v + 1);
    };
    return {
      bd,
      versao,
      dadosMudaram,
      gravada,
      avisarGravada: (texto, ...acaoIds) => {
        setVersao((v) => v + 1);
        setGravada({ texto, acaoIds });
      },
      desfazerGravada: async () => {
        if (!gravada) return;
        try {
          await desfazer(bd, gravada.acaoIds);
        } catch (e) {
          Alert.alert('Não desfiz', mensagemDeErro(e));
        }
        dadosMudaram();
      },
      alternarValores: async () => {
        try {
          // Para mostrar, tem de ser o dono: senão, bastava apanhar a app aberta.
          if (escondidos && (await lerBloqueio(bd)) && !(await confirmarIdentidade('Mostrar os valores'))) return false;
          await gravarEsconderValores(bd, !escondidos);
          setEscondidos(!escondidos);
          return true;
        } catch (e) {
          Alert.alert('Não mudei', mensagemDeErro(e));
          return false;
        }
      },
    };
  }, [bd, versao, gravada, escondidos]);

  if (erro) {
    return <Aviso titulo="Não consegui abrir os teus dados" texto={`${erro}\n\nNada foi apagado.`} acao="Tentar outra vez" aoTocar={abrir} />;
  }
  if (!dados) return null;
  return (
    <Contexto value={dados}>
      <Escondidos value={escondidos}>{children}</Escondidos>
    </Contexto>
  );
}

export function useBd(): Dados {
  const dados = use(Contexto);
  if (!dados) throw new Error('useBd só funciona dentro de FornecedorBd');
  return dados;
}

/** Lê dados sempre que o ecrã fica visível ou os dados mudam. `ler` tem de ser uma função estável. */
export function useDados<T>(ler: (bd: BdDaApp) => Promise<T>) {
  const { bd, versao } = useBd();
  const [dados, setDados] = useState<T>();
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
      // `versao` está aqui para voltar a ler quando os dados mudam.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [recarregar, versao]),
  );
  return { dados, erro, recarregar };
}

/** Corre uma gravação de cada vez, para um toque a dobrar não gravar duas vezes. */
export function useGravar(tituloDoErro = 'Não gravei') {
  const escondidos = use(Escondidos);
  const ocupado = useRef(false);
  const [aGravar, setAGravar] = useState(false);

  const gravar = useCallback(async (tarefa: () => Promise<void>) => {
    if (ocupado.current) return;
    ocupado.current = true;
    setAGravar(true);
    try {
      await tarefa();
    } catch (e) {
      const mensagem = mensagemDeErro(e);
      Alert.alert(tituloDoErro, escondidos ? esconder(mensagem) : mensagem);
    } finally {
      ocupado.current = false;
      setAGravar(false);
    }
  }, [tituloDoErro, escondidos]);
  return { aGravar, gravar };
}

/** A opção "Mexeu na minha carteira". Fica como estava da última vez. */
export function useMexeCarteira() {
  const { bd } = useBd();
  const { dados: mexe = false, recarregar } = useDados(lerMexeCarteira);
  const { gravar } = useGravar();
  const mudar = (nova: boolean) =>
    gravar(async () => {
      await gravarMexeCarteira(bd, nova);
      await recarregar();
    });
  return { mexe, mudar };
}
