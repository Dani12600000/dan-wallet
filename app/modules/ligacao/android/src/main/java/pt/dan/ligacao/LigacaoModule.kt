package pt.dan.ligacao

import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** Os dois caminhos que o JavaScript não sabe fazer: procurar na rede e falar por Bluetooth. */
class LigacaoModule : Module() {
  private val contexto get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()
  private val bluetooth by lazy { Bluetooth(contexto.applicationContext) }

  override fun definition() = ModuleDefinition {
    Name("Ligacao")

    AsyncFunction("procurar") Coroutine { pergunta: ByteArray, porta: Int, tempo: Int ->
      withContext(Dispatchers.IO) { procurar(pergunta, porta, tempo) }
    }

    Function("estadoBluetooth") { bluetooth.estado() }

    AsyncFunction("pedirBluetooth") Coroutine { nome: String, corpo: ByteArray, espera: Int, tempo: Int ->
      withContext(Dispatchers.IO) { bluetooth.pedir(nome, corpo, espera.toLong(), tempo.toLong()) }
    }

    // O computador que se ligou não é o nosso: espera-se por outro.
    AsyncFunction("recusarBluetooth") { bluetooth.recusar() }

    AsyncFunction("fecharBluetooth") { bluetooth.fechar() }

    OnDestroy { bluetooth.fechar() }
  }
}
