-- 0025 : la part du technicien est calculée après avoir retiré le prix d'achat des pièces posées.
-- À exécuter une seule fois après 0024_stock_contrats_recus.sql.
--
-- Part = (prix payé − pièces au prix d'achat) × pourcentage du technicien, jamais en dessous de 0.
-- Le pourcentage est gardé sur le dossier à l'encaissement : le changer dans la fiche du technicien ne
-- touche que les encaissements suivants. Si l'équipe corrige les pièces d'un dossier déjà encaissé,
-- la part est recalculée avec ce même pourcentage (le reste dû au technicien suit tout seul).

alter table public.demandes
  add column if not exists part_taux smallint check (part_taux is null or part_taux between 0 and 100);

-- Dossiers déjà encaissés : pourcentage retrouvé à partir de la part figée (calculée sur le prix entier).
update public.demandes
set part_taux = least(100, greatest(0, round(part_prestataire * 100.0 / montant_confirme)))
where part_prestataire is not null and part_taux is null and coalesce(montant_confirme, 0) > 0;

create or replace function public.cout_pieces_dossier(p_demande uuid) returns integer
language sql stable
set search_path = ''
as $$
  select coalesce(sum(quantite * prix_achat), 0)::integer from public.pieces_dossiers where demande_id = p_demande;
$$;

create or replace function public.part_apres_pieces(p_demande uuid, p_montant integer, p_taux integer) returns integer
language sql stable
set search_path = ''
as $$
  select round(greatest(coalesce(p_montant, 0) - public.cout_pieces_dossier(p_demande), 0) * coalesce(p_taux, 70) / 100.0)::integer;
$$;

revoke all on function public.cout_pieces_dossier(uuid) from public, anon, authenticated;
revoke all on function public.part_apres_pieces(uuid, integer, integer) from public, anon, authenticated;

-- Encaissement de la réparation : part fixée sur le prix payé moins les pièces.
create or replace function public.admin_paiement(p_code text, p_moyen text) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_nom text := public.exiger_administrateur();
  v_d public.demandes;
  v_moyen text := nullif(btrim(coalesce(p_moyen, '')), '');
  v_annee integer := extract(year from now() at time zone 'Africa/Dakar');
  v_rang integer;
  v_numero text;
  v_taux integer;
  v_part integer;
  v_pieces integer;
begin
  if v_moyen is not null and v_moyen not in ('especes', 'wave', 'orange_money') then
    raise exception 'moyen_invalide';
  end if;
  select * into v_d from public.demandes where code = p_code for update;
  if not found then
    raise exception 'dossier_introuvable';
  end if;
  if v_moyen is not distinct from v_d.paiement_moyen then
    return;
  end if;
  if v_moyen is not null and (v_d.statut <> 'terminee' or v_d.montant_confirme is null) then
    raise exception 'paiement_impossible';
  end if;

  v_numero := v_d.recu_numero;
  if v_moyen is not null and v_numero is null then
    insert into public.compteurs_recus as c values (v_annee, 1)
    on conflict (annee) do update set dernier = c.dernier + 1
    returning dernier into v_rang;
    v_numero := 'REC-' || v_annee || '-' || lpad(v_rang::text, 4, '0');
  end if;

  if v_moyen is not null and v_d.prestataire_id is not null then
    if v_d.paiement_moyen is not null and v_d.part_prestataire is not null then
      -- Simple changement de moyen de paiement : la part ne bouge pas.
      v_part := v_d.part_prestataire;
      v_taux := v_d.part_taux;
    else
      select part_pourcent into v_taux from public.candidatures_prestataires where id = v_d.prestataire_id;
      v_taux := coalesce(v_taux, 70);
      v_part := public.part_apres_pieces(v_d.id, v_d.montant_confirme, v_taux);
    end if;
  end if;
  v_pieces := public.cout_pieces_dossier(v_d.id);

  update public.demandes set
    paiement_moyen = v_moyen,
    paiement_le = case
      when v_moyen is null then null
      when v_d.paiement_moyen is not null then v_d.paiement_le
      else now()
    end,
    recu_numero = v_numero,
    part_prestataire = v_part,
    part_taux = case when v_part is null then null else v_taux end
  where id = v_d.id;

  insert into public.journal_admin (acteur, action, cible, details)
  values (v_nom, 'PAIEMENT', v_d.code, case
    when v_moyen is null then 'Encaissement de l''intervention annulé.'
    else 'Intervention encaissée : ' || public.montant_fr(v_d.montant_confirme) || ' FCFA (' ||
      case v_moyen when 'especes' then 'espèces' when 'wave' then 'Wave' else 'Orange Money' end ||
      '). Reçu ' || v_numero || '.' ||
      case when v_part is not null then ' Part du technicien : ' || public.montant_fr(v_part) || ' FCFA' ||
        case when v_pieces > 0 then ' (' || v_taux || ' % après ' || public.montant_fr(v_pieces) || ' FCFA de pièces).' else '.' end
      else '' end
  end);
end;
$$;

revoke all on function public.admin_paiement(text, text) from public, anon, authenticated;
grant execute on function public.admin_paiement(text, text) to authenticated;

-- Pièces corrigées sur un dossier déjà encaissé : la part suit, avec le pourcentage gardé sur le dossier.
create or replace function public.recalculer_part_apres_pieces() returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_id uuid := coalesce(new.demande_id, old.demande_id);
  v_d public.demandes;
  v_part integer;
begin
  select * into v_d from public.demandes where id = v_id;
  if not found or v_d.paiement_moyen is null or v_d.part_prestataire is null then
    return null;
  end if;
  v_part := public.part_apres_pieces(v_d.id, v_d.montant_confirme, coalesce(v_d.part_taux, 70));
  if v_part is distinct from v_d.part_prestataire then
    update public.demandes set part_prestataire = v_part where id = v_d.id;
    insert into public.journal_admin (acteur, action, cible, details)
    values ('Système', 'PART PRESTATAIRE', v_d.code,
      'Pièces modifiées après l''encaissement : part du technicien ' || public.montant_fr(v_d.part_prestataire) ||
      ' → ' || public.montant_fr(v_part) || ' FCFA.');
  end if;
  return null;
end;
$$;

revoke all on function public.recalculer_part_apres_pieces() from public, anon, authenticated;

drop trigger if exists pieces_dossiers_part on public.pieces_dossiers;
create trigger pieces_dossiers_part
after insert or update or delete on public.pieces_dossiers
for each row execute function public.recalculer_part_apres_pieces();

-- Dossiers déjà encaissés qui ont des pièces : part remise au calcul après pièces.
update public.demandes d
set part_prestataire = public.part_apres_pieces(d.id, d.montant_confirme, coalesce(d.part_taux, 70))
where d.part_prestataire is not null
  and exists (select 1 from public.pieces_dossiers x where x.demande_id = d.id);
