import { AESEncryptionKey, AESSealedData, aesDecryptAsync, aesEncryptAsync } from 'expo-crypto';
import { deleteItemAsync, getItemAsync, setItemAsync } from 'expo-secure-store';
import { fetch } from 'expo/fetch';
import {
  VERSAO_REMOTO,
  contextoDaResposta,
  contextoDoPedido,
  emHexadecimal,
  type Destino,
  type Exemplo,
  type Pedido,
  type RegistoRemoto,
  type Resultado,
} from 'nucleo';
import type { BdDaApp } from './bd/ligacao';
import { mensagemDeErro } from './erros';

const TEMPO_MAXIMO = 20_000;
/** O que se faz sozinho não pode ficar muito tempo à espera de um computador desligado. */
const TEMPO_CURTO = 6_000;
/** Onde a chave fica, na zona segura do Android. Nunca vai nas cópias. */
const GUARDADO = 'computador';

export async function lerEmparelhado(): Promise<Destino | null> {
  const texto = await getItemAsync(GUARDADO);
  return texto ? (JSON.parse(texto) as Destino) : null;
}

/** Troca a chave do QR pela definitiva e guarda-a. */
export async function emparelhar(qr: Destino): Promise<Destino> {
  const destino = { ...qr, chave: emHexadecimal(await pedir(qr, 'emparelhar')) };
  await setItemAsync(GUARDADO, JSON.stringify(destino));
  return destino;
}

export function esquecerComputador(): Promise<void> {
  return deleteItemAsync(GUARDADO);
}

/** Leva os resultados dos pedidos já tratados e traz os que faltam gravar. */
export async function sincronizar(destino: Destino, resultados: Resultado[]): Promise<RegistoRemoto[]> {
  const resposta = await pedir(destino, 'sincronizar', bytes(JSON.stringify({ resultados, versao: VERSAO_REMOTO })), TEMPO_CURTO);
  return (JSON.parse(new TextDecoder().decode(resposta)) as { registos: RegistoRemoto[] }).registos;
}

/** Envia uma cópia completa. As automáticas vão-se substituindo umas às outras no computador. */
export async function enviarCopia(bd: BdDaApp, destino: Destino, automatica = false): Promise<void> {
  await pedir(destino, automatica ? 'atualizar' : 'enviar', await bd.exportar());
}

export async function enviarExemplo(destino: Destino, exemplo: Exemplo): Promise<void> {
  await pedir(destino, 'exemplo', bytes(JSON.stringify(exemplo)));
}

/** Traz a cópia que está escolhida na página do computador. */
export function pedirCopia(destino: Destino): Promise<Uint8Array> {
  return pedir(destino, 'repor');
}

/** A do programa que está aberto no computador. Muda quando ele é aberto outra vez. */
let sessao = '';

async function pedir(destino: Destino, pedido: Pedido, dados: Uint8Array = new Uint8Array(), tempo = TEMPO_MAXIMO): Promise<Uint8Array> {
  const chave = await AESEncryptionKey.import(destino.chave, 'hex');
  const tentar = async () => {
    const usada = sessao;
    const cifrado = await aesEncryptAsync(dados, chave, { additionalData: bytes(contextoDoPedido(pedido, usada)) });
    const url = `http://${destino.endereco}:${destino.porta}/${pedido}`;
    return { usada, cifrado, ...(await ligar(url, await cifrado.combined(), tempo)) };
  };

  let r = await tentar();
  if (r.estado === 403) {
    const certa = new TextDecoder().decode(r.corpo);
    if (certa !== r.usada && /^[0-9a-f]{32}$/.test(certa)) {
      sessao = certa;
      r = await tentar();
    }
  }
  if (r.estado === 403) {
    throw new Error(
      pedido === 'emparelhar'
        ? 'O computador recusou este QR. Lê o que está agora na página.'
        : 'O computador já não reconhece este telemóvel. Emparelha-o outra vez em Definições → Computador.',
    );
  }
  if (r.estado !== 200 && r.estado !== 422) throw new Error(`O computador respondeu com um erro (${r.estado}).`);

  const contexto = bytes(contextoDaResposta(pedido, await r.cifrado.iv()));
  const resposta = await aesDecryptAsync(AESSealedData.fromCombined(r.corpo), chave, { additionalData: contexto }).catch(() => {
    throw new Error('A resposta não veio do programa do computador. Vê se estás na tua rede e tenta outra vez.');
  });
  if (r.estado === 422) throw new Error(new TextDecoder().decode(resposta));
  return resposta;
}

async function ligar(url: string, corpo: Uint8Array, tempo: number): Promise<{ estado: number; corpo: Uint8Array }> {
  const limite = new AbortController();
  const relogio = setTimeout(() => limite.abort(), tempo);
  try {
    const resposta = await fetch(url, { method: 'POST', body: corpo as Uint8Array<ArrayBuffer>, signal: limite.signal });
    return { estado: resposta.status, corpo: new Uint8Array(await resposta.arrayBuffer()) };
  } catch (e) {
    throw new Error(
      [
        'Não cheguei ao computador. O mais provável:',
        '• o programa está fechado, ou falta escrever a palavra-passe na página',
        '• não estão os dois na mesma rede Wi-Fi',
        '• há uma VPN ligada num deles',
        '• a firewall do Windows está a bloquear o programa',
        '• o endereço do computador mudou: se a página mostrar um QR, emparelha outra vez',
        `\nDetalhe: ${mensagemDeErro(e)}`,
      ].join('\n'),
    );
  } finally {
    clearTimeout(relogio);
  }
}

const bytes = (texto: string) => new TextEncoder().encode(texto);
