-- Reversão de 20261204120000_lgpd.sql. Devolve as funções como estavam antes.
-- Livro já excluído não volta. Com aceite registrado, código de QR extinto ou pedido de exclusão,
-- a reversão para: apagar qr_codigos_extintos deixaria um código impresso ser sorteado de novo
-- e apagar aceites some com a prova. Forçar: set ecoa.reversao_destrutiva = 'sim'.
do $$
begin
  if coalesce(current_setting('ecoa.reversao_destrutiva', true), '') <> 'sim' and (
       exists (select 1 from public.aceites)
    or exists (select 1 from public.qr_codigos_extintos)
    or exists (select 1 from public.books where exclusao_pedida_em is not null)) then
    raise exception 'reversao_com_dados_lgpd';
  end if;
end $$;

drop function public.servico_excluir_livro(uuid);
drop function public.servico_objetos_do_livro(uuid, text, integer);
drop function public.servico_prefixos_orfaos(text, integer);
drop function public.servico_conta_sem_livro(uuid);
drop function public.servico_contas_do_livro(uuid);
drop function public.admin_pedidos_exclusao();
drop function public.admin_cancelar_exclusao(uuid);
drop function public.admin_pedir_exclusao(uuid, uuid);
drop function public.cancelar_exclusao(uuid);
drop function public.pedir_exclusao(uuid);
drop function public.pacote_arquivos(uuid);
drop function public.aceitar_termos(smallint, text);

-- Corpos anteriores (as guardas voltam a não ter a porta da exclusão).
create or replace function privado.so_insert() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'versao_imutavel';
end $$;

create or replace function privado.versao_imutavel() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.criado_por is null
     and (to_jsonb(new) - 'criado_por') = (to_jsonb(old) - 'criado_por') then
    return new;
  end if;
  raise exception 'versao_imutavel';
end $$;

create or replace function privado.proposta_imutavel() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then raise exception 'versao_imutavel'; end if;
  if old.estado::text in ('aplicada', 'descartada', 'falhou')
     and (to_jsonb(new) - array['pedida_por', 'decidida_por'])
         <> (to_jsonb(old) - array['pedida_por', 'decidida_por']) then
    raise exception 'versao_imutavel';
  end if;
  return new;
end $$;

create or replace function privado.qr_imutavel() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE'
     and new.codigo = old.codigo and new.book_id = old.book_id
     and new.story_id is not distinct from old.story_id
     and new.message_id is not distinct from old.message_id
     and new.criado_em = old.criado_em
     and (new.criado_por is not distinct from old.criado_por or new.criado_por is null) then
    return new;
  end if;
  raise exception 'qr_imutavel';
end $$;

create or replace function privado.export_imutavel() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE'
     and new.id = old.id and new.book_id = old.book_id and new.versao = old.versao
     and new.conteudo = old.conteudo and new.qr_esperados = old.qr_esperados and new.criado_em = old.criado_em
     and (new.publicado_por is not distinct from old.publicado_por or new.publicado_por is null) then
    if old.estado = 'gerando' then return new; end if;
    -- Pronta ou falhou: só o publicado_por pode virar nulo (usuário apagado).
    if row(new.estado, new.espec, new.paginas, new.lombada_mm, new.pasta, new.miolo_bytes, new.capa_bytes,
           new.erro, new.terminado_em)
       is not distinct from
       row(old.estado, old.espec, old.paginas, old.lombada_mm, old.pasta, old.miolo_bytes, old.capa_bytes,
           old.erro, old.terminado_em) then
      return new;
    end if;
  end if;
  raise exception 'export_imutavel';
end $$;

create or replace function privado.mensagem_regras() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.estado = 'rascunho'
       or coalesce(current_setting('ecoa.apagar_mensagem', true), '') = old.id::text then
      return old;
    end if;
    raise exception 'mensagem_imutavel';
  end if;
  if new.id <> old.id or new.book_id <> old.book_id or new.access_id <> old.access_id
     or new.aparelho_hash <> old.aparelho_hash or new.nome <> old.nome or new.relacao <> old.relacao
     or new.criado_em <> old.criado_em or new.consentimento_em <> old.consentimento_em
     or new.consentimento_versao <> old.consentimento_versao
     or new.audio_caminho is distinct from old.audio_caminho
     or new.foto_caminho is distinct from old.foto_caminho
     or (old.audio_recebido_em is not null and new.audio_recebido_em is distinct from old.audio_recebido_em)
     or (old.duracao_s is not null and new.duracao_s is distinct from old.duracao_s)
     or (old.audio_recusado and not new.audio_recusado)
     or (old.foto_recebida_em is not null and new.foto_recebida_em is distinct from old.foto_recebida_em)
     or (old.transcricao is not null and new.transcricao is distinct from old.transcricao)
     or (old.texto_enviado is not null and new.texto_enviado is distinct from old.texto_enviado)
     or (old.enviada_em is not null and new.enviada_em is distinct from old.enviada_em)
     or (old.estado <> 'rascunho' and new.estado = 'rascunho')
     -- Depois de enviada, nada do envio muda (foto atrasada não entra; áudio não é recusado depois).
     or (old.estado <> 'rascunho' and (new.foto_recebida_em is distinct from old.foto_recebida_em
         or new.audio_recusado <> old.audio_recusado)) then
    raise exception 'mensagem_imutavel';
  end if;
  return new;
end $$;

create or replace function privado.qr_sortear_codigo() returns text
language plpgsql volatile set search_path = '' as $$
declare
  a constant text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  b bytea;
  v integer;
  c text := '';
begin
  loop
    b := uuid_send(gen_random_uuid());
    for i in 0..15 loop
      continue when i in (6, 8);  -- bits fixos de versão e variante do uuid v4
      v := get_byte(b, i);
      continue when v >= 248;     -- 248 = 8 × 31
      c := c || substr(a, (v % 31) + 1, 1);
      if length(c) = 8 then return c; end if;
    end loop;
  end loop;
end $$;

create or replace function public.servico_ouvir_qr(p_codigo text, p_chave text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_10min timestamptz := date_bin('10 minutes', now(), timestamptz '2026-01-01');
  v_min timestamptz := date_trunc('minute', now());
  v_global constant text := repeat('0', 64);
  v_achou boolean := false;
  q record;
  s record;
begin
  if p_chave is null or p_chave !~ '^[0-9a-f]{64}$' or p_chave = v_global then
    raise exception 'chave_invalida';
  end if;
  if coalesce((select n from public.qr_consultas
               where chave = p_chave and tipo = 'erro' and janela = v_10min), 0) >= privado.qr_erros_por_chave()
     or coalesce((select n from public.qr_consultas
                  where chave = v_global and tipo = 'erro' and janela = v_10min), 0) >= privado.qr_erros_global() then
    return jsonb_build_object('estado', 'limite');
  end if;

  if p_codigo is not null and p_codigo ~ '^[2-9A-HJKMNP-Z]{8}$' then
    select * into q from public.qr_codes x where x.codigo = p_codigo;
    v_achou := found;
  end if;
  if not v_achou then
    perform privado.qr_contar(p_chave, 'erro', v_10min);
    perform privado.qr_contar(v_global, 'erro', v_10min);
    return jsonb_build_object('estado', 'nao_encontrado');
  end if;

  if privado.qr_contar(p_chave, 'acerto', v_min) > privado.qr_acertos_por_minuto() then
    return jsonb_build_object('estado', 'limite');
  end if;
  if q.desativado_em is not null then return jsonb_build_object('estado', 'desativado'); end if;
  -- Mensagem arquivada (spam, pedido de quem enviou): para de tocar já; desarquivar volta.
  if q.message_id is not null and (select f.estado from public.family_messages f where f.id = q.message_id)
                                  is distinct from 'enviada' then
    return jsonb_build_object('estado', 'desativado');
  end if;
  if q.audio_caminho is null
     or q.audio_fonte is distinct from privado.fonte_audio_do_qr(q.story_id, q.message_id) then
    return jsonb_build_object('estado', 'preparando', 'pedir_audio', privado.qr_reservar_audio(q.codigo));
  end if;

  if q.message_id is not null then
    select f.nome, f.relacao into s from public.family_messages f where f.id = q.message_id;
    return jsonb_build_object('estado', 'ok', 'tipo', 'mensagem', 'nome', s.nome, 'relacao', s.relacao,
      'audio_caminho', q.audio_caminho);
  end if;
  select st.titulo, st.ano into s from public.stories st where st.id = q.story_id;
  return jsonb_build_object('estado', 'ok', 'tipo', 'historia', 'titulo', s.titulo, 'ano', s.ano,
    'audio_caminho', q.audio_caminho);
end $$;

drop function privado.excluindo(uuid);
drop table public.qr_codigos_extintos;
alter table public.books
  drop constraint books_exclusao_completa,
  drop column exclusao_origem, drop column exclusao_pedida_por, drop column exclusao_pedida_em;

-- Compra: as duas funções como estavam (sem aceite nem o ramo do livro excluído).
create or replace function public.compra_registrar(
  p_compra uuid,
  p_ref text,
  p_acao text,
  p_valor_centavos integer,
  p_meio text,
  p_parcelas integer,
  p_responsavel uuid,
  p_alerta text default null
)
returns table (book_id uuid, novo boolean, alerta text)
language plpgsql security definer set search_path = '' as $$
declare
  v public.payments%rowtype;
  v_livro uuid;
  v_alerta text;
  v_outro_ref boolean;
begin
  select * into v from public.payments where id = p_compra for update;
  if not found then
    raise exception 'compra_inexistente';
  end if;
  -- Pagamento de outro ref numa compra que já tem o seu (o duplicado).
  v_outro_ref := v.asaas_ref is not null and v.asaas_ref is distinct from p_ref;

  if p_acao = 'aprovar' then
    if v.estado in ('retido', 'estornado') then
      v_alerta := case when v_outro_ref then 'pagamento_duplicado' end;
    elsif v.book_id is not null then
      v_alerta := case when v_outro_ref then 'pagamento_duplicado' end;
    elsif p_valor_centavos is distinct from v.valor_centavos then
      update public.payments set estado = 'retido', asaas_ref = p_ref, atualizado_em = now()
      where id = p_compra;
      v_alerta := 'valor_diferente';
    else
      if p_responsavel is null then
        raise exception 'compra_sem_responsavel';
      end if;
      if p_meio not in ('pix', 'cartao') or p_parcelas not between 1 and 12 then
        raise exception 'compra_acao_invalida';
      end if;
      -- A mesma regra do admin: uma só forma de criar livro com plano.
      v_livro := public.admin_ativar_plano(p_responsavel, null, privado.duracao_plano_meses());
      update public.payments
      set estado = 'aprovado', asaas_ref = p_ref, meio = p_meio, parcelas = p_parcelas,
          book_id = v_livro, aprovado_em = now(), atualizado_em = now()
      where id = p_compra;
      if exists (select 1 from public.payments p
                 where p.email = v.email and p.id <> p_compra and p.estado = 'aprovado'
                   and p.aprovado_em > now() - interval '24 hours') then
        v_alerta := 'segunda_compra_24h';
      end if;
      if v_alerta is not null and not v_alerta = any (v.alertas) then
        update public.payments set alertas = alertas || v_alerta where id = p_compra;
      else
        v_alerta := null;
      end if;
      return query select v_livro, true, v_alerta;
      return;
    end if;

  elsif p_acao in ('estorno', 'reter') then
    if p_acao = 'reter' and p_alerta is null then
      raise exception 'compra_acao_invalida';
    end if;
    if v_outro_ref then
      -- Estorno ou contestação do pagamento duplicado: avisa, não mexe na compra.
      v_alerta := coalesce(p_alerta, 'estorno') || '_outro_pagamento';
    elsif v.estado not in ('retido', 'estornado') then
      update public.payments
      set estado = case when p_acao = 'estorno' then 'estornado' else 'retido' end::public.pagamento_estado,
          asaas_ref = coalesce(v.asaas_ref, p_ref), atualizado_em = now()
      where id = p_compra;
      v_alerta := coalesce(p_alerta, 'estorno');
    else
      v_alerta := p_alerta;
    end if;

  elsif p_acao = 'pendente' then
    if v.estado in ('criado', 'recusado') then
      update public.payments set estado = 'pendente', atualizado_em = now() where id = p_compra;
    end if;

  elsif p_acao = 'recusado' then
    if v.estado in ('criado', 'pendente') then
      update public.payments set estado = 'recusado', atualizado_em = now() where id = p_compra;
    end if;

  else
    raise exception 'compra_acao_invalida';
  end if;

  if v_alerta is not null and not v_alerta = any (v.alertas) then
    update public.payments set alertas = alertas || v_alerta where id = p_compra;
  else
    v_alerta := null;
  end if;
  return query select v.book_id, false, v_alerta;
end $$;

drop function public.compra_criar(text, text, text, smallint);
create function public.compra_criar(p_email text, p_dono_hash text, p_ambiente text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  insert into public.payments (email, dono_hash, ambiente, valor_centavos)
  values (lower(btrim(p_email)), p_dono_hash, p_ambiente, privado.preco_plano_centavos())
  returning payments.id into v_id;
  return v_id;
end $$;
revoke all on function public.compra_criar(text, text, text) from public, anon, authenticated;
grant execute on function public.compra_criar(text, text, text) to service_role;
alter table public.payments drop column termos_versao;

drop table public.aceites;
drop function privado.dias_carencia_exclusao();
drop function privado.termos_versao();
