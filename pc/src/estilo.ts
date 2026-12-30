/** As mesmas cores da app (app/src/tema.ts). */
export const ESTILO = `
:root {
  color-scheme: light dark;
  --fundo: #F4F5F2; --cartao: #FFFFFF; --contorno: #D5D9D3; --texto: #17201C; --suave: #56625C;
  --principal: #1F5E4B; --sobre: #FFFFFF; --botao: #E3E8E3; --erro: #A3271D; --devem: #1C6B3F; --devo: #9A4A00;
}
@media (prefers-color-scheme: dark) {
  :root {
    --fundo: #101513; --cartao: #1A211E; --contorno: #323C37; --texto: #EEF2EF; --suave: #A3AFA9;
    --principal: #7FCBB0; --sobre: #0B2219; --botao: #29332E; --erro: #FF9B8F; --devem: #7FD6A0; --devo: #FFB877;
  }
}
* { box-sizing: border-box; }
body { margin: 0; background: var(--fundo); color: var(--texto); font: 16px/1.5 "Segoe UI", system-ui, sans-serif; }
header { background: var(--cartao); border-bottom: 1px solid var(--contorno); }
header > div, main { max-width: 960px; margin: 0 auto; padding: 0 24px; }
header > div { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 24px; }
header strong { font-size: 18px; padding: 14px 0; }
header small { margin-left: auto; }
nav { display: flex; flex-wrap: wrap; gap: 4px; }
nav a { padding: 14px 12px; color: var(--suave); text-decoration: none; border-bottom: 3px solid transparent; }
nav a:hover { color: var(--texto); }
nav a[aria-current] { color: var(--texto); font-weight: 600; border-color: var(--principal); }
main { padding-top: 28px; padding-bottom: 64px; }
h1 { font-size: 26px; line-height: 1.25; margin: 0 0 4px; }
h2 { font-size: 18px; margin: 32px 0 8px; }
p { margin: 8px 0; max-width: 65ch; }
a { color: var(--principal); }
.suave { color: var(--suave); }
.erro { color: var(--erro); font-weight: 600; }
.total { font-size: 52px; line-height: 1.1; font-weight: 700; margin: 4px 0 20px; font-variant-numeric: tabular-nums; }
.devem_me { color: var(--devem); }
.eu_devo { color: var(--devo); }
.lado { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 0 40px; align-items: start; }
.lado > * { min-width: 0; }
.ligar { display: flex; flex-wrap: wrap; gap: 32px; align-items: flex-start; margin-top: 20px; }
.ligar > div { flex: 1 1 320px; }
.qr { background: #FFFFFF; border: 1px solid var(--contorno); border-radius: 12px; padding: 12px; line-height: 0; }
.qr svg { width: 280px; height: 280px; }
.aviso { background: var(--cartao); border: 1px solid var(--contorno); border-radius: 12px; padding: 12px 16px; margin: 12px 0; }
table { width: 100%; border-collapse: collapse; }
th { text-align: left; font-weight: 400; color: var(--suave); }
th, td { padding: 8px 12px 8px 0; border-bottom: 1px solid var(--contorno); vertical-align: top; overflow-wrap: anywhere; }
.num { text-align: right; padding-right: 0; white-space: nowrap; font-variant-numeric: tabular-nums; }
th.num + th, td.num + td { padding-left: 24px; }
.rolar { overflow-x: auto; }
.rolar table { min-width: 620px; }
.junto { white-space: nowrap; }
details { border-bottom: 1px solid var(--contorno); }
summary { display: flex; gap: 12px; justify-content: space-between; padding: 10px 0; cursor: pointer; }
summary::before { content: "›"; color: var(--suave); width: 10px; }
details[open] > summary::before { content: "⌄"; }
summary > span { flex: 1; min-width: 0; overflow-wrap: anywhere; }
details table { margin: 0 0 12px 22px; width: calc(100% - 22px); }
form { margin: 0; }
.filtros { display: flex; flex-wrap: wrap; gap: 12px; align-items: end; margin: 16px 0; }
label { display: block; color: var(--suave); }
input, select, button, .botao { font: inherit; min-height: 44px; border-radius: 10px; padding: 8px 14px; }
input, select { display: block; background: var(--cartao); color: var(--texto); border: 1px solid var(--contorno); max-width: 100%; }
.entrada { max-width: 420px; }
.entrada input { width: 100%; }
.entrada label { margin: 16px 0; }
button, .botao { display: inline-flex; align-items: center; border: 0; background: var(--botao); color: var(--texto); font-weight: 600; cursor: pointer; text-decoration: none; }
[hidden] { display: none; }
button.principal { background: var(--principal); color: var(--sobre); }
.tipos { gap: 8px; margin-top: 12px; }
.tipos a { background: var(--botao); color: var(--texto); border: 0; border-radius: 24px; padding: 10px 18px; }
.tipos a[aria-current] { background: var(--principal); color: var(--sobre); }
.opcao { display: flex; align-items: center; gap: 10px; min-height: 44px; margin: 0 !important; color: var(--texto); }
.opcao input { width: 20px; min-height: 20px; margin: 0; }
.botoes { display: flex; gap: 12px; margin-top: 8px; }
.botoes button { flex: 1; justify-content: center; }
.registo { display: flex; gap: 12px; justify-content: space-between; align-items: center; padding: 10px 0; border-bottom: 1px solid var(--contorno); }
.registo > div { min-width: 0; overflow-wrap: anywhere; }
:focus-visible { outline: 3px solid var(--principal); outline-offset: 2px; }
`;
