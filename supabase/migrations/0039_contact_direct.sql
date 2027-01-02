-- 0039 : contact direct entre le client et le technicien (maquette « Phase 3 · Paramètres du compte »).
-- À exécuter une seule fois après 0038_organisations_clientes.sql.
--
-- Règle choisie par Hud Hud : il faut les DEUX accords.
--  1. Le client l'accepte dans les paramètres de son compte (il peut le retirer à tout moment).
--  2. Le gérant l'autorise sur un dossier précis.
-- Alors seulement le technicien de ce dossier voit le numéro, et seulement pendant la mission
-- (acceptée, en diagnostic, en cours ou suspendue). Mission terminée ou annulée : le numéro disparaît.
-- Le compte client est retrouvé par le compte du dossier, sinon par son numéro.

alter table public.profils
  add column if not exists contact_direct boolean not null default false,
  add column if not exists contact_direct_le timestamptz;

alter table public.demandes
  add column if not exists contact_direct_par text,
  add column if not exists contact_direct_le timestamptz;

-- Le client du dossier a-t-il donné son accord ?
create or replace function public.accord_contact_direct(d public.demandes) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profils p
    where p.role = 'client' and p.contact_direct
      and (p.user_id = d.compte_id or (d.compte_id is null and p.telephone = d.telephone)));
$$;

-- Le technicien peut-il voir le numéro maintenant ?
create or replace function public.contact_direct_ouvert(d public.demandes) returns boolean
language sql stable security definer set search_path = '' as $$
  select d.contact_direct_le is not null
    and d.prestataire_id is not null
    and d.statut in ('affectee', 'diagnostic', 'en_cours', 'suspendue')
    and public.accord_contact_direct(d);
$$;
revoke all on function public.accord_contact_direct(public.demandes), public.contact_direct_ouvert(public.demandes)
  from public, anon, authenticated;

-- ============================================================================
-- 1. Client : son accord
-- ============================================================================

create or replace function public.mes_parametres() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_p public.profils := public.profil_connecte();
begin
  return jsonb_build_object('contact_direct', v_p.contact_direct, 'contact_direct_le', v_p.contact_direct_le);
end;
$$;

create or replace function public.enregistrer_contact_direct(p_accord boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_p public.profils := public.profil_connecte();
begin
  if p_accord is null then
    raise exception 'saisie_invalide';
  end if;
  update public.profils set contact_direct = p_accord, contact_direct_le = now(), maj_le = now()
  where user_id = v_p.user_id;
end;
$$;

revoke all on function public.mes_parametres(), public.enregistrer_contact_direct(boolean) from public, anon, authenticated;
grant execute on function public.mes_parametres(), public.enregistrer_contact_direct(boolean) to authenticated;

-- ============================================================================
-- 2. Gérant : autorisation sur un dossier
-- ============================================================================

create or replace function public.admin_contact_direct(p_code text, p_autoriser boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_moi text := public.exiger_gerant();
  v_d public.demandes;
begin
  select * into v_d from public.demandes where code = p_code for update;
  if not found then
    raise exception 'dossier_introuvable';
  end if;
  if p_autoriser then
    if not public.accord_contact_direct(v_d) then
      raise exception 'accord_client_absent';
    end if;
    update public.demandes set contact_direct_par = v_moi, contact_direct_le = now() where id = v_d.id;
  else
    update public.demandes set contact_direct_par = null, contact_direct_le = null where id = v_d.id;
  end if;
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_moi, 'CONTACT DIRECT', p_code,
    case when p_autoriser then 'Contact direct autorisé avec le technicien.' else 'Contact direct retiré.' end);
end;
$$;
revoke all on function public.admin_contact_direct(text, boolean) from public, anon, authenticated;
grant execute on function public.admin_contact_direct(text, boolean) to authenticated;

-- Données de l'administration : état du contact direct des dossiers en cours.
alter function public.admin_donnees() rename to admin_donnees_v38;
revoke all on function public.admin_donnees_v38() from public, anon, authenticated;

create function public.admin_donnees() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_r jsonb := public.admin_donnees_v38();
begin
  return v_r || jsonb_build_object(
    'contacts_directs', coalesce((
      select jsonb_agg(jsonb_build_object('code', d.code, 'accord', public.accord_contact_direct(d),
        'par', d.contact_direct_par, 'le', d.contact_direct_le, 'ouvert', public.contact_direct_ouvert(d)))
      from public.demandes d
      where d.statut not in ('terminee', 'annulee')
        and (d.contact_direct_le is not null or public.accord_contact_direct(d))), '[]'));
end;
$$;
revoke all on function public.admin_donnees() from public, anon, authenticated;
grant execute on function public.admin_donnees() to authenticated;

-- ============================================================================
-- 3. Technicien : le numéro, seulement quand tout est réuni
-- ============================================================================

alter function public.mes_missions() rename to mes_missions_v38;
revoke all on function public.mes_missions_v38() from public, anon, authenticated;

create function public.mes_missions() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_r jsonb := public.mes_missions_v38();
  v_moi public.candidatures_prestataires := public.mon_prestataire();
begin
  if jsonb_typeof(v_r->'missions') = 'array' then
    v_r := jsonb_set(v_r, '{missions}', coalesce((
      select jsonb_agg(case when public.contact_direct_ouvert(d)
        then e || jsonb_build_object('telephone_client', d.telephone)
        else e end order by o)
      from jsonb_array_elements(v_r->'missions') with ordinality t(e, o)
      join public.demandes d on d.code = e->>'code' and d.prestataire_id = v_moi.id), '[]'));
  end if;
  return v_r;
end;
$$;
revoke all on function public.mes_missions() from public, anon;
grant execute on function public.mes_missions() to authenticated;
