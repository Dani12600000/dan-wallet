"""Gera pc/src/letra.ts: a letra Gabarito em WOFF2, só com os caracteres europeus.

Precisa de: pip install fonttools brotli. Corre-se na raiz, depois de npm install.
"""
import base64
import io

from fontTools import subset

ORIGEM = 'node_modules/@expo-google-fonts/gabarito'
SINAIS = '€•–—‘’“”…−×›←↑→↓✓'
CABECALHO = '''/** Gerado por scripts/letra.py. Vai dentro do estilo para não depender da internet. */
export const LETRA = `
/* Gabarito. Copyright 2023 The Gabarito Project Authors (https://github.com/naipefoundry/gabarito). SIL Open Font License 1.1: https://openfontlicense.org */
'''

linhas = []
for peso, nome in ((400, 'Regular'), (600, 'SemiBold'), (700, 'Bold'), (800, 'ExtraBold')):
    opcoes = subset.Options(flavor='woff2', layout_features=['*'])
    opcoes.drop_tables += ['meta']
    fonte = subset.load_font(f'{ORIGEM}/{peso}{nome}/Gabarito_{peso}{nome}.ttf', opcoes)
    corte = subset.Subsetter(opcoes)
    corte.populate(unicodes=[*range(0x20, 0x180), *map(ord, SINAIS)])
    corte.subset(fonte)
    saida = io.BytesIO()
    subset.save_font(fonte, saida, opcoes)
    dados = base64.b64encode(saida.getvalue()).decode()
    linhas.append(f'@font-face {{ font-family: Gabarito; font-weight: {peso}; src: url(data:font/woff2;base64,{dados}) format("woff2"); }}\n')

with open('pc/src/letra.ts', 'w', encoding='utf8', newline='\n') as f:
    f.write(CABECALHO + ''.join(linhas) + '`;\n')
