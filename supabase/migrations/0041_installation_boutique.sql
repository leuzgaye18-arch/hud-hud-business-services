-- ============================================================================
-- 0041 · Achat en boutique avec installation : un dossier à affecter
--
-- Une commande « Livraison avec installation » crée aussi un dossier d'intervention sur place,
-- relié à la commande. L'équipe l'affecte à un technicien comme une réparation ; le client le
-- suit avec son code, comme ses autres demandes ; tout passe dans l'historique commun (0040).
-- - Le type d'appareil suit la catégorie du produit le plus cher de la commande.
-- - Le prix de l'installation reste « à confirmer » : le gérant le fixe ensuite, comme un devis.
-- - Commande annulée : le dossier d'installation est annulé s'il n'est pas terminé.
-- ============================================================================

insert into public.appareils (id, nom, service, estimation_min, estimation_max)
values ('installation-materiel', 'Matériel acheté chez Hud Hud', 'Installation de matériel', 0, 0)
on conflict (id) do nothing;

alter table public.demandes
  add column if not exists commande_id uuid references public.commandes (id) on delete set null;
create unique index if not exists demandes_commande_idx on public.demandes (commande_id) where commande_id is not null;

-- Catégorie de la boutique → type d'appareil des dossiers (et donc métier du technicien).
create or replace function public.appareil_installation(p_rubrique text) returns text
language sql immutable set search_path = '' as $$
  select case
    when p_rubrique in ('kits-videosurveillance') then 'camera'
    when p_rubrique in ('box-routeurs', 'switches-cablage') then 'reseau-wifi'
    when p_rubrique in ('alarmes', 'accessoires-domotique', 'thermostats-capteurs', 'ampoules-prises', 'assistants-vocaux',
      'stations-solaires', 'multiprises') then 'domotique-onduleur'
    when p_rubrique in ('imprimantes') then 'imprimante'
    when p_rubrique in ('caisses-paiement', 'telephonie-pro') then 'maintenance-tpe'
    when p_rubrique in ('ordinateurs-bureau', 'ordinateurs-portables', 'accessoires-informatiques', 'stockage-composants')
      then 'ordinateur-de-bureau'
    when p_rubrique in ('gros-electromenager', 'petit-electromenager') then 'electromenager'
    else 'installation-materiel' end;
$$;
revoke all on function public.appareil_installation(text) from public, anon, authenticated;

-- ---------- La commande crée le dossier ----------
alter function public.creer_commande(text, text, text, text, text, text, text, text, jsonb, text) rename to creer_commande_v40;
revoke all on function public.creer_commande_v40(text, text, text, text, text, text, text, text, jsonb, text) from public, anon, authenticated;

create function public.creer_commande(
  p_nom text, p_telephone text, p_mode text, p_zone text, p_adresse text, p_creneau text, p_note text,
  p_moyen text, p_articles jsonb, p_code text default ''
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_r jsonb := public.creer_commande_v40(p_nom, p_telephone, p_mode, p_zone, p_adresse, p_creneau, p_note, p_moyen, p_articles, p_code);
  v_c public.commandes;
  v_annee integer := extract(year from now() at time zone 'Africa/Dakar');
  v_numero integer;
  v_code text;
  v_appareil text;
  v_liste text;
begin
  if p_mode <> 'installation' then
    return v_r;
  end if;
  select * into v_c from public.commandes where numero = v_r->>'numero';

  select public.appareil_installation(p.sous_rubrique) into v_appareil
  from public.lignes_commande l join public.produits p on p.id = l.produit_id
  where l.commande_id = v_c.id order by l.prix_unitaire * l.quantite desc limit 1;
  select string_agg(l.quantite || ' × ' || l.nom_produit, ', ' order by l.nom_produit) into v_liste
  from public.lignes_commande l where l.commande_id = v_c.id;

  insert into public.compteurs_demandes as c values (v_annee, 1)
  on conflict (annee) do update set dernier = c.dernier + 1
  returning dernier into v_numero;
  v_code := 'HH-' || v_annee || '-' || lpad(v_numero::text, greatest(4, length(v_numero::text)), '0')
    || '-' || public.suffixe_aleatoire();

  insert into public.demandes
    (code, appareil_id, zone, telephone, detail, photo, estimation_min, estimation_max, mode, creneau, commande_id)
  values
    (v_code, coalesce(v_appareil, 'installation-materiel'), v_c.zone, v_c.telephone,
     left('Installation de la commande ' || v_c.numero || ' : ' || coalesce(v_liste, '')
       || case when v_c.adresse <> '' then E'\nAdresse : ' || v_c.adresse else '' end
       || case when v_c.note <> '' then E'\nNote du client : ' || v_c.note else '' end, 1000),
     -- Pas de photo : un repère unique tient la place exigée par la table.
     'installation/' || v_code, 0, 0, 'sur_place', v_c.creneau, v_c.id);

  insert into public.suivi_evenements (demande_id, etape, texte, cree_le)
  select id, 1, 'Installation demandée avec la commande ' || v_c.numero
    || '. Hud Hud vous appelle pour fixer le créneau et le tarif d’installation.', clock_timestamp()
  from public.demandes where code = v_code;

  return v_r || jsonb_build_object('installation', v_code);
end;
$$;
revoke all on function public.creer_commande(text, text, text, text, text, text, text, text, jsonb, text) from public;
grant execute on function public.creer_commande(text, text, text, text, text, text, text, text, jsonb, text) to anon, authenticated;

-- ---------- Commande annulée : l'installation aussi ----------
create or replace function public.commandes_annuler_installation() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.statut = 'annulee' and old.statut is distinct from 'annulee' then
    update public.demandes set statut = 'annulee'
    where commande_id = new.id and statut not in ('terminee', 'annulee');
  end if;
  return null;
end;
$$;
revoke all on function public.commandes_annuler_installation() from public, anon, authenticated;
drop trigger if exists commandes_annuler_installation on public.commandes;
create trigger commandes_annuler_installation after update of statut on public.commandes
  for each row execute function public.commandes_annuler_installation();

-- ---------- Ce que voit chacun ----------
-- Page de suivi : la commande d'origine.
alter function public.consulter_dossier(text) rename to consulter_dossier_v40;
revoke all on function public.consulter_dossier_v40(text) from public, anon, authenticated;
create function public.consulter_dossier(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_r jsonb := public.consulter_dossier_v40(p_code);
begin
  if v_r is null then
    return null;
  end if;
  return v_r || coalesce((
    select jsonb_build_object('commande', c.numero)
    from public.demandes d join public.commandes c on c.id = d.commande_id
    where d.code = v_r->>'code'), '{}'::jsonb);
end;
$$;
revoke all on function public.consulter_dossier(text) from public;
grant execute on function public.consulter_dossier(text) to anon, authenticated;

-- Espace client : quelle commande a quel dossier d'installation.
alter function public.mon_espace() rename to mon_espace_v40;
revoke all on function public.mon_espace_v40() from public, anon, authenticated;
create function public.mon_espace() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_r jsonb := public.mon_espace_v40();
begin
  if v_r is null then
    return null;
  end if;
  return v_r || jsonb_build_object('installations', coalesce((
    select jsonb_agg(jsonb_build_object('numero', c.numero, 'code', d.code, 'statut', d.statut) order by d.creee_le desc)
    from public.demandes d join public.commandes c on c.id = d.commande_id
    where d.compte_id = (select auth.uid())
       or c.telephone in (select p.telephone from public.profils p where p.user_id = (select auth.uid()))), '[]'::jsonb));
end;
$$;
revoke all on function public.mon_espace() from public, anon;
grant execute on function public.mon_espace() to authenticated;

-- Équipe : le même lien, dans les deux sens.
alter function public.admin_donnees() rename to admin_donnees_v40;
revoke all on function public.admin_donnees_v40() from public, anon, authenticated;
create function public.admin_donnees() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_r jsonb := public.admin_donnees_v40();
begin
  return v_r || jsonb_build_object('installations', coalesce((
    select jsonb_agg(jsonb_build_object('numero', c.numero, 'code', d.code, 'statut', d.statut))
    from public.demandes d join public.commandes c on c.id = d.commande_id), '[]'::jsonb));
end;
$$;
revoke all on function public.admin_donnees() from public, anon;
grant execute on function public.admin_donnees() to authenticated;

-- Pas de frais de diagnostic pour l'installation d'une commande de la boutique, même annulée.
create or replace function public.diagnostic_du(p_d public.demandes) returns integer
language sql stable set search_path = '' as $$
  select case when p_d.statut = 'annulee' and p_d.montant_confirme is not null and p_d.demande_origine is null
      and p_d.commande_id is null
    then coalesce(p_d.diagnostic_montant, public.frais_diagnostic(p_d)) else 0 end;
$$;
revoke all on function public.diagnostic_du(public.demandes) from public, anon, authenticated;
