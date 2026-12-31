package pt.dan.contador

import ai.onnxruntime.OnnxTensor
import ai.onnxruntime.OrtEnvironment
import ai.onnxruntime.OrtSession
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Paint
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.FloatBuffer
import kotlin.math.max
import kotlin.math.min

// As mesmas medidas e contas de treino/comum.py.
private const val LARGURA = 384
private const val ALTURA = 512
private const val LADO = 128
private const val MOEDAS = 8
private const val MARGEM = 1.1f
/** O centro, as medidas, se há alguma coisa e a pontuação das 15 notas e moedas. */
private const val COLUNAS = 20
private const val MINIMO = 0.25f

/**
 * Vê o dinheiro numa imagem, sem internet. Um modelo (contador.onnx) encontra as notas e moedas na imagem
 * reduzida; o outro (moedas.onnx) diz o valor de cada moeda, vista de perto na imagem inteira, ou que afinal não é uma.
 */
class Detetor(context: Context) : AutoCloseable {
  private val ambiente = OrtEnvironment.getEnvironment()
  private val contador = abrir(context, "contador.onnx")
  private val moedas = abrir(context, "moedas.onnx")
  private val tela = Bitmap.createBitmap(LARGURA, ALTURA, Bitmap.Config.ARGB_8888)
  private val desenho = Canvas(tela)
  private val pincel = Paint(Paint.FILTER_BITMAP_FLAG)
  private val entrada = reservar(LARGURA * ALTURA)
  private val recorte = Bitmap.createBitmap(LADO, LADO, Bitmap.Config.ARGB_8888)
  private val desenhoDoRecorte = Canvas(recorte)

  /** Cada caixa vem com o centro e as medidas de 0 a 1, e a pontuação de cada nota ou moeda. */
  fun ver(imagem: Bitmap): List<Map<String, Any>> {
    val escala = min(LARGURA / imagem.width.toFloat(), ALTURA / imagem.height.toFloat())
    desenho.drawColor(Color.rgb(114, 114, 114))
    desenho.drawBitmap(imagem, Matrix().apply { setScale(escala, escala) }, pincel)
    copiar(tela, entrada, 0)
    val caixas = filtrar(correr(contador, entrada, 1, ALTURA, LARGURA))
    val redondas = caixas.filter { c -> c.pontos.indexOf(c.pontos.max()) < MOEDAS }
    if (redondas.isNotEmpty()) verDePerto(imagem, redondas, escala)
    val largura = imagem.width * escala
    val altura = imagem.height * escala
    return caixas.map {
      mapOf("x" to it.x / largura, "y" to it.y / altura, "w" to it.w / largura, "h" to it.h / altura, "ha" to it.confianca, "pontos" to it.pontos)
    }
  }

  /** Troca a pontuação das moedas pela do segundo modelo. */
  private fun verDePerto(imagem: Bitmap, redondas: List<Caixa>, escala: Float) {
    val recortes = reservar(redondas.size * LADO * LADO)
    for ((i, c) in redondas.withIndex()) {
      val s = LADO / (max(c.w, c.h) / escala * MARGEM)
      desenhoDoRecorte.drawColor(Color.rgb(114, 114, 114))
      desenhoDoRecorte.drawBitmap(imagem, Matrix().apply { setScale(s, s); postTranslate(LADO / 2f - c.x / escala * s, LADO / 2f - c.y / escala * s) }, pincel)
      copiar(recorte, recortes, i * 3 * LADO * LADO)
    }
    val valores = correr(moedas, recortes, redondas.size, LADO, LADO)
    for ((i, c) in redondas.withIndex()) {
      val inicio = i * (MOEDAS + 1)
      // A última resposta é "não é nenhuma": tira certeza de haver ali dinheiro.
      val moeda = max(0.001f, 1 - valores[inicio + MOEDAS])
      c.confianca *= moeda
      c.pontos = List(c.pontos.size) { k -> if (k < MOEDAS) valores[inicio + k] / moeda else 0f }
    }
  }

  /** Um plano por cor, pela ordem azul, verde e vermelho. */
  private fun copiar(de: Bitmap, para: FloatBuffer, inicio: Int) {
    val pontos = IntArray(de.width * de.height)
    de.getPixels(pontos, 0, de.width, 0, 0, de.width, de.height)
    for ((plano, desvio) in intArrayOf(0, 8, 16).withIndex()) {
      val aqui = inicio + plano * pontos.size
      for (i in pontos.indices) para.put(aqui + i, ((pontos[i] shr desvio) and 0xFF).toFloat())
    }
  }

  private fun correr(sessao: OrtSession, dados: FloatBuffer, quantas: Int, altura: Int, largura: Int): FloatArray {
    dados.rewind()
    OnnxTensor.createTensor(ambiente, dados, longArrayOf(quantas.toLong(), 3, altura.toLong(), largura.toLong())).use { tensor ->
      sessao.run(mapOf("imagem" to tensor)).use { saida ->
        val resultado = (saida[0] as OnnxTensor).floatBuffer
        return FloatArray(resultado.remaining()).also { resultado.get(it) }
      }
    }
  }

  private fun reservar(pontos: Int): FloatBuffer = ByteBuffer.allocateDirect(3 * pontos * 4).order(ByteOrder.nativeOrder()).asFloatBuffer()

  private fun abrir(context: Context, nome: String): OrtSession = ambiente.createSession(
    context.assets.open(nome).use { it.readBytes() },
    OrtSession.SessionOptions().apply {
      setIntraOpNumThreads(min(4, max(1, Runtime.getRuntime().availableProcessors() / 2)))
    }
  )

  private class Caixa(var confianca: Float, val x: Float, val y: Float, val w: Float, val h: Float, var pontos: List<Float>)

  private fun filtrar(v: FloatArray): List<Caixa> {
    val todas = (v.indices step COLUNAS).mapNotNull { i ->
      val ha = v[i + 4]
      if (ha < MINIMO) return@mapNotNull null
      val classes = (5 until COLUNAS).map { ha * v[i + it] }
      val melhor = classes.max()
      if (melhor < MINIMO) null else Caixa(melhor, v[i], v[i + 1], v[i + 2], v[i + 3], classes)
    }.sortedByDescending { it.confianca }
    val ficam = mutableListOf<Caixa>()
    for (c in todas) if (ficam.none { repetida(it, c) }) ficam += c
    return ficam
  }

  private fun repetida(a: Caixa, b: Caixa): Boolean {
    val largura = min(a.x + a.w / 2, b.x + b.w / 2) - max(a.x - a.w / 2, b.x - b.w / 2)
    val altura = min(a.y + a.h / 2, b.y + b.h / 2) - max(a.y - a.h / 2, b.y - b.h / 2)
    val comum = max(0f, largura) * max(0f, altura)
    val (areaA, areaB) = a.w * a.h to b.w * b.h
    // Uma moeda em cima de uma nota não é uma repetição.
    val parecidas = min(areaA, areaB) > 0.35f * max(areaA, areaB)
    return parecidas && (comum > 0.5f * (areaA + areaB - comum) || comum > 0.8f * min(areaA, areaB))
  }

  override fun close() {
    contador.close()
    moedas.close()
  }
}
