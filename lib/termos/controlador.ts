import "server-only";
// Quem vende e quem é o controlador e o encarregado (S6, P89; LGPD art. 41; Decreto 7.962,
// art. 2º). Fica fora do texto versionado: trocar o endereço ou passar a CNPJ não muda o que a
// pessoa aceitou. Os dados vêm das variáveis de Production (lib/env-controlador.ts); trocar
// uma delas exige novo deploy, porque /termos e /privacidade são estáticas.
import { envControlador } from "@/lib/env-controlador";
import { EMAIL_PRIVACIDADE } from "./contato";

export function controlador() {
  return { ...envControlador(), email: EMAIL_PRIVACIDADE };
}
