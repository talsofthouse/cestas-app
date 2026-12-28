-- Implantação aditiva, ainda não aplicada. Executar em homologação antes da produção.
-- Sem acesso direto de anon/authenticated. Nenhuma alteração em empresas/tenants legados.
begin;
create table public.cestas_cobranca_pedidos (
  id uuid primary key,
  plano text not null check (plano in ('BASICO','PRO','PREMIUM')),
  ciclo text not null check (ciclo in ('mensal','anual')),
  metodo text not null check (metodo in ('pix','cartao')),
  meses integer not null check (meses in (1,12)),
  valor_centavos integer not null check (valor_centavos > 0),
  nome text not null check (length(nome) between 3 and 100),
  empresa text not null check (length(empresa) between 2 and 120),
  email text not null check (length(email) <= 190),
  ip_hash text not null,
  status text not null default 'pendente' check (status in ('pendente','pago','estornado','falhou')),
  status_cartao text,
  mp_payment_id text unique,
  mp_preapproval_id text unique,
  pago_ate timestamptz,
  aceite_em timestamptz not null default now(),
  criado_em timestamptz not null default now()
);
create index cestas_cobranca_email_idx on public.cestas_cobranca_pedidos (email, criado_em desc);
create index cestas_cobranca_ip_idx on public.cestas_cobranca_pedidos (ip_hash, criado_em desc);
create table public.cestas_cobranca_pagamentos (
  mp_payment_id text primary key,
  pedido_id uuid not null references public.cestas_cobranca_pedidos(id),
  status text not null,
  valor_centavos integer not null check (valor_centavos > 0),
  aprovado_em timestamptz,
  atualizado_em timestamptz not null
);
create index cestas_cobranca_pag_pedido_idx on public.cestas_cobranca_pagamentos(pedido_id);
alter table public.cestas_cobranca_pedidos enable row level security;
alter table public.cestas_cobranca_pagamentos enable row level security;
revoke all on public.cestas_cobranca_pedidos, public.cestas_cobranca_pagamentos from public, anon, authenticated;
grant select, insert, update on public.cestas_cobranca_pedidos, public.cestas_cobranca_pagamentos to service_role;

create function public.cestas_cobranca_criar(p_id uuid, p_plano text, p_ciclo text, p_metodo text, p_nome text, p_empresa text, p_email text, p_ip_hash text)
returns void language plpgsql security invoker set search_path = '' as $$
declare v_valor integer;
begin
  -- Bloqueio transacional: uma tentativa não contorna o limite por concorrência.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('cestas-ip:' || p_ip_hash, 0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('cestas-email:' || p_email, 0));
  if (select count(*) from public.cestas_cobranca_pedidos where ip_hash = p_ip_hash and criado_em > now() - interval '1 hour') >= 10
    or (select count(*) from public.cestas_cobranca_pedidos where email = p_email and criado_em > now() - interval '1 hour') >= 5 then
    raise exception 'Limite de tentativas' using errcode = 'P0001';
  end if;
  v_valor := case p_plano when 'BASICO' then 4990 when 'PRO' then 12000 when 'PREMIUM' then 20000 else null end;
  if v_valor is null or p_ciclo not in ('mensal','anual') or p_metodo not in ('pix','cartao') then
    raise exception 'Plano, ciclo ou método inválido' using errcode = '22023';
  end if;
  insert into public.cestas_cobranca_pedidos(id,plano,ciclo,metodo,meses,valor_centavos,nome,empresa,email,ip_hash)
  values(p_id,p_plano,p_ciclo,p_metodo,case when p_ciclo='anual' then 12 else 1 end,v_valor*case when p_ciclo='anual' then 10 else 1 end,p_nome,p_empresa,p_email,p_ip_hash);
end $$;
revoke all on function public.cestas_cobranca_criar(uuid,text,text,text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.cestas_cobranca_criar(uuid,text,text,text,text,text,text,text) to service_role;

create function public.cestas_cobranca_registrar_pagamento(p_pedido uuid,p_pagamento text,p_status text,p_centavos integer,p_aprovado_em timestamptz,p_atualizado_em timestamptz)
returns void language plpgsql security invoker set search_path = '' as $$
declare v_order public.cestas_cobranca_pedidos%rowtype; v_paid timestamptz; v_refunded boolean;
begin
  select * into v_order from public.cestas_cobranca_pedidos where id=p_pedido for update;
  if not found or p_centavos <> v_order.valor_centavos or p_atualizado_em is null or (p_status='approved' and p_aprovado_em is null) then
    raise exception 'Pagamento inválido' using errcode='22023';
  end if;
  if exists(select 1 from public.cestas_cobranca_pagamentos where mp_payment_id=p_pagamento and pedido_id<>p_pedido) then
    raise exception 'Pagamento já associado a outro pedido' using errcode='22023';
  end if;
  insert into public.cestas_cobranca_pagamentos(mp_payment_id,pedido_id,status,valor_centavos,aprovado_em,atualizado_em)
  values(p_pagamento,p_pedido,p_status,p_centavos,p_aprovado_em,p_atualizado_em)
  on conflict(mp_payment_id) do update set status=excluded.status,aprovado_em=excluded.aprovado_em,atualizado_em=excluded.atualizado_em
  where public.cestas_cobranca_pagamentos.pedido_id=excluded.pedido_id
    and public.cestas_cobranca_pagamentos.atualizado_em<excluded.atualizado_em;
  select max(aprovado_em + pg_catalog.make_interval(months => v_order.meses)) filter (where status='approved'),
    coalesce(bool_or(status in ('refunded','charged_back')),false)
  into v_paid,v_refunded from public.cestas_cobranca_pagamentos where pedido_id=p_pedido;
  update public.cestas_cobranca_pedidos set pago_ate=v_paid,
    status=case when v_paid is not null then 'pago' when v_refunded then 'estornado' else 'pendente' end where id=p_pedido;
end $$;
revoke all on function public.cestas_cobranca_registrar_pagamento(uuid,text,text,integer,timestamptz,timestamptz) from public, anon, authenticated;
grant execute on function public.cestas_cobranca_registrar_pagamento(uuid,text,text,integer,timestamptz,timestamptz) to service_role;
commit;
