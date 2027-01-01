package pt.dan.ligacao

import android.Manifest
import android.annotation.SuppressLint
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothGatt
import android.bluetooth.BluetoothGattCharacteristic
import android.bluetooth.BluetoothGattDescriptor
import android.bluetooth.BluetoothGattServer
import android.bluetooth.BluetoothGattServerCallback
import android.bluetooth.BluetoothGattService
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothProfile
import android.bluetooth.BluetoothStatusCodes
import android.bluetooth.le.AdvertiseCallback
import android.bluetooth.le.AdvertiseData
import android.bluetooth.le.AdvertiseSettings
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.os.ParcelUuid
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.nio.ByteBuffer
import java.util.UUID
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.delay
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withTimeoutOrNull

// Os mesmos de nucleo/src/ligacao.ts, onde está também o formato das mensagens.
private val SERVICO = UUID.fromString("6b1f0001-5d0c-4e0b-9d5a-64616e77616c")
private val PEDIDO = UUID.fromString("6b1f0002-5d0c-4e0b-9d5a-64616e77616c")
private val RESPOSTA = UUID.fromString("6b1f0003-5d0c-4e0b-9d5a-64616e77616c")
/** O que liga as notificações de um valor. É igual em todos os aparelhos. */
private val AVISOS = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb")

private const val TAMANHO_MAXIMO = 20 * 1024 * 1024
/** O Android não aceita valores maiores, mesmo que a ligação os deixe passar. */
private const val BOCADO_MAXIMO = 512

/**
 * O telemóvel anuncia-se e o computador liga-se a ele. Depois, quem pede é sempre o telemóvel.
 * Tudo o que aqui passa já vem cifrado do JavaScript.
 */
@SuppressLint("MissingPermission") // estado() confirma-as antes.
internal class Bluetooth(private val contexto: Context) {
  private val gestor = contexto.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager
  private val um = Mutex()
  private var servidor: BluetoothGattServer? = null
  private var pedido: BluetoothGattCharacteristic? = null

  @Volatile private var ligado = CompletableDeferred<BluetoothDevice>()
  /** O computador que está ligado agora. */
  @OptIn(ExperimentalCoroutinesApi::class)
  private val quemEsta get() = ligado.let { if (it.isCompleted && it.getCompletionExceptionOrNull() == null) it.getCompleted() else null }
  @Volatile private var bocado = 20
  @Volatile private var falha: String? = null
  private val tamanhos = HashMap<String, Int>()
  private val recusados = HashSet<String>()
  private var enviado = Channel<Boolean>(Channel.CONFLATED)
  private var chegou = Channel<Unit>(Channel.CONFLATED)
  private val recebido = ByteArrayOutputStream()

  fun estado(): String {
    val adaptador = gestor?.adapter
    return when {
      adaptador == null || !contexto.packageManager.hasSystemFeature(PackageManager.FEATURE_BLUETOOTH_LE) -> "nao-ha"
      !temPermissao() -> "sem-permissao"
      !adaptador.isEnabled -> "desligado"
      adaptador.bluetoothLeAdvertiser == null -> "nao-ha"
      else -> "pronto"
    }
  }

  private fun temPermissao() = Build.VERSION.SDK_INT < 31 ||
    listOf(Manifest.permission.BLUETOOTH_ADVERTISE, Manifest.permission.BLUETOOTH_CONNECT)
      .all { contexto.checkSelfPermission(it) == PackageManager.PERMISSION_GRANTED }

  /** Espera até `espera` que o computador se ligue, e depois até `tempo` pela resposta. */
  suspend fun pedir(nome: String, corpo: ByteArray, espera: Long, tempo: Long): Map<String, Any> = um.withLock {
    abrir()
    val quem = withTimeoutOrNull(espera) { ligado.await() }
    if (quem == null) {
      // Abre-se de novo da próxima vez: o Bluetooth pode ter sido desligado e ligado entretanto.
      fechar()
      throw IOException(falha ?: "O computador não apareceu por Bluetooth.")
    }
    val resposta = try {
      withTimeoutOrNull(tempo) {
        enviar(quem, nome.toByteArray(), corpo)
        receber(quem)
      } ?: throw IOException("O computador demorou demasiado a responder por Bluetooth.")
    } catch (e: Exception) {
      // A meio de uma mensagem não se consegue continuar: a seguir começa-se de novo.
      fechar()
      throw e
    }
    mapOf("estado" to resposta.short.toInt(), "corpo" to ByteArray(resposta.remaining()).also { resposta.get(it) })
  }

  private suspend fun enviar(quem: BluetoothDevice, nome: ByteArray, corpo: ByteArray) {
    val tudo = ByteBuffer.allocate(7 + nome.size + corpo.size)
      .putInt(3 + nome.size + corpo.size).putShort(bocado.toShort()).put(nome.size.toByte()).put(nome).put(corpo).array()
    synchronized(recebido) { recebido.reset() }
    while (enviado.tryReceive().isSuccess) Unit
    var i = 0
    while (i < tudo.size) {
      val fim = minOf(tudo.size, i + bocado)
      val parte = tudo.copyOfRange(i, fim)
      while (!avisar(quem, parte)) {
        confirmarLigado(quem)
        delay(10)
      }
      if (!enviado.receive()) throw IOException("A ligação por Bluetooth caiu.")
      i = fim
    }
  }

  private fun avisar(quem: BluetoothDevice, parte: ByteArray): Boolean {
    val servidor = servidor ?: throw IOException("O Bluetooth foi fechado.")
    val pedido = pedido!!
    if (Build.VERSION.SDK_INT >= 33) return servidor.notifyCharacteristicChanged(quem, pedido, false, parte) == BluetoothStatusCodes.SUCCESS
    @Suppress("DEPRECATION")
    pedido.value = parte
    @Suppress("DEPRECATION")
    return servidor.notifyCharacteristicChanged(quem, pedido, false)
  }

  private suspend fun receber(quem: BluetoothDevice): ByteBuffer {
    while (true) {
      synchronized(recebido) {
        if (recebido.size() >= 6) {
          val tudo = ByteBuffer.wrap(recebido.toByteArray())
          val tamanho = tudo.int
          if (tamanho < 2 || tamanho > TAMANHO_MAXIMO) throw IOException("O computador respondeu mal por Bluetooth.")
          if (tudo.remaining() >= tamanho) return tudo
        }
      }
      confirmarLigado(quem)
      chegou.receive()
    }
  }

  private fun confirmarLigado(quem: BluetoothDevice) {
    if (quemEsta != quem) throw IOException("A ligação por Bluetooth caiu.")
  }

  private fun abrir() {
    if (servidor != null) return
    when (estado()) {
      "pronto" -> Unit
      "desligado" -> throw IOException("O Bluetooth do telemóvel está desligado.")
      "sem-permissao" -> throw IOException("A app não tem permissão para usar o Bluetooth.")
      else -> throw IOException("Este telemóvel não consegue anunciar-se por Bluetooth.")
    }
    falha = null
    ligado = CompletableDeferred()
    enviado = Channel(Channel.CONFLATED)
    chegou = Channel(Channel.CONFLATED)
    val novo = BluetoothGattCharacteristic(PEDIDO, BluetoothGattCharacteristic.PROPERTY_NOTIFY, 0)
    novo.addDescriptor(BluetoothGattDescriptor(AVISOS, BluetoothGattDescriptor.PERMISSION_READ or BluetoothGattDescriptor.PERMISSION_WRITE))
    pedido = novo
    val servico = BluetoothGattService(SERVICO, BluetoothGattService.SERVICE_TYPE_PRIMARY)
    servico.addCharacteristic(novo)
    servico.addCharacteristic(
      BluetoothGattCharacteristic(
        RESPOSTA,
        BluetoothGattCharacteristic.PROPERTY_WRITE or BluetoothGattCharacteristic.PROPERTY_WRITE_NO_RESPONSE,
        BluetoothGattCharacteristic.PERMISSION_WRITE,
      ),
    )
    servidor = gestor!!.openGattServer(contexto, aoFalar) ?: throw IOException("O Android não abriu o Bluetooth.")
    // Só se anuncia quando o serviço estiver pronto, em onServiceAdded.
    servidor!!.addService(servico)
  }

  /** Desliga este computador, e não o volta a aceitar enquanto o Bluetooth estiver aberto. */
  fun recusar() {
    val quem = quemEsta ?: return
    recusados.add(quem.address)
    servidor?.cancelConnection(quem)
    largar(quem)
  }

  fun fechar() {
    val antigo = servidor ?: return
    servidor = null
    gestor?.adapter?.bluetoothLeAdvertiser?.runCatching { stopAdvertising(aoAnunciar) }
    quemEsta?.let { antigo.runCatching { cancelConnection(it) } }
    antigo.runCatching { close() }
    recusados.clear()
    acabou()
  }

  private fun largar(quem: BluetoothDevice) {
    if (quemEsta == quem) acabou()
  }

  private fun acabou() {
    val antes = ligado
    ligado = CompletableDeferred()
    antes.completeExceptionally(IOException("O Bluetooth foi fechado."))
    enviado.trySend(false)
    chegou.trySend(Unit)
  }

  private val aoAnunciar = object : AdvertiseCallback() {
    override fun onStartFailure(codigo: Int) {
      if (codigo != ADVERTISE_FAILED_ALREADY_STARTED) falha = "O telemóvel não se conseguiu anunciar por Bluetooth ($codigo)."
    }
  }

  private val aoFalar = object : BluetoothGattServerCallback() {
    override fun onServiceAdded(estado: Int, servico: BluetoothGattService) {
      val anunciante = gestor?.adapter?.bluetoothLeAdvertiser ?: return
      val modo = AdvertiseSettings.Builder()
        .setAdvertiseMode(AdvertiseSettings.ADVERTISE_MODE_LOW_LATENCY)
        .setTxPowerLevel(AdvertiseSettings.ADVERTISE_TX_POWER_HIGH)
        .setConnectable(true)
        .build()
      // Sem o nome do telemóvel: não cabe, e não é da conta de quem está à volta.
      val anuncio = AdvertiseData.Builder().setIncludeDeviceName(false).addServiceUuid(ParcelUuid(SERVICO)).build()
      anunciante.runCatching { startAdvertising(modo, anuncio, aoAnunciar) }
    }

    override fun onConnectionStateChange(quem: BluetoothDevice, estado: Int, novo: Int) {
      if (novo != BluetoothProfile.STATE_DISCONNECTED) return
      synchronized(tamanhos) { tamanhos.remove(quem.address) }
      largar(quem)
    }

    override fun onMtuChanged(quem: BluetoothDevice, mtu: Int) {
      synchronized(tamanhos) { tamanhos[quem.address] = mtu }
      if (quemEsta == quem) bocado = bocadoDe(quem)
    }

    // O relógio e os auscultadores também aparecem aqui: só conta quem ligar os avisos.
    override fun onDescriptorWriteRequest(quem: BluetoothDevice, id: Int, d: BluetoothGattDescriptor, preparado: Boolean, responder: Boolean, desde: Int, valor: ByteArray) {
      if (responder) servidor?.sendResponse(quem, id, BluetoothGatt.GATT_SUCCESS, 0, null)
      if (valor.firstOrNull() == 0.toByte()) return
      if (quem.address in recusados) {
        servidor?.cancelConnection(quem)
        return
      }
      bocado = bocadoDe(quem)
      ligado.complete(quem)
    }

    override fun onCharacteristicWriteRequest(quem: BluetoothDevice, id: Int, c: BluetoothGattCharacteristic, preparado: Boolean, responder: Boolean, desde: Int, valor: ByteArray) {
      val certo = !preparado && quemEsta == quem
      if (certo) {
        synchronized(recebido) { if (recebido.size() <= TAMANHO_MAXIMO) recebido.write(valor) }
        chegou.trySend(Unit)
      }
      if (responder) servidor?.sendResponse(quem, id, if (certo) BluetoothGatt.GATT_SUCCESS else BluetoothGatt.GATT_FAILURE, 0, null)
    }

    override fun onNotificationSent(quem: BluetoothDevice, estado: Int) {
      enviado.trySend(estado == BluetoothGatt.GATT_SUCCESS)
    }
  }

  private fun bocadoDe(quem: BluetoothDevice): Int = synchronized(tamanhos) { minOf(BOCADO_MAXIMO, (tamanhos[quem.address] ?: 23) - 3) }
}
