import { networkInterfaces } from 'node:os';

export interface Placa {
  nome: string;
  endereco: string;
}

/** Fabricantes de placas virtuais que não se marcam como tal: VMware e Hyper-V. */
const VIRTUAIS = ['00:50:56', '00:0c:29', '00:15:5d', '00:00:00'];

/** As placas com endereço, com o Wi-Fi e as placas físicas primeiro. */
export function listarPlacas(redes = networkInterfaces()): Placa[] {
  return Object.entries(redes)
    .flatMap(([nome, enderecos = []]) =>
      enderecos
        // Os endereços 169.254 são de placas sem rede.
        .filter((e) => e.family === 'IPv4' && !e.internal && !e.address.startsWith('169.254.'))
        .map((e) => ({ nome, endereco: e.address, pontos: pontuar(nome, e.mac) })),
    )
    .sort((a, b) => b.pontos - a.pontos)
    .map(({ nome, endereco }) => ({ nome, endereco }));
}

function pontuar(nome: string, mac: string): number {
  const wifi = /wi-?fi|wlan|wireless|sem fios/i.test(nome);
  // O segundo bit do primeiro byte marca um endereço inventado por um programa.
  const virtual = VIRTUAIS.some((v) => mac.startsWith(v)) || (parseInt(mac.slice(0, 2), 16) & 2) !== 0;
  return (wifi ? 2 : 0) + (virtual ? 0 : 1);
}
