package pt.dan.contador

import android.content.Context
import android.graphics.Bitmap
import android.os.SystemClock
import android.util.Size
import androidx.camera.core.AspectRatio
import androidx.camera.core.Camera
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.Preview
import androidx.camera.core.resolutionselector.AspectRatioStrategy
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import androidx.lifecycle.LifecycleOwner
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import java.io.File
import java.util.concurrent.Executors

/** Menos do que isto só gastava bateria. */
private const val INTERVALO = 90L

/** A câmara, a dizer várias vezes por segundo que notas e moedas está a ver. */
class ContadorView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  // A imagem só entra no ecrã depois de a câmara ligar, e o React Native não a media sozinho.
  override val shouldUseAndroidLayout = true

  private val onVer by EventDispatcher<Map<String, Any>>()
  private val onFalhar by EventDispatcher<Map<String, Any>>()

  private val ecra = PreviewView(context).apply {
    implementationMode = PreviewView.ImplementationMode.COMPATIBLE
    scaleType = PreviewView.ScaleType.FILL_CENTER
  }
  private val fila = Executors.newSingleThreadExecutor()
  private var fornecedor: ProcessCameraProvider? = null
  private var usos: Array<androidx.camera.core.UseCase> = emptyArray()
  private var camara: Camera? = null
  private var fechada = false

  /** Só se usam dentro da fila. */
  private var detetor: Detetor? = null
  private var avisou = false

  @Volatile private var ultima: Pair<Bitmap, List<Map<String, Any>>>? = null

  var lanterna = false
    set(ligada) {
      field = ligada
      camara?.cameraControl?.enableTorch(ligada)
    }

  init {
    addView(ecra)
  }

  override fun onMeasure(largura: Int, altura: Int) {
    measureChild(ecra, largura, altura)
    setMeasuredDimension(MeasureSpec.getSize(largura), MeasureSpec.getSize(altura))
  }

  override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) {
    ecra.measure(MeasureSpec.makeMeasureSpec(r - l, MeasureSpec.EXACTLY), MeasureSpec.makeMeasureSpec(b - t, MeasureSpec.EXACTLY))
    ecra.layout(0, 0, r - l, b - t)
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    val pedido = ProcessCameraProvider.getInstance(context)
    pedido.addListener({
      if (!fechada && isAttachedToWindow) {
        try {
          ligar(pedido.get())
        } catch (e: Exception) {
          falhar(e)
        }
      }
    }, ContextCompat.getMainExecutor(context))
  }

  override fun onDetachedFromWindow() {
    desligar()
    super.onDetachedFromWindow()
  }

  private fun ligar(novo: ProcessCameraProvider) {
    desligar()
    val formato = AspectRatioStrategy(AspectRatio.RATIO_4_3, AspectRatioStrategy.FALLBACK_RULE_AUTO)
    val previa = Preview.Builder()
      .setResolutionSelector(ResolutionSelector.Builder().setAspectRatioStrategy(formato).build())
      .build()
    val analise = ImageAnalysis.Builder()
      .setResolutionSelector(
        ResolutionSelector.Builder()
          .setAspectRatioStrategy(formato)
          .setResolutionStrategy(ResolutionStrategy(Size(1280, 960), ResolutionStrategy.FALLBACK_RULE_CLOSEST_HIGHER_THEN_LOWER))
          .build()
      )
      .setOutputImageFormat(ImageAnalysis.OUTPUT_IMAGE_FORMAT_RGBA_8888)
      .setOutputImageRotationEnabled(true)
      .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
      .build()
    analise.setAnalyzer(fila) { imagem ->
      val inicio = SystemClock.elapsedRealtime()
      try {
        val bitmap = imagem.use { it.toBitmap() }
        val visto = (detetor ?: Detetor(context).also { detetor = it }).ver(bitmap)
        ultima = bitmap to visto
        onVer(mapOf("caixas" to visto, "tempo" to (SystemClock.elapsedRealtime() - inicio)))
      } catch (e: Throwable) {
        if (!avisou) falhar(e)
        avisou = true
      }
      val sobra = INTERVALO - (SystemClock.elapsedRealtime() - inicio)
      if (sobra > 0) SystemClock.sleep(sobra)
    }
    camara = novo.bindToLifecycle(appContext.throwingActivity as LifecycleOwner, CameraSelector.DEFAULT_BACK_CAMERA, previa, analise)
    previa.surfaceProvider = ecra.surfaceProvider
    camara?.cameraControl?.enableTorch(lanterna)
    fornecedor = novo
    usos = arrayOf(previa, analise)
  }

  private fun desligar() {
    if (usos.isNotEmpty()) fornecedor?.unbind(*usos)
    usos = emptyArray()
    camara = null
  }

  private fun falhar(e: Throwable) {
    onFalhar(mapOf("erro" to (e.message ?: e.toString())))
  }

  fun tirar(): Map<String, Any>? {
    val (bitmap, visto) = ultima ?: return null
    val pasta = File(context.cacheDir, "contador").apply { mkdirs() }
    // Só interessa a última: as que servem de exemplo são guardadas noutro sítio.
    pasta.listFiles()?.forEach { it.delete() }
    val ficheiro = File(pasta, "${System.currentTimeMillis()}.jpg")
    ficheiro.outputStream().use { bitmap.compress(Bitmap.CompressFormat.JPEG, 90, it) }
    return mapOf("uri" to "file://${ficheiro.absolutePath}", "caixas" to visto)
  }

  fun fechar() {
    fechada = true
    desligar()
    fila.execute { detetor?.close(); detetor = null }
    fila.shutdown()
  }
}
