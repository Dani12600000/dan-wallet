import { createContext, use } from 'react';
import { useColorScheme } from 'react-native';

/** A app é uma carteira aberta: por cima o fundo amarelo, por baixo o bolso verde, onde está tudo. */
const claro = {
  /** À volta da carteira: o topo de todos os ecrãs. */
  topo: '#F7C873',
  sobreTopo: '#17201C',
  botaoTopo: '#FFE3AE',
  /** O bolso da carteira. */
  fundo: '#1F5E4B',
  pesponto: '#6FB39B',
  cartao: '#17493A',
  contorno: '#3D7F6A',
  texto: '#FFFFFF',
  textoSuave: '#CFE6DC',
  principal: '#F7C873',
  sobrePrincipal: '#17201C',
  botao: '#2D705B',
  /** As linhas da escala dos gráficos. */
  grelha: '#2D705B',
  erro: '#FFB9AE',
  devemMe: '#A9E3C4',
  euDevo: '#FFC98F',
};

const escuro: typeof claro = {
  topo: '#2B2415',
  sobreTopo: '#F7D697',
  botaoTopo: '#44391F',
  fundo: '#103429',
  pesponto: '#3F7A66',
  cartao: '#0B261E',
  contorno: '#2B5A4A',
  texto: '#F1F5F2',
  textoSuave: '#A9C4B9',
  principal: '#E9B95F',
  sobrePrincipal: '#17201C',
  botao: '#1D4D3E',
  grelha: '#1F463A',
  erro: '#FFA99B',
  devemMe: '#8FD6B0',
  euDevo: '#FFBC7D',
};

/** As ranhuras dos cartões, onde ficam as contas. */
export const RANHURAS = ['#F7C873', '#BFE0F2', '#F4F5F2', '#F3B9A6', '#CFE3B4'] as const;
/** Nos gráficos. Distinguem-se também por quem não vê bem as cores, e nos dois temas. */
export const ENTROU = '#43AC7E';
export const SAIU = '#DB7A26';
export const TINTA = '#17201C';
/** Vai dentro da app (app.config.ts). */
export const LETRA = 'Gabarito';

/** As imagens que se enviam são sempre em papel branco, seja qual for o tema. */
export const papel = { fundo: '#FFFFFF', contorno: '#D5D9D3', texto: TINTA, textoSuave: '#56625C' };

export type Cores = typeof claro;

/** Dentro do topo, as mesmas peças usam as cores dele. */
export const NoTopo = createContext(false);

function doTopo(cores: Cores, noite: boolean): Cores {
  return {
    ...cores,
    fundo: cores.topo,
    texto: cores.sobreTopo,
    textoSuave: noite ? '#CDB685' : '#5C4714',
    cartao: cores.botaoTopo,
    botao: cores.botaoTopo,
    contorno: cores.botaoTopo,
    principal: cores.sobreTopo,
    sobrePrincipal: noite ? cores.topo : '#FFFFFF',
    erro: noite ? '#FFA99B' : '#8E1B10',
  };
}

const TEMAS = {
  light: { bolso: claro, topo: doTopo(claro, false) },
  dark: { bolso: escuro, topo: doTopo(escuro, true) },
};

export function useCores(): Cores {
  const tema = TEMAS[useColorScheme() === 'dark' ? 'dark' : 'light'];
  return use(NoTopo) ? tema.topo : tema.bolso;
}
