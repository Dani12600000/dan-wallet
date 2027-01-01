package pt.dan.privacidade

import android.app.Activity
import android.content.Context
import android.content.res.Configuration
import android.os.Build
import android.os.Bundle
import android.view.View
import android.view.ViewGroup
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.WindowManager.LayoutParams.FLAG_SECURE
import expo.modules.core.interfaces.Package
import expo.modules.core.interfaces.ReactActivityLifecycleListener

/** Na vista das apps abertas, mostra um fundo liso em vez do dinheiro e das dívidas. */
class PrivacidadePackage : Package {
  override fun createReactActivityLifecycleListeners(activityContext: Context) = listOf(
    object : ReactActivityLifecycleListener {
      // A imagem que o Android guarda da app.
      override fun onCreate(activity: Activity, savedInstanceState: Bundle?) {
        if (Build.VERSION.SDK_INT >= 33) activity.setRecentsScreenshotEnabled(false)
      }

      override fun onPause(activity: Activity) {
        // Até ao Android 12 só há isto, que também proíbe as capturas de ecrã: por isso só se liga ao sair.
        if (Build.VERSION.SDK_INT < 33) activity.window.addFlags(FLAG_SECURE)
        Tampa.mudar(activity, aFrente = false)
      }

      override fun onResume(activity: Activity) {
        if (Build.VERSION.SDK_INT < 33) activity.window.clearFlags(FLAG_SECURE)
        Tampa.mudar(activity, aFrente = true)
      }
    },
  )
}

/**
 * Tapa a app assim que ela deixa de estar à frente. Na vista das apps abertas ela ainda
 * aparece ao vivo, sem o onPause: aí quem avisa é o MainActivity (plugins/privacidade.js).
 */
object Tampa {
  fun mudar(activity: Activity, aFrente: Boolean) {
    val janela = activity.window.decorView as ViewGroup
    val tampa = janela.findViewWithTag<View>(MARCA)
    if (aFrente) {
      tampa?.let(janela::removeView)
    } else if (tampa == null && !activity.isInMultiWindowMode) {
      // Com o ecrã dividido, a app continua a ser usada ao lado da outra.
      val nova = View(activity)
      nova.tag = MARCA
      nova.setBackgroundColor(fundo(activity))
      janela.addView(nova, ViewGroup.LayoutParams(MATCH_PARENT, MATCH_PARENT))
    }
  }

  /** As cores do fundo em app/src/tema.ts. */
  private fun fundo(activity: Activity): Int {
    val escuro = activity.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES
    return (if (escuro) 0xFF101513 else 0xFFF4F5F2).toInt()
  }

  private const val MARCA = "tampa"
}
