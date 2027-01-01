import { createContext, use, useCallback, useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode } from 'react';
import { Alert, AppState } from 'react-native';
import { descreverRemoto, esconder, gravarRemoto, type Bd, type Destino, type Resultado } from 'nucleo';
import { useBd } from './bd/contexto';
import { Aberta } from './componentes/Bloqueio';
import {
  emparelhar,
  enviarCopia,
  enviarExemplo,
  esquecerComputador,
  largarComputador,
  lembrarEndereco,
  lerEmparelhado,
  sincronizar,
  viaUsada,
  type Via,
} from './computador';
import { mensagemDeErro } from './erros';
import { Escondidos } from './escondidos';
import { apagarExemplo, proximoExemplo } from './exemplos';

const INTERVALO = 3_000;
/** Com o computador desligado não vale a pena insistir tanto. */
const INTERVALO_SEM_LIGACAO = 10_000;

interface Emparelhado {
  /** Null se não houver computador emparelhado. */
  destino: Destino | null;
  ligacao: { estado: 'a-ligar' } | { estado: 'ligado'; via: Via } | { estado: 'sem-ligacao'; erro: string };
  emparelhar: (qr: Destino) => Promise<Destino>;
  desemparelhar: () => Promise<void>;
}

const Contexto = createContext<Emparelhado | null>(null);

/** Enquanto a app está aberta, traz os registos feitos no computador e mostra-lhe o que mudou aqui. */
export function FornecedorComputador({ children }: { children: ReactNode }) {
  const { bd, avisarGravada } = useBd();
  const escondidos = use(Escondidos);
  const visivel = useVisivel();
  const ativa = use(Aberta) && visivel;
  const [destino, setDestino] = useState<Destino | null>(null);
  const [ligacao, setLigacao] = useState<Emparelhado['ligacao']>({ estado: 'a-ligar' });
  /** Respostas que o computador ainda não recebeu. */
  const respostas = useRef<Resultado[]>([]);
  const ultimoEnvio = useRef('');
  /** Um programa antigo no computador não aceita exemplos: não se insiste até a app abrir outra vez. */
  const semExemplos = useRef(false);

  useEffect(() => {
    // Se a zona segura não abrir, basta emparelhar outra vez.
    lerEmparelhado().then(setDestino, () => undefined);
  }, []);

  const receber = useEffectEvent(async (destino: Destino) => {
    const registos = await sincronizar(destino, respostas.current);
    respostas.current = [];
    // Numa app acabada de instalar ficam à espera: se entrassem já, repor os dados a seguir apagava-os.
    if (registos.length === 0 || (await contarMudancas(bd)) === null) return;

    const criadas: number[] = [];
    let gravados = 0;
    let alteracoes = 0;
    const recusados: string[] = [];
    for (const registo of registos) {
      let erro: string | null = null;
      try {
        const gravado = await gravarRemoto(bd, registo, Date.now());
        if (gravado) gravados++;
        if (gravado?.acaoId) criadas.push(gravado.acaoId);
        else if (gravado) alteracoes++;
      } catch (e) {
        erro = mensagemDeErro(e);
        recusados.push(`${descreverRemoto(registo)}: ${erro}`);
      }
      respostas.current.push({ id: registo.id, erro });
    }
    if (gravados > 0) {
      const [um, varios] = alteracoes > 0 ? ['alteração', 'alterações'] : ['registo', 'registos'];
      const texto = gravados === 1 ? `Entrou 1 ${um} do computador` : `Entraram ${gravados} ${varios} do computador`;
      // Alterar e apagar não se desfazem, por isso só se oferece quando são todos registos novos.
      avisarGravada(texto, ...(alteracoes > 0 ? [] : criadas));
    }
    if (recusados.length > 0) {
      const texto = recusados.join('\n\n');
      Alert.alert('Não gravei o que veio do computador', escondidos ? esconder(texto) : texto);
    }
    // Responde já, para a página não ficar à espera. Se falhar, vai na próxima vez.
    await sincronizar(destino, respostas.current);
    respostas.current = [];
  });

  const mostrar = useEffectEvent(async (destino: Destino) => {
    const mudancas = await contarMudancas(bd);
    const envio = `${destino.chave}/${mudancas}`;
    // Uma app acabada de instalar não tem nada para mostrar.
    if (mudancas === null || envio === ultimoEnvio.current) return;
    await enviarCopia(bd, destino, true);
    ultimoEnvio.current = envio;
  });

  /** Uma fotografia de cada vez, sem atrasar o resto. Só se apaga daqui depois de lá chegar. */
  const ensinar = useEffectEvent(async (destino: Destino) => {
    // Por Bluetooth, uma fotografia demorava e atrasava os registos.
    if (semExemplos.current || viaUsada() === 'bluetooth') return;
    try {
      const exemplo = await proximoExemplo();
      if (!exemplo) return;
      await enviarExemplo(destino, exemplo);
      apagarExemplo(exemplo.nome);
    } catch {
      semExemplos.current = true;
    }
  });

  useEffect(() => {
    if (!destino || !ativa) return;
    let parou = false;
    let relogio: ReturnType<typeof setTimeout>;
    const volta = async () => {
      let espera = INTERVALO;
      try {
        await receber(destino);
        await mostrar(destino);
        await ensinar(destino);
        const via = viaUsada();
        if (!parou) setLigacao((l) => (l.estado === 'ligado' && l.via === via ? l : { estado: 'ligado', via }));
        const onde = await lembrarEndereco(destino);
        if (!parou && onde !== destino) setDestino(onde);
      } catch (e) {
        espera = INTERVALO_SEM_LIGACAO;
        if (!parou) setLigacao({ estado: 'sem-ligacao', erro: mensagemDeErro(e) });
      }
      if (!parou) relogio = setTimeout(volta, espera);
    };
    void volta();
    return () => {
      parou = true;
      clearTimeout(relogio);
      largarComputador();
    };
  }, [destino, ativa]);

  const ligarA = useCallback(async (qr: Destino) => {
    const novo = await emparelhar(qr);
    setLigacao({ estado: 'a-ligar' });
    setDestino(novo);
    return novo;
  }, []);
  const desemparelhar = useCallback(async () => {
    await esquecerComputador();
    setDestino(null);
  }, []);

  const valor = useMemo(() => ({ destino, ligacao, emparelhar: ligarA, desemparelhar }), [destino, ligacao, ligarA, desemparelhar]);
  return <Contexto value={valor}>{children}</Contexto>;
}

export function useComputador(): Emparelhado {
  const valor = use(Contexto);
  if (!valor) throw new Error('useComputador só funciona dentro de FornecedorComputador');
  return valor;
}

/** Quantas linhas já mudaram desde que a app abriu, ou null se ainda não houver registos. */
async function contarMudancas(bd: Bd): Promise<number | null> {
  const [linha] = await bd.ler<{ n: number; ha: 0 | 1 }>('SELECT total_changes() AS n, EXISTS (SELECT 1 FROM acao) AS ha');
  return linha?.ha ? linha.n : null;
}

function useVisivel(): boolean {
  const [visivel, setVisivel] = useState(AppState.currentState !== 'background');
  useEffect(() => {
    const subscricao = AppState.addEventListener('change', (novo) => setVisivel(novo === 'active'));
    return () => subscricao.remove();
  }, []);
  return visivel;
}
