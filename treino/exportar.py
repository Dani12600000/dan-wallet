"""Passa os dois modelos para a app e confirma que dão as mesmas respostas.  python treino/exportar.py"""
import numpy as np, onnx, onnxruntime, torch
from comum import ALTURA, LADO, LARGURA, MOEDAS, NA_APP, PASTA, modelo
from moedas import Moedas


def encolher(ficheiro):
    """Guarda os pesos em 16 bits, que voltam a 32 ao abrir: metade do tamanho, com as mesmas contas."""
    m = onnx.load(str(ficheiro)); casts = []
    for p in list(m.graph.initializer):
        if p.data_type == onnx.TensorProto.FLOAT and np.prod(p.dims) > 64:
            curto = onnx.numpy_helper.from_array(onnx.numpy_helper.to_array(p).astype(np.float16), p.name + '_16')
            casts.append(onnx.helper.make_node('Cast', [curto.name], [p.name], to=onnx.TensorProto.FLOAT))
            m.graph.initializer.remove(p); m.graph.initializer.append(curto)
    for n in reversed(casts):
        m.graph.node.insert(0, n)
    onnx.save(m, str(ficheiro))


def exportar(m, destino, forma, eixos=None):
    m.eval(); destino.parent.mkdir(parents=True, exist_ok=True)
    entrada = torch.randint(0, 256, forma).float()
    torch.onnx.export(m, entrada, str(destino), input_names=['imagem'], output_names=['saida'], opset_version=17, dynamo=False, dynamic_axes=eixos)
    encolher(destino)
    onnx.checker.check_model(onnx.load(str(destino)))
    # Com outra quantidade de imagens, se puder variar.
    if eixos:
        entrada = torch.randint(0, 256, (5, *forma[1:])).float()
    saida = onnxruntime.InferenceSession(str(destino), providers=['CPUExecutionProvider']).run(None, {'imagem': entrada.numpy()})[0]
    with torch.no_grad():
        certa = m(entrada).numpy()
    # Compara-se o que decide: as pontuações, de 0 a 1. As medidas das caixas vão em pontos da imagem.
    pontos = slice(4, None) if saida.shape[-1] > MOEDAS else slice(None)
    diferenca = np.abs(saida[..., pontos] - certa[..., pontos]).max()
    assert saida.shape == certa.shape and diferenca < 0.02, 'O modelo exportado dá respostas diferentes.'
    print(f'{destino.name}: {destino.stat().st_size / 1e6:.1f} MB, saída {saida.shape}, diferença máxima {diferenca:.5f}')


exportar(modelo(PASTA / 'modelo.pth'), NA_APP, (1, 3, ALTURA, LARGURA))
m = Moedas(modelo())
m.load_state_dict(torch.load(PASTA / 'moedas.pth', map_location='cpu', weights_only=True))
exportar(m, NA_APP.with_name('moedas.onnx'), (2, 3, LADO, LADO), {'imagem': {0: 'n'}, 'saida': {0: 'n'}})
