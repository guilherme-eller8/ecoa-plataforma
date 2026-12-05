// Lista fechada de ações registradas em events. Ação nova = uma linha aqui.
export const ACOES = [
  "entrou", // abriu o livro (no máximo 1 por pessoa, livro e dia)
  "plano_ativado",
  "plano_renovado",
  "acesso_reenviado",
  "plano_vencido", // só o job do banco grava (privado.vencer_planos)
  // Já previstas no PRD (M10):
  "gravou",
  "editou",
  "sugeriu",
  "gerou",
  // Prompt 4: configuração, perguntas, causos e enquete.
  "configurou",
  "subiu_fotos",
  "adicionou_pergunta",
  "enviou_pergunta",
  "gerou_link_familia",
  "trocou_link_familia",
  "virou_pergunta",
  "abriu_enquete",
  "encerrou_enquete",
  "enquete_salvou",
  "removeu_voto",
  "votou", // família; detalhes: { votante }
  // Prompt 5A: áudios gravados fora da plataforma.
  "subiu_audio", // detalhes: { recording, com_pergunta }
  "tentou_de_novo", // gravação parada sem começar; detalhes: { recording }
  // Prompt 5: gravador e link do autor. A gravação usa "gravou" com { recording, origem }.
  "autor_consentiu",
  "gerou_link_autor",
  "trocou_link_autor",
  // Prompt 6: pipeline. detalhes: { story } ou { recording }.
  "historia_pronta", // sistema; o e-mail saiu (ninguém viu a história na tela)
  "memoria_falhou", // sistema; a história ficou pronta, mas sem resumo e nomes
  "consentiu_ia", // responsável confirmou o processamento com IA (P41)
  "processamento_refeito", // admin: Tentar de novo ou Processar
  "nome_ajustado", // aceitou, corrigiu, recusou ou acrescentou um nome do glossário
  // Prompt 7: divisão em histórias. Detalhes só com contagens (medida da hipótese).
  "divisao_proposta", // sistema; { story, historias, gravacoes, minutos }
  "divisao_confirmada", // { story, propostas, confirmadas, juntou, separou, tirou, renomeou }
  "pergunta_sugerida_aceita", // { story }
  "pergunta_sugerida_ignorada", // { story }
  // Prompt 8: editor. "editou" = uma sessão de edição { story }; restaurou { story, versao }.
  "historia_revisada", // marcou como pronta { story }
  "historia_reaberta", // voltou para rascunho { story }
  "restaurou_versao", // { story, versao }
  // Prompt 9: propostas da IA. { story, tipo } e, no aceite, { aceitas, total }.
  "pediu_proposta",
  "aplicou_proposta",
  "descartou_proposta",
  // Prompt 10: QR e página de amostra. { story }.
  "qr_criado",
  "qr_desligado", // só o responsável
  "qr_religado",
  "amostra_gerada", // baixou o PDF de 1 página
  "qr_tocou", // família; só o banco grava (servico_qr_tocou), 1 por código, rede e hora
  // Prompt 11: co-facilitadores, compartilhar, lembrar e resumo.
  "convidou", // { convite_id }
  "convite_cancelado", // { convite_id }
  "convite_aceito", // só o banco grava (aceitar_convite) { convite_id }
  "convite_email_definido", // só o banco grava (convite pelo nome, P81) { convite_id }
  "removeu_membro", // só o banco grava { user_id }
  "saiu_do_livro", // só o banco grava { user_id }
  "compartilhou_historia", // { story_id }
  "compartilhada_desligada", // { story_id }
  "compartilhada_tocada", // família; só o banco grava, 1 por link, rede e hora { story_id }
  "lembrou_pergunta", // { prompt_id }
  "resumo_enviado", // sistema { membros }
  // Prompt 12: mensagens da família (só ids e booleanos; nunca texto).
  "gerou_link_mensagem",
  "trocou_link_mensagem",
  "deixou_mensagem", // família { mensagem, audio, foto, alterou }
  "mensagem_no_livro", // { mensagem, incluir }
  "mensagem_editada", // { mensagem }
  "mensagem_arquivada", // { mensagem, arquivar }
  "mensagem_apagada", // { mensagem }
  // Prompt 13: montar e publicar (só ids e números; nunca texto).
  "montou_livro", // salvou a montagem { rev }
  "livro_publicado", // responsável { export_id, versao, historias, mensagens, qr }
  "livro_pronto", // sistema { export_id, versao, paginas, qr }
  "livro_falhou", // sistema { export_id, versao, erro } (código fixo)
  "livro_baixado", // membro { export_id, versao, arquivo }
  "livro_folheado", // membro abriu o Folhear antes de publicar (P72) { paginas, historias }
  // Prompt 15: aderência e erros. Nunca texto de erro nem URL (T36).
  "job_falhou", // sistema; { funcao, run_id } e o livro quando o evento original traz
  "erro_servidor", // sistema; { rota, tipo, digest }; a rota é o padrão, nunca a URL com token
  // LGPD (prompt 15, P86 e P87). Detalhes só com números.
  "pacote_baixado", // detalhes: { parte, partes }
  "exclusao_pedida", // detalhes: { origem }
  "exclusao_cancelada",
  "livro_excluido", // sem livro nem ator (o livro já não existe)
  // S2: segunda etapa do admin (código do app autenticador). Sem detalhes.
  "admin_segunda_etapa_ok",
  "admin_segunda_etapa_falhou",
  // S4: o autor pediu para parar (revogação pelo admin, T68). Sem detalhes.
  "autor_revogou",
  // S1: ensaio de restauração do backup (só números).
  "backup_ensaio",
  // S5: portas à prova de robô (T69). Sistema, sem livro; nunca IP, chave de rede nem e-mail.
  "porta_bloqueada_robo", // { porta: comprar | entrar | convite, tipo: recusado | indisponivel | supabase }
  "porta_limite_rede", // 1 por rede, porta e hora { porta: compra | cobranca | entrar | mensagem }
  // Link do autor: histórias, correção e complemento (P91 a P93). Só ids.
  "autor_corrigiu", // { story }
  "autor_complementou", // { story, recording }
] as const;

export const PAPEIS = [
  "responsavel",
  "cofacilitador",
  "autor",
  "familia",
  "admin",
  "sistema",
] as const;

export type Acao = (typeof ACOES)[number];
export type Papel = (typeof PAPEIS)[number];
