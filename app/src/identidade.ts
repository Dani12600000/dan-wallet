import { SecurityLevel, authenticateAsync, getEnrolledLevelAsync } from 'expo-local-authentication';

/** Se o telemóvel tem PIN, padrão, palavra-passe ou impressão digital. */
export async function temBloqueioDeEcra(): Promise<boolean> {
  return (await getEnrolledLevelAsync()) !== SecurityLevel.NONE;
}

/** Pede a impressão digital ou, em alternativa, o PIN do telemóvel. */
export async function confirmarIdentidade(mensagem: string): Promise<boolean> {
  // Sem bloqueio de ecrã não há nada com que confirmar, e a app não pode ficar fechada para sempre.
  if (!(await temBloqueioDeEcra())) return true;
  return (await authenticateAsync({ promptMessage: mensagem })).success;
}
