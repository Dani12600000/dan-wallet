package pt.dan.ligacao

import java.io.IOException
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetAddress
import java.net.NetworkInterface
import java.net.SocketTimeoutException

/** De quanto em quanto tempo se repete a pergunta: no Wi-Fi, as mensagens para todos perdem-se muito. */
private const val REPETIR = 400

/** Pergunta a toda a rede e devolve a primeira resposta, ou null. Se é verdadeira, só se sabe ao decifrá-la. */
internal fun procurar(pergunta: ByteArray, porta: Int, tempo: Int): Map<String, Any>? {
  DatagramSocket().use { socket ->
    socket.broadcast = true
    socket.soTimeout = REPETIR
    val resposta = DatagramPacket(ByteArray(256), 256)
    val fim = System.nanoTime() + tempo * 1_000_000L
    while (System.nanoTime() < fim) {
      for (destino in todos()) {
        try {
          socket.send(DatagramPacket(pergunta, pergunta.size, destino, porta))
        } catch (_: IOException) {
          // Essa rede não deixa; as outras podem deixar.
        }
      }
      try {
        socket.receive(resposta)
        return mapOf("endereco" to (resposta.address.hostAddress ?: continue), "dados" to resposta.data.copyOf(resposta.length))
      } catch (_: SocketTimeoutException) {
        // Pergunta outra vez.
      } catch (_: IOException) {
        return null
      }
    }
  }
  return null
}

/** O endereço "para todos" de cada rede a que o telemóvel está ligado. */
private fun todos(): List<InetAddress> = try {
  NetworkInterface.getNetworkInterfaces().toList()
    .filter { it.isUp && !it.isLoopback }
    .flatMap { rede -> rede.interfaceAddresses.mapNotNull { it.broadcast } }
    .ifEmpty { listOf(InetAddress.getByName("255.255.255.255")) }
} catch (_: IOException) {
  emptyList()
}
