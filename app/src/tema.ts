import { useColorScheme } from 'react-native';

export const claro = {
  fundo: '#F4F5F2',
  cartao: '#FFFFFF',
  contorno: '#D5D9D3',
  texto: '#17201C',
  textoSuave: '#56625C',
  principal: '#1F5E4B',
  sobrePrincipal: '#FFFFFF',
  botao: '#E3E8E3',
  erro: '#A3271D',
  devemMe: '#1C6B3F',
  euDevo: '#9A4A00',
};

const escuro: typeof claro = {
  fundo: '#101513',
  cartao: '#1A211E',
  contorno: '#323C37',
  texto: '#EEF2EF',
  textoSuave: '#A3AFA9',
  principal: '#7FCBB0',
  sobrePrincipal: '#0B2219',
  botao: '#29332E',
  erro: '#FF9B8F',
  devemMe: '#7FD6A0',
  euDevo: '#FFB877',
};

export type Cores = typeof claro;

export function useCores(): Cores {
  return useColorScheme() === 'dark' ? escuro : claro;
}
