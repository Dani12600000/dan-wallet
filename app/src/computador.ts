import { AESEncryptionKey, AESSealedData, aesDecryptAsync, aesEncryptAsync } from 'expo-crypto';
import { fetch } from 'expo/fetch';
import { contextoDaResposta, contextoDoPedido, type Destino, type Pedido } from 'nucleo';
import type { BdDaApp } from './bd/ligacao';
import { mensagemDeErro } from './erros';

const TEMPO_MAXIMO = 20_000;

/** Envia uma cópia completa para o programa do computador. */
export async function enviarParaComputador(bd: BdDaApp, destino: Destino): Promise<void> {
  await pedir(destino, 'enviar', await bd.exportar());
}

/** Traz a cópia que está escolhida na página do computador. */
export function pedirCopia(destino: Destino): Promise<Uint8Array> {
  return pedir(destino, 'repor', new Uint8Array());
}

async function pedir({ endereco, porta, chave }: Destino, pedido: Pedido, dados: Uint8Array): Promise<Uint8Array> {
  const chaveAes = await AESEncryptionKey.import(chave, 'hex');
  const cifrado = await aesEncryptAsync(dados, chaveAes, { additionalData: bytes(contextoDoPedido(pedido)) });

  const { estado, corpo } = await ligar(`http://${endereco}:${porta}/${pedido}`, await cifrado.combined());
  if (estado === 403) {
    throw new Error('O computador recusou o pedido. O QR muda quando o programa é aberto outra vez: lê o que está agora na página.');
  }
  if (estado !== 200 && estado !== 422) throw new Error(`O computador respondeu com um erro (${estado}).`);

  const contexto = bytes(contextoDaResposta(pedido, await cifrado.iv()));
  const resposta = await aesDecryptAsync(AESSealedData.fromCombined(corpo), chaveAes, { additionalData: contexto }).catch(() => {
    throw new Error('A resposta não veio do programa do computador. Vê se estás na tua rede e tenta outra vez.');
  });
  if (estado === 422) throw new Error(new TextDecoder().decode(resposta));
  return resposta;
}

async function ligar(url: string, corpo: Uint8Array): Promise<{ estado: number; corpo: Uint8Array }> {
  const limite = new AbortController();
  const relogio = setTimeout(() => limite.abort(), TEMPO_MAXIMO);
  try {
    const resposta = await fetch(url, { method: 'POST', body: corpo as Uint8Array<ArrayBuffer>, signal: limite.signal });
    return { estado: resposta.status, corpo: new Uint8Array(await resposta.arrayBuffer()) };
  } catch (e) {
    throw new Error(
      [
        'Não cheguei ao computador. O mais provável:',
        '• não estão os dois na mesma rede Wi-Fi',
        '• há uma VPN ligada num deles',
        '• a firewall do Windows está a bloquear o Node.js',
        '• na página está escolhida outra placa de rede',
        '• o programa foi fechado',
        `\nDetalhe: ${mensagemDeErro(e)}`,
      ].join('\n'),
    );
  } finally {
    clearTimeout(relogio);
  }
}

const bytes = (texto: string) => new TextEncoder().encode(texto);
