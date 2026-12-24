-- Messagerie interne entre la coordination Hud Hud et chaque prestataire validé.
-- À exécuter une seule fois après 0013_alerte_cle_publique.sql.
--
-- Un fil par prestataire. Un message peut citer une mission (code HH-…) : le prestataire
-- ne peut citer que ses propres missions. Le client final n'a jamais accès à ce fil.
-- Aucune lecture directe de la table : tout passe par les fonctions ci-dessous.

create table public.messages_prestataires (
  id bigint generated always as identity primary key,
  prestataire_id uuid not null references public.candidatures_prestataires (id) on delete cascade,
  de text not null check (de in ('coordination', 'prestataire')),
  auteur text not null default '' check (char_length(auteur) <= 120),
  code text check (code is null or char_length(code) between 4 and 40),
  texte text not null check (char_length(texte) between 1 and 2000),
  cree_le timestamptz not null default now(),
  lu_le timestamptz
);

create index messages_prestataires_fil_idx on public.messages_prestataires (prestataire_id, cree_le);

alter table public.messages_prestataires enable row level security;
revoke all on public.messages_prestataires from anon, authenticated;

-- Forme commune d'un message pour le site.
create function public.message_prestataire_json(m public.messages_prestataires) returns jsonb
language sql immutable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', m.id, 'de', m.de, 'auteur', m.auteur, 'code', m.code,
    'texte', m.texte, 'cree_le', m.cree_le, 'lu_le', m.lu_le)
$$;

-- ---------- Côté prestataire ----------

-- Les 200 derniers messages du fil ; ceux de la coordination passent en « lus ».
create function public.mes_messages() returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_moi public.candidatures_prestataires := public.mon_prestataire();
  v_fil jsonb;
begin
  select coalesce(jsonb_agg(public.message_prestataire_json(m) order by m.cree_le, m.id), '[]')
  into v_fil
  from (
    select * from public.messages_prestataires
    where prestataire_id = v_moi.id
    order by cree_le desc, id desc
    limit 200
  ) m;

  update public.messages_prestataires set lu_le = now()
  where prestataire_id = v_moi.id and de = 'coordination' and lu_le is null;

  return v_fil;
end;
$$;

-- Nombre de messages de la coordination pas encore lus (pastille du menu).
create function public.mes_messages_non_lus() returns integer
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_moi public.candidatures_prestataires := public.mon_prestataire();
begin
  return (select count(*) from public.messages_prestataires
          where prestataire_id = v_moi.id and de = 'coordination' and lu_le is null);
end;
$$;

create function public.prestataire_ecrire(p_texte text, p_code text default null) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_moi public.candidatures_prestataires := public.mon_prestataire();
  v_texte text := btrim(coalesce(p_texte, ''));
  v_code text := nullif(upper(btrim(coalesce(p_code, ''))), '');
  v_message public.messages_prestataires;
begin
  if char_length(v_texte) = 0 then
    raise exception 'message_vide';
  end if;
  if char_length(v_texte) > 2000 then
    raise exception 'message_trop_long';
  end if;
  if v_code is not null and not exists (
    select 1 from public.demandes where code = v_code and prestataire_id = v_moi.id
  ) then
    raise exception 'mission_introuvable';
  end if;
  if (select count(*) from public.messages_prestataires
      where prestataire_id = v_moi.id and de = 'prestataire'
        and cree_le > now() - interval '1 day') >= 100 then
    raise exception 'trop_de_messages';
  end if;

  insert into public.messages_prestataires (prestataire_id, de, auteur, code, texte)
  values (v_moi.id, 'prestataire', v_moi.nom, v_code, v_texte)
  returning * into v_message;
  return public.message_prestataire_json(v_message);
end;
$$;

-- ---------- Côté administration ----------

-- Le fil d'un prestataire ; ses messages passent en « lus ».
create function public.admin_messages_prestataire(p_prestataire uuid) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_fil jsonb;
begin
  perform public.exiger_administrateur();

  select coalesce(jsonb_agg(public.message_prestataire_json(m) order by m.cree_le, m.id), '[]')
  into v_fil
  from (
    select * from public.messages_prestataires
    where prestataire_id = p_prestataire
    order by cree_le desc, id desc
    limit 200
  ) m;

  update public.messages_prestataires set lu_le = now()
  where prestataire_id = p_prestataire and de = 'prestataire' and lu_le is null;

  return v_fil;
end;
$$;

-- Messages des prestataires pas encore lus, par prestataire : { "<id>": 2, ... }.
create function public.admin_messages_non_lus() returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
begin
  perform public.exiger_administrateur();
  return coalesce((
    select jsonb_object_agg(prestataire_id, n)
    from (
      select prestataire_id, count(*) n from public.messages_prestataires
      where de = 'prestataire' and lu_le is null
      group by prestataire_id
    ) t), '{}');
end;
$$;

create function public.admin_ecrire_prestataire(p_prestataire uuid, p_texte text, p_code text default null)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_nom text := public.exiger_administrateur();
  v_texte text := btrim(coalesce(p_texte, ''));
  v_code text := nullif(upper(btrim(coalesce(p_code, ''))), '');
  v_message public.messages_prestataires;
begin
  if char_length(v_texte) = 0 then
    raise exception 'message_vide';
  end if;
  if char_length(v_texte) > 2000 then
    raise exception 'message_trop_long';
  end if;
  if not exists (select 1 from public.candidatures_prestataires where id = p_prestataire and statut = 'acceptee') then
    raise exception 'prestataire_introuvable';
  end if;
  if v_code is not null and not exists (select 1 from public.demandes where code = v_code) then
    raise exception 'mission_introuvable';
  end if;

  insert into public.messages_prestataires (prestataire_id, de, auteur, code, texte)
  values (p_prestataire, 'coordination', v_nom, v_code, v_texte)
  returning * into v_message;
  return public.message_prestataire_json(v_message);
end;
$$;

-- ---------- Droits ----------

revoke all on function public.message_prestataire_json(public.messages_prestataires),
  public.mes_messages(), public.mes_messages_non_lus(), public.prestataire_ecrire(text, text),
  public.admin_messages_prestataire(uuid), public.admin_messages_non_lus(),
  public.admin_ecrire_prestataire(uuid, text, text)
  from public, anon, authenticated;

grant execute on function public.mes_messages(), public.mes_messages_non_lus(), public.prestataire_ecrire(text, text),
  public.admin_messages_prestataire(uuid), public.admin_messages_non_lus(),
  public.admin_ecrire_prestataire(uuid, text, text)
  to authenticated;
