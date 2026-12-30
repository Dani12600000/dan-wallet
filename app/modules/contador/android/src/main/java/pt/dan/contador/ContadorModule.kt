package pt.dan.contador

import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class ContadorModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("Contador")

    View(ContadorView::class) {
      // Têm de começar por "on": com outro nome, o React Native perde-os sem avisar.
      Events("onVer", "onFalhar")

      Prop("lanterna") { view: ContadorView, ligada: Boolean -> view.lanterna = ligada }

      // Guarda a última imagem analisada e devolve-a com o que lá se viu.
      AsyncFunction("tirar") { view: ContadorView -> view.tirar() }.runOnQueue(Queues.DEFAULT)

      OnViewDestroys { view: ContadorView -> view.fechar() }
    }
  }
}
