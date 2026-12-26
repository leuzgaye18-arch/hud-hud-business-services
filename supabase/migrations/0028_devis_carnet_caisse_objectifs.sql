-- 0028 : devis accepté en ligne, carnet de l'appareil (rappel d'entretien), caisse du jour,
-- renouvellement des contrats entreprises, objectifs des techniciens.
-- Le rapport sans réseau est entièrement dans le site (téléphone du technicien) : rien en base.

-- ============================================================================
-- 1. Devis accepté ou refusé en ligne par le client
-- ============================================================================

alter table public.demandes
  add column if not exists devis_reponse text check (devis_reponse in ('acceptee', 'refusee')),
  add column if not exists devis_repondu_le timestamptz,
  add column if not exists devis_montant integer,
  add column if not exists devis_motif text not null default '' check (char_length(devis_motif) <= 300),
  add column if not exists devis_rappel boolean not null default false;

-- Un nouveau prix est un nouveau devis : la réponse précédente est effacée.
create function public.demandes_nouveau_devis() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.montant_confirme is distinct from old.montant_confirme then
    new.devis_reponse := null;
    new.devis_repondu_le := null;
    new.devis_montant := null;
    new.devis_motif := '';
    new.devis_rappel := false;
  end if;
  return new;
end;
$$;
create trigger demandes_nouveau_devis before update of montant_confirme on public.demandes
  for each row execute function public.demandes_nouveau_devis();

-- Le code du dossier (avec son suffixe au hasard) sert de clé, comme pour le suivi.
create function public.repondre_devis(p_code text, p_reponse text, p_motif text default '', p_rappel boolean default false)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_d public.demandes;
  v_motif text := left(btrim(coalesce(p_motif, '')), 300);
  v_rappel boolean := p_reponse = 'refusee' and coalesce(p_rappel, false);
begin
  if p_reponse is null or p_reponse not in ('acceptee', 'refusee') then
    raise exception 'reponse_invalide';
  end if;
  select * into v_d from public.demandes where code = upper(btrim(coalesce(p_code, ''))) for update;
  if not found then
    raise exception 'dossier_introuvable';
  end if;
  if v_d.montant_confirme is null or v_d.demande_origine is not null then
    raise exception 'pas_de_devis';
  end if;
  if v_d.statut in ('terminee', 'annulee') then
    raise exception 'devis_clos';
  end if;
  if v_d.devis_reponse is not null then
    raise exception 'devis_deja_repondu';
  end if;
  update public.demandes set
    devis_reponse = p_reponse,
    devis_repondu_le = now(),
    devis_montant = v_d.montant_confirme,
    devis_motif = case when p_reponse = 'refusee' then v_motif else '' end,
    devis_rappel = v_rappel
  where id = v_d.id;
  insert into public.suivi_evenements (demande_id, etape, texte, cree_le) values (v_d.id, 2,
    case when p_reponse = 'acceptee'
      then 'Devis accepté en ligne : ' || public.montant_fr(v_d.montant_confirme) || ' FCFA. La réparation peut commencer.'
      else 'Devis refusé en ligne.' || case when v_rappel then ' Notre équipe vous rappelle.' else '' end
    end, clock_timestamp());
  insert into public.journal_admin (acteur, action, cible, details) values ('Client', 'DEVIS', v_d.code,
    case when p_reponse = 'acceptee'
      then 'Devis accepté en ligne (' || public.montant_fr(v_d.montant_confirme) || ' FCFA).'
      else 'Devis refusé en ligne' || case when v_rappel then ', rappel demandé' else '' end
        || case when v_motif <> '' then ' : ' || v_motif else '.' end
    end);
end;
$$;
revoke all on function public.repondre_devis(text, text, text, boolean) from public;
grant execute on function public.repondre_devis(text, text, text, boolean) to anon, authenticated;

-- Suivi du client : le devis et sa réponse (jamais le motif, que le client a lui-même écrit).
alter function public.consulter_dossier(text) rename to consulter_dossier_v27;
revoke all on function public.consulter_dossier_v27(text) from public, anon, authenticated;

create function public.consulter_dossier(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_r jsonb := public.consulter_dossier_v27(p_code);
  v_d public.demandes;
begin
  if v_r is null then
    return null;
  end if;
  select * into v_d from public.demandes where code = v_r->>'code';
  if v_d.montant_confirme is not null and v_d.demande_origine is null then
    v_r := v_r || jsonb_build_object('devis', jsonb_build_object(
      'montant', v_d.montant_confirme, 'reponse', v_d.devis_reponse, 'le', v_d.devis_repondu_le, 'rappel', v_d.devis_rappel));
  end if;
  return v_r;
end;
$$;
revoke all on function public.consulter_dossier(text) from public;
grant execute on function public.consulter_dossier(text) to anon, authenticated;

-- ============================================================================
-- 2. Carnet de l'appareil : pièces posées et bon signé dans l'espace client
-- ============================================================================

alter function public.mon_espace() rename to mon_espace_v26;
revoke all on function public.mon_espace_v26() from public, anon, authenticated;

create function public.mon_espace() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_r jsonb := public.mon_espace_v26();
begin
  if jsonb_typeof(v_r->'interventions') = 'array' then
    v_r := jsonb_set(v_r, '{interventions}', coalesce((
      select jsonb_agg(e || jsonb_build_object(
        'fin_le', coalesce(d.rapport_le, d.garantie_debut::timestamptz, d.paiement_le),
        'signature', case when d.signature_le is not null
          then jsonb_build_object('le', d.signature_le, 'nom', d.signature_nom) end,
        -- Noms et quantités seulement : jamais les prix d'achat.
        'pieces', coalesce((
          select jsonb_agg(jsonb_build_object('nom', p.nom, 'quantite', x.quantite) order by p.nom)
          from public.pieces_dossiers x join public.pieces p on p.id = x.piece_id
          where x.demande_id = d.id), '[]'::jsonb)) order by o)
      from jsonb_array_elements(v_r->'interventions') with ordinality t(e, o)
      left join public.demandes d on d.code = e->>'code'), '[]'));
  end if;
  return v_r;
end;
$$;
revoke all on function public.mon_espace() from public, anon;
grant execute on function public.mon_espace() to authenticated;

-- Rappel d'entretien (6 mois après l'intervention) : clé « entretien:CODE » dans les rappels déjà faits.
create or replace function public.admin_rappel(p_cle text, p_prevenu boolean default true) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_nom text := public.exiger_administrateur();
begin
  if p_cle is null or char_length(p_cle) not between 5 and 160 or p_cle !~ '^(rdv|visite|entretien):' then
    raise exception 'rappel_invalide';
  end if;
  if p_prevenu then
    insert into public.rappels_rdv (cle, par) values (p_cle, v_nom)
    on conflict (cle) do update set prevenu_le = now(), par = excluded.par;
  else
    delete from public.rappels_rdv where cle = p_cle;
  end if;
  delete from public.rappels_rdv where prevenu_le < now() - interval '60 days';
end;
$$;

-- ============================================================================
-- 3. Caisse du jour (gérant) : attendu calculé par le site, compté par le gérant, écart gardé
-- ============================================================================

create table if not exists public.caisses_jours (
  jour date primary key,
  attendu jsonb not null,
  compte jsonb not null,
  ecart integer not null,
  note text not null default '' check (char_length(note) <= 300),
  cloture_par text not null,
  cloture_le timestamptz not null default now()
);
alter table public.caisses_jours enable row level security;
revoke all on public.caisses_jours from anon, authenticated;

create function public.admin_cloturer_caisse(p_jour date, p_attendu jsonb, p_compte jsonb, p_note text default '')
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_nom text := public.exiger_gerant();
  v_aujourdhui date := (now() at time zone 'Africa/Dakar')::date;
  v_moyen text;
  v_a jsonb := '{}';
  v_c jsonb := '{}';
  v_ecart integer := 0;
  v_x integer;
  v_y integer;
begin
  if p_jour is null or p_jour > v_aujourdhui or p_jour < v_aujourdhui - 60
    or jsonb_typeof(p_attendu) is distinct from 'object' or jsonb_typeof(p_compte) is distinct from 'object' then
    raise exception 'caisse_invalide';
  end if;
  foreach v_moyen in array array['especes', 'wave', 'orange_money', 'virement'] loop
    begin
      v_x := coalesce((p_attendu->>v_moyen)::integer, 0);
      v_y := coalesce((p_compte->>v_moyen)::integer, 0);
    exception when others then
      raise exception 'caisse_invalide';
    end;
    if v_x not between -1000000000 and 1000000000 or v_y not between 0 and 1000000000 then
      raise exception 'caisse_invalide';
    end if;
    v_a := v_a || jsonb_build_object(v_moyen, v_x);
    v_c := v_c || jsonb_build_object(v_moyen, v_y);
    v_ecart := v_ecart + v_y - v_x;
  end loop;
  insert into public.caisses_jours (jour, attendu, compte, ecart, note, cloture_par)
  values (p_jour, v_a, v_c, v_ecart, left(btrim(coalesce(p_note, '')), 300), v_nom)
  on conflict (jour) do nothing;
  if not found then
    raise exception 'caisse_deja_cloturee';
  end if;
  insert into public.journal_admin (acteur, action, cible, details) values (v_nom, 'CAISSE', to_char(p_jour, 'DD/MM/YYYY'),
    'Caisse clôturée, écart : ' || case when v_ecart > 0 then '+' else '' end || public.montant_fr(v_ecart) || ' FCFA.');
end;
$$;
revoke all on function public.admin_cloturer_caisse(date, jsonb, jsonb, text) from public, anon, authenticated;
grant execute on function public.admin_cloturer_caisse(date, jsonb, jsonb, text) to authenticated;

-- ============================================================================
-- 4. Renouvellement annuel des contrats entreprises
-- ============================================================================

alter table public.abonnements
  add column if not exists renouvele_jusqu_au date,
  add column if not exists fin_le date;

-- Prochaine échéance annuelle : la date de renouvellement décidée, sinon le prochain anniversaire du début.
-- Même calcul que echeanceContrat dans src/donnees/contrats.ts.
create function public.echeance_contrat(p_debut date, p_renouvele date) returns date
language plpgsql stable set search_path = '' as $$
declare
  v_jour date := (now() at time zone 'Africa/Dakar')::date;
  v date;
begin
  if p_debut is null then
    return null;
  end if;
  if p_renouvele is not null and p_renouvele >= v_jour then
    return p_renouvele;
  end if;
  v := (p_debut + interval '1 year')::date;
  while v < v_jour loop
    v := (v + interval '1 year')::date;
  end loop;
  return v;
end;
$$;

create function public.admin_renouvellement(p_id uuid, p_renouvele boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_nom text := public.exiger_administrateur();
  v_a public.abonnements;
  v_ech date;
begin
  select * into v_a from public.abonnements where id = p_id for update;
  if not found then
    raise exception 'contrat_introuvable';
  end if;
  if v_a.statut <> 'actif' or v_a.debut is null then
    raise exception 'contrat_inactif';
  end if;
  v_ech := public.echeance_contrat(v_a.debut, v_a.renouvele_jusqu_au);
  if p_renouvele then
    update public.abonnements set renouvele_jusqu_au = (v_ech + interval '1 year')::date, fin_le = null where id = p_id;
  else
    update public.abonnements set fin_le = v_ech where id = p_id;
  end if;
  insert into public.journal_admin (acteur, action, cible, details) values (v_nom, 'CONTRAT', v_a.entreprise,
    case when p_renouvele
      then 'Contrat renouvelé jusqu’au ' || to_char((v_ech + interval '1 year')::date, 'DD/MM/YYYY') || '.'
      else 'Le contrat ne sera pas renouvelé : fin le ' || to_char(v_ech, 'DD/MM/YYYY') || '.'
    end);
end;
$$;
revoke all on function public.admin_renouvellement(uuid, boolean) from public, anon, authenticated;
grant execute on function public.admin_renouvellement(uuid, boolean) to authenticated;

-- ============================================================================
-- 5. Objectifs du mois des techniciens (fixés par le gérant)
-- ============================================================================

create table if not exists public.objectifs_techniciens (
  prestataire_id uuid not null references public.candidatures_prestataires (id) on delete cascade,
  mois date not null check (extract(day from mois) = 1),
  missions smallint not null default 0 check (missions between 0 and 200),
  note_min numeric(2, 1) check (note_min is null or note_min between 1 and 5),
  retours_max smallint check (retours_max is null or retours_max between 0 and 50),
  maj_le timestamptz not null default now(),
  primary key (prestataire_id, mois)
);
alter table public.objectifs_techniciens enable row level security;
revoke all on public.objectifs_techniciens from anon, authenticated;

-- p_valeurs = {missions, note_min, retours_max} ; tout vide retire l'objectif.
create function public.admin_objectif(p_prestataire uuid, p_mois date, p_valeurs jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_nom text := public.exiger_gerant();
  v_p public.candidatures_prestataires;
  v_missions integer;
  v_note numeric;
  v_retours integer;
begin
  select * into v_p from public.candidatures_prestataires where id = p_prestataire and statut = 'acceptee';
  if not found then
    raise exception 'prestataire_introuvable';
  end if;
  begin
    v_missions := coalesce(nullif(p_valeurs->>'missions', '')::integer, 0);
    v_note := nullif(p_valeurs->>'note_min', '')::numeric;
    v_retours := nullif(p_valeurs->>'retours_max', '')::integer;
  exception when others then
    raise exception 'objectif_invalide';
  end;
  if p_mois is null or extract(day from p_mois) <> 1 or v_missions not between 0 and 200
    or (v_note is not null and v_note not between 1 and 5) or (v_retours is not null and v_retours not between 0 and 50) then
    raise exception 'objectif_invalide';
  end if;
  if v_missions = 0 and v_note is null and v_retours is null then
    delete from public.objectifs_techniciens where prestataire_id = p_prestataire and mois = p_mois;
  else
    insert into public.objectifs_techniciens (prestataire_id, mois, missions, note_min, retours_max)
    values (p_prestataire, p_mois, v_missions, round(v_note, 1), v_retours)
    on conflict (prestataire_id, mois) do update set missions = excluded.missions, note_min = excluded.note_min,
      retours_max = excluded.retours_max, maj_le = now();
  end if;
  insert into public.journal_admin (acteur, action, cible, details) values (v_nom, 'OBJECTIF', v_p.nom,
    'Objectif de ' || to_char(p_mois, 'MM/YYYY') || ' : ' || v_missions || ' mission(s)'
      || coalesce(', note ' || v_note || ' minimum', '') || coalesce(', ' || v_retours || ' retour(s) au plus', '') || '.');
end;
$$;
revoke all on function public.admin_objectif(uuid, date, jsonb) from public, anon, authenticated;
grant execute on function public.admin_objectif(uuid, date, jsonb) to authenticated;

-- Espace du technicien : son objectif du mois et sa progression ; réponse du client au devis de chaque mission.
alter function public.mes_missions() rename to mes_missions_v24;
revoke all on function public.mes_missions_v24() from public, anon, authenticated;

create function public.mes_missions() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_r jsonb := public.mes_missions_v24();
  v_moi public.candidatures_prestataires := public.mon_prestataire();
  v_mois date := date_trunc('month', now() at time zone 'Africa/Dakar')::date;
  v_o public.objectifs_techniciens;
begin
  if jsonb_typeof(v_r->'missions') = 'array' then
    v_r := jsonb_set(v_r, '{missions}', coalesce((
      select jsonb_agg(e || jsonb_build_object('devis_reponse', d.devis_reponse, 'devis_repondu_le', d.devis_repondu_le) order by o)
      from jsonb_array_elements(v_r->'missions') with ordinality t(e, o)
      left join public.demandes d on d.code = e->>'code'), '[]'));
  end if;
  select * into v_o from public.objectifs_techniciens where prestataire_id = v_moi.id and mois = v_mois;
  if found then
    v_r := v_r || jsonb_build_object('objectif', (
      select jsonb_build_object(
        'mois', v_mois, 'missions', v_o.missions, 'note_min', v_o.note_min, 'retours_max', v_o.retours_max,
        'faites', count(d.id), 'note', round(avg(v.note), 1),
        'retours', (select count(*) from public.demandes r join public.demandes og on og.id = r.demande_origine
          where og.prestataire_id = v_moi.id
            and date_trunc('month', r.creee_le at time zone 'Africa/Dakar')::date = v_mois))
      from public.demandes d
      left join public.avis_demandes v on v.demande_id = d.id
      where d.prestataire_id = v_moi.id and d.statut = 'terminee' and d.demande_origine is null
        and date_trunc('month', coalesce(d.rapport_le, d.creee_le) at time zone 'Africa/Dakar')::date = v_mois));
  end if;
  return v_r;
end;
$$;
revoke all on function public.mes_missions() from public, anon;
grant execute on function public.mes_missions() to authenticated;

-- ============================================================================
-- 6. Données de l'administration : caisses et objectifs (gérant)
-- ============================================================================

alter function public.admin_donnees() rename to admin_donnees_v27;
revoke all on function public.admin_donnees_v27() from public, anon, authenticated;

create function public.admin_donnees() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_r jsonb := public.admin_donnees_v27();
begin
  if v_r->>'role' is distinct from 'gerant' then
    return v_r;
  end if;
  return v_r || jsonb_build_object(
    'caisses', coalesce((
      select jsonb_agg(to_jsonb(c) order by c.jour desc) from public.caisses_jours c
      where c.jour > (now() at time zone 'Africa/Dakar')::date - 400), '[]'),
    'objectifs', coalesce((
      select jsonb_agg(to_jsonb(o) order by o.mois desc) from public.objectifs_techniciens o
      where o.mois > (now() at time zone 'Africa/Dakar')::date - 400), '[]'));
end;
$$;
revoke all on function public.admin_donnees() from public, anon, authenticated;
grant execute on function public.admin_donnees() to authenticated;
