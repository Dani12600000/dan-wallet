export function mensagemDeErro(erro: unknown): string {
  // O Expo embrulha os erros do Android em inglês; só interessa o que o módulo disse.
  return erro instanceof Error ? erro.message.replace(/^[^]*→ Caused by: (?:[\w$]+\.[\w.$]+: )?/, '') : String(erro);
}
