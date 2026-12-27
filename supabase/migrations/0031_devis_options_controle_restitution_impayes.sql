-- 0031 : devis à plusieurs choix, contrôle avant restitution, bon de restitution signé, relance des impayés.
-- À exécuter une fois, après 0030.

-- ============================================================================
-- 1. Devis à plusieurs choix (3 options au plus), le client choisit en ligne
-- ============================================================================

-- devis_options : [{"libelle": "Pièce d'origine", "montant": 85000, "lignes": [...] | null}, ...] (2 ou 3).
-- devis_choix : rang (1, 2 ou 3) de l'option choisie par le client.
alter table public.demandes
  add column if not exists devis_options jsonb,
  add column if not exists devis_choix smallint check (devis_choix between 1 and 3);

-- Un prix changé à la main (ni nouvelles options, ni choix du client) : les options ne valent plus.
create or replace function public.demandes_options_devis() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.montant_confirme is distinct from old.montant_confirme
    and new.devis_options is not distinct from old.devis_options
    and new.devis_choix is not distinct from old.devis_choix then
    new.devis_options := null;
    new.devis_choix := null;
  end if;
  return new;
end;
$$;
drop trigger if exists demandes_options_devis on public.demandes;
create trigger demandes_options_devis before update of montant_confirme on public.demandes
  for each row execute function public.demandes_options_devis();
revoke all on function public.demandes_options_devis() from public, anon, authenticated;

-- Lignes d'une option : même contrôle que admin_devis_lignes (0029). Rend les lignes propres ou null.
create or replace function public.lignes_devis_propres(p_lignes jsonb, p_total integer) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  v_l jsonb;
  v_propres jsonb := '[]'::jsonb;
  v_somme integer := 0;
  v_montant integer;
begin
  if p_lignes is null or jsonb_typeof(p_lignes) = 'null' or (jsonb_typeof(p_lignes) = 'array' and jsonb_array_length(p_lignes) = 0) then
    return null;
  end if;
  if jsonb_typeof(p_lignes) <> 'array' or jsonb_array_length(p_lignes) > 15 then
    raise exception 'options_invalides';
  end if;
  for v_l in select * from jsonb_array_elements(p_lignes) loop
    begin
      v_montant := (v_l->>'montant')::integer;
    exception when others then
      raise exception 'options_invalides';
    end;
    if coalesce(v_l->>'type', '') not in ('main_oeuvre', 'piece', 'deplacement', 'autre')
      or char_length(btrim(coalesce(v_l->>'libelle', ''))) not between 2 and 80
      or v_montant is null or v_montant not between 0 and 10000000 then
      raise exception 'options_invalides';
    end if;
    v_somme := v_somme + v_montant;
    v_propres := v_propres || jsonb_build_array(jsonb_build_object(
      'type', v_l->>'type', 'libelle', btrim(v_l->>'libelle'), 'montant', v_montant));
  end loop;
  if v_somme <> p_total then
    raise exception 'options_invalides';
  end if;
  return v_propres;
end;
$$;
revoke all on function public.lignes_devis_propres(jsonb, integer) from public, anon, authenticated;

-- Équipe : propose 2 ou 3 options. Le prix du dossier devient celui de la 1re, en attendant le choix du client.
-- Liste vide : les options sont retirées, le prix ne change pas.
create or replace function public.admin_devis_options(p_code text, p_options jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_nom text := public.exiger_administrateur();
  v_d public.demandes;
  v_o jsonb;
  v_propres jsonb := '[]'::jsonb;
  v_montant integer;
  v_libelle text;
begin
  select * into v_d from public.demandes where code = p_code;
  if not found then
    raise exception 'dossier_introuvable';
  end if;
  if v_d.statut in ('terminee', 'annulee') or v_d.paiement_moyen is not null or v_d.demande_origine is not null then
    raise exception 'devis_clos';
  end if;
  if p_options is null or jsonb_typeof(p_options) <> 'array' then
    raise exception 'options_invalides';
  end if;
  if jsonb_array_length(p_options) = 0 then
    update public.demandes set devis_options = null, devis_choix = null where id = v_d.id;
    insert into public.journal_admin (acteur, action, cible, details) values (v_nom, 'DEVIS', p_code, 'Options du devis retirées.');
    return;
  end if;
  if jsonb_array_length(p_options) not between 2 and 3 then
    raise exception 'options_invalides';
  end if;
  for v_o in select * from jsonb_array_elements(p_options) loop
    begin
      v_montant := (v_o->>'montant')::integer;
    exception when others then
      raise exception 'options_invalides';
    end;
    v_libelle := btrim(coalesce(v_o->>'libelle', ''));
    if char_length(v_libelle) not between 2 and 60 or v_montant is null or v_montant not between 1 and 10000000 then
      raise exception 'options_invalides';
    end if;
    v_propres := v_propres || jsonb_build_array(jsonb_build_object(
      'libelle', v_libelle, 'montant', v_montant, 'lignes', public.lignes_devis_propres(v_o->'lignes', v_montant)));
  end loop;
  v_montant := (v_propres->0->>'montant')::integer;
  if v_montant is distinct from v_d.montant_confirme then
    perform public.admin_maj_demande(p_code, jsonb_build_object('montant', v_montant), 'Devis à plusieurs choix');
  end if;
  -- Nouveau devis : la réponse précédente est effacée (le prix n'a peut-être pas changé).
  update public.demandes set devis_options = v_propres, devis_choix = null, devis_lignes = v_propres->0->'lignes',
    devis_reponse = null, devis_repondu_le = null, devis_montant = null, devis_motif = '', devis_rappel = false
  where id = v_d.id;
  update public.demandes set devis_lignes = null where id = v_d.id and jsonb_typeof(devis_lignes) = 'null';
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_nom, 'DEVIS', p_code, 'Devis à ' || jsonb_array_length(v_propres) || ' choix : '
    || (select string_agg(o->>'libelle' || ' ' || public.montant_fr((o->>'montant')::integer) || ' FCFA', ' · ')
        from jsonb_array_elements(v_propres) o) || '.');
end;
$$;
revoke all on function public.admin_devis_options(text, jsonb) from public, anon, authenticated;
grant execute on function public.admin_devis_options(text, jsonb) to authenticated;

-- Client (code du dossier comme clé) : choisit une option et accepte le devis.
create or replace function public.choisir_devis(p_code text, p_choix integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_d public.demandes;
  v_o jsonb;
begin
  select * into v_d from public.demandes where code = upper(btrim(coalesce(p_code, ''))) for update;
  if not found then
    raise exception 'dossier_introuvable';
  end if;
  if v_d.devis_options is null then
    raise exception 'pas_d_options';
  end if;
  if v_d.statut in ('terminee', 'annulee') then
    raise exception 'devis_clos';
  end if;
  if v_d.devis_reponse is not null then
    raise exception 'devis_deja_repondu';
  end if;
  if p_choix is null or p_choix < 1 or p_choix > jsonb_array_length(v_d.devis_options) then
    raise exception 'choix_invalide';
  end if;
  v_o := v_d.devis_options->(p_choix - 1);
  update public.demandes set montant_confirme = (v_o->>'montant')::integer, devis_choix = p_choix,
    devis_lignes = case when jsonb_typeof(v_o->'lignes') = 'array' then v_o->'lignes' end
  where id = v_d.id;
  insert into public.journal_admin (acteur, action, cible, details)
  values ('Client', 'DEVIS', v_d.code, 'Option choisie : ' || (v_o->>'libelle') || '.');
  perform public.repondre_devis(v_d.code, 'acceptee');
end;
$$;
revoke all on function public.choisir_devis(text, integer) from public;
grant execute on function public.choisir_devis(text, integer) to anon, authenticated;

-- Accepter « le » devis sans choisir n'a pas de sens quand il y a des options.
alter function public.repondre_devis(text, text, text, boolean) rename to repondre_devis_v30;
revoke all on function public.repondre_devis_v30(text, text, text, boolean) from public, anon, authenticated;

create function public.repondre_devis(p_code text, p_reponse text, p_motif text default '', p_rappel boolean default false)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_reponse = 'acceptee' and exists (
    select 1 from public.demandes where code = upper(btrim(coalesce(p_code, ''))) and devis_options is not null and devis_choix is null) then
    raise exception 'choix_requis';
  end if;
  perform public.repondre_devis_v30(p_code, p_reponse, p_motif, p_rappel);
end;
$$;
revoke all on function public.repondre_devis(text, text, text, boolean) from public;
grant execute on function public.repondre_devis(text, text, text, boolean) to anon, authenticated;

-- Pas d'acompte tant que le client n'a pas choisi son option (le prix n'est pas encore connu).
create or replace function public.acompte_du(p_d public.demandes) returns integer
language sql stable security definer set search_path = '' as $$
  select case when coalesce(p_d.montant_confirme, 0) >= 50000 and p_d.demande_origine is null
    and not (p_d.devis_options is not null and p_d.devis_choix is null)
    and not exists (select 1 from public.clients_mensuels c where c.telephone = p_d.telephone and c.actif)
    then (ceil(p_d.montant_confirme * 0.3 / 100.0) * 100)::integer else 0 end;
$$;
revoke all on function public.acompte_du(public.demandes) from public, anon, authenticated;

-- ============================================================================
-- 2. Contrôle avant restitution : le technicien coche la liste avant de terminer (bloquant)
-- ============================================================================

-- controle : [{"point": "Allumage", "etat": "ok" | "nv", "note": "..."}] ; « nv » = non vérifiable, raison écrite.
alter table public.demandes add column if not exists controle jsonb;

create or replace function public.controle_propre(p_controle jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  v_c jsonb;
  v_propres jsonb := '[]'::jsonb;
  v_point text;
  v_note text;
begin
  if p_controle is null or jsonb_typeof(p_controle) <> 'array' or jsonb_array_length(p_controle) = 0 then
    raise exception 'controle_requis';
  end if;
  if jsonb_array_length(p_controle) not between 3 and 12 then
    raise exception 'controle_invalide';
  end if;
  for v_c in select * from jsonb_array_elements(p_controle) loop
    v_point := btrim(coalesce(v_c->>'point', ''));
    v_note := left(btrim(coalesce(v_c->>'note', '')), 120);
    if char_length(v_point) not between 2 and 60 or coalesce(v_c->>'etat', '') not in ('ok', 'nv') then
      raise exception 'controle_invalide';
    end if;
    if v_c->>'etat' = 'nv' and char_length(v_note) < 3 then
      raise exception 'controle_raison';
    end if;
    v_propres := v_propres || jsonb_build_array(jsonb_build_object('point', v_point, 'etat', v_c->>'etat',
      'note', case when v_c->>'etat' = 'nv' then v_note else '' end));
  end loop;
  return v_propres;
end;
$$;
revoke all on function public.controle_propre(jsonb) from public, anon, authenticated;

alter function public.prestataire_agir(text, text, jsonb) rename to prestataire_agir_v30;
revoke all on function public.prestataire_agir_v30(text, text, jsonb) from public, anon, authenticated;

create function public.prestataire_agir(p_code text, p_action text, p_valeurs jsonb default '{}')
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_controle jsonb;
begin
  -- Le rapport et la signature sont vérifiés d'abord ; une liste absente annule tout (même transaction).
  perform public.prestataire_agir_v30(p_code, p_action, p_valeurs);
  if p_action = 'terminer' then
    v_controle := public.controle_propre(p_valeurs->'controle');
    update public.demandes set controle = v_controle where code = p_code;
  end if;
end;
$$;
revoke all on function public.prestataire_agir(text, text, jsonb) from public, anon;
grant execute on function public.prestataire_agir(text, text, jsonb) to authenticated;

-- ============================================================================
-- 3. Bon de restitution : signature du client (ou refus écrit) avant de rendre un appareil de l'atelier
-- ============================================================================

alter table public.demandes
  add column if not exists restitution_le timestamptz,
  add column if not exists restitution_nom text check (char_length(restitution_nom) <= 80),
  add column if not exists restitution_refus text check (char_length(restitution_refus) <= 300),
  add column if not exists restitution_accessoires jsonb,
  add column if not exists restitution_par text;

-- Image de la signature à part, comme pour le bon d'intervention (jamais lue par le client).
create table if not exists public.signatures_restitutions (
  demande_id uuid primary key references public.demandes (id) on delete cascade,
  image text not null check (image like 'data:image/png;base64,%' and char_length(image) between 100 and 200000),
  cree_le timestamptz not null default now()
);
alter table public.signatures_restitutions enable row level security;
revoke all on public.signatures_restitutions from anon, authenticated;

-- Appareil déposé ou livré : on ne le marque « rendu » qu'avec le bon de restitution.
create or replace function public.demandes_exiger_restitution() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.restitue and not old.restitue and new.mode in ('depot', 'livraison') and new.restitution_le is null then
    raise exception 'restitution_requise';
  end if;
  if not new.restitue and old.restitue then
    new.restitution_le := null;
    new.restitution_nom := null;
    new.restitution_refus := null;
    new.restitution_accessoires := null;
    new.restitution_par := null;
  end if;
  return new;
end;
$$;
drop trigger if exists demandes_exiger_restitution on public.demandes;
create trigger demandes_exiger_restitution before update of restitue on public.demandes
  for each row execute function public.demandes_exiger_restitution();
revoke all on function public.demandes_exiger_restitution() from public, anon, authenticated;

-- p_valeurs : {"signature": "data:image/png;base64,…", "signataire": "Nom", "sans_signature": "raison", "accessoires": ["Chargeur"]}
create or replace function public.admin_restitution(p_code text, p_valeurs jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_nom text := public.exiger_administrateur();
  v_d public.demandes;
  v_image text := coalesce(p_valeurs->>'signature', '');
  v_signataire text := left(btrim(coalesce(p_valeurs->>'signataire', '')), 80);
  v_refus text := btrim(coalesce(p_valeurs->>'sans_signature', ''));
  v_acc jsonb := coalesce(p_valeurs->'accessoires', '[]'::jsonb);
begin
  select * into v_d from public.demandes where code = p_code for update;
  if not found then
    raise exception 'dossier_introuvable';
  end if;
  if v_d.restitue then
    raise exception 'deja_restitue';
  end if;
  if v_d.statut not in ('terminee', 'annulee') then
    raise exception 'pas_termine';
  end if;
  if jsonb_typeof(v_acc) <> 'array' or jsonb_array_length(v_acc) > 12
    or exists (select 1 from jsonb_array_elements(v_acc) a where jsonb_typeof(a) <> 'string' or char_length(a #>> '{}') not between 1 and 60) then
    raise exception 'restitution_invalide';
  end if;
  if v_image <> '' then
    if v_image not like 'data:image/png;base64,%' or char_length(v_image) not between 100 and 200000 then
      raise exception 'signature_invalide';
    end if;
  elsif char_length(v_refus) not between 5 and 300 then
    raise exception 'signature_requise';
  end if;
  if v_image <> '' then
    insert into public.signatures_restitutions (demande_id, image) values (v_d.id, v_image)
    on conflict (demande_id) do update set image = excluded.image, cree_le = now();
  else
    delete from public.signatures_restitutions where demande_id = v_d.id;
  end if;
  update public.demandes set restitution_le = now(), restitution_nom = case when v_image <> '' then nullif(v_signataire, '') end,
    restitution_refus = case when v_image = '' then v_refus end, restitution_accessoires = v_acc, restitution_par = v_nom
  where id = v_d.id;
  perform public.admin_maj_demande(p_code, '{"restitue": true}'::jsonb,
    case when v_image <> '' then 'Appareil rendu au client, bon de restitution signé.'
      else 'Appareil rendu sans signature : ' || v_refus end);
end;
$$;
revoke all on function public.admin_restitution(text, jsonb) from public, anon, authenticated;
grant execute on function public.admin_restitution(text, jsonb) to authenticated;

create or replace function public.admin_signature_restitution(p_code text) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  v_image text;
begin
  perform public.exiger_administrateur();
  select s.image into v_image from public.signatures_restitutions s join public.demandes d on d.id = s.demande_id where d.code = p_code;
  return v_image;
end;
$$;
revoke all on function public.admin_signature_restitution(text) from public, anon, authenticated;
grant execute on function public.admin_signature_restitution(text) to authenticated;

-- ============================================================================
-- 4. Relance des impayés (gérant seul)
-- ============================================================================

-- Clé : « dossier:CODE » ou « facture:FM-AAAA-NNNN » ; la date de la dernière relance.
create table if not exists public.relances_impayes (
  cle text primary key check (cle ~ '^(dossier|facture):'),
  relance_le timestamptz not null default now(),
  par text not null default '',
  fois integer not null default 1
);
alter table public.relances_impayes enable row level security;
revoke all on public.relances_impayes from anon, authenticated;

create or replace function public.admin_relance_impaye(p_cle text, p_relance boolean default true) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_nom text := public.exiger_gerant();
begin
  if p_cle is null or not (
    (p_cle like 'dossier:%' and exists (select 1 from public.demandes where code = substr(p_cle, 9) and paiement_moyen is null))
    or (p_cle like 'facture:%' and exists (select 1 from public.factures_mensuelles where numero = substr(p_cle, 9) and paiement_moyen is null))) then
    raise exception 'relance_invalide';
  end if;
  if p_relance then
    insert into public.relances_impayes (cle, par) values (p_cle, v_nom)
    on conflict (cle) do update set relance_le = now(), par = excluded.par, fois = public.relances_impayes.fois + 1;
    insert into public.journal_admin (acteur, action, cible, details) values (v_nom, 'RELANCE', substr(p_cle, 9), 'Client relancé pour un impayé.');
  else
    delete from public.relances_impayes where cle = p_cle;
  end if;
end;
$$;
revoke all on function public.admin_relance_impaye(text, boolean) from public, anon, authenticated;
grant execute on function public.admin_relance_impaye(text, boolean) to authenticated;

-- ============================================================================
-- 5. Lectures : suivi du client, missions du technicien, administration
-- ============================================================================

alter function public.consulter_dossier(text) rename to consulter_dossier_v30;
revoke all on function public.consulter_dossier_v30(text) from public, anon, authenticated;

-- Suivi : options du devis et choix, contrôle avant restitution, appareil rendu (ni image, ni raison du refus).
create function public.consulter_dossier(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_r jsonb := public.consulter_dossier_v30(p_code);
  v_d public.demandes;
begin
  if v_r is null then
    return null;
  end if;
  select * into v_d from public.demandes where code = v_r->>'code';
  if v_d.devis_options is not null then
    v_r := v_r || jsonb_build_object('devis_options', v_d.devis_options, 'devis_choix', v_d.devis_choix);
  end if;
  if v_d.controle is not null then
    v_r := v_r || jsonb_build_object('controle', v_d.controle);
  end if;
  if v_d.restitution_le is not null then
    v_r := v_r || jsonb_build_object('restitution', jsonb_build_object(
      'le', v_d.restitution_le, 'nom', v_d.restitution_nom, 'refus', v_d.restitution_refus is not null,
      'accessoires', coalesce(v_d.restitution_accessoires, '[]'::jsonb)));
  end if;
  return v_r;
end;
$$;
revoke all on function public.consulter_dossier(text) from public;
grant execute on function public.consulter_dossier(text) to anon, authenticated;

alter function public.mes_missions() rename to mes_missions_v30;
revoke all on function public.mes_missions_v30() from public, anon, authenticated;

-- Technicien : l'option choisie par le client et la liste de contrôle déjà envoyée.
create function public.mes_missions() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_r jsonb := public.mes_missions_v30();
  v_moi public.candidatures_prestataires := public.mon_prestataire();
begin
  if jsonb_typeof(v_r->'missions') = 'array' then
    v_r := jsonb_set(v_r, '{missions}', coalesce((
      select jsonb_agg(e || jsonb_build_object(
        'option_choisie', case when d.devis_choix is not null then d.devis_options->(d.devis_choix - 1)->>'libelle' end,
        'options_en_attente', d.devis_options is not null and d.devis_choix is null,
        'controle', d.controle) order by o)
      from jsonb_array_elements(v_r->'missions') with ordinality t(e, o)
      join public.demandes d on d.code = e->>'code' and d.prestataire_id = v_moi.id), '[]'));
  end if;
  return v_r;
end;
$$;
revoke all on function public.mes_missions() from public, anon, authenticated;
grant execute on function public.mes_missions() to authenticated;

alter function public.admin_donnees() rename to admin_donnees_v30;
revoke all on function public.admin_donnees_v30() from public, anon, authenticated;

-- Les colonnes des demandes (options, contrôle, restitution) passent déjà ; le gérant reçoit en plus les relances.
create function public.admin_donnees() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_r jsonb := public.admin_donnees_v30();
begin
  if v_r->>'role' is distinct from 'gerant' then
    return v_r;
  end if;
  return v_r || jsonb_build_object('relances_impayes', coalesce((
    select jsonb_agg(jsonb_build_object('cle', r.cle, 'le', r.relance_le, 'par', r.par, 'fois', r.fois))
    from public.relances_impayes r where r.relance_le > now() - interval '120 days'), '[]'));
end;
$$;
revoke all on function public.admin_donnees() from public, anon, authenticated;
grant execute on function public.admin_donnees() to authenticated;
