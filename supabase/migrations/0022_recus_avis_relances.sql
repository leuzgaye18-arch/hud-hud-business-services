-- 0022 : reçu d'intervention, avis publiés sur le site, relances WhatsApp notées au journal.
-- 1. L'administration note le paiement de la réparation (espèces, Wave ou Orange Money) :
--    un reçu numéroté REC-AAAA-NNNN est alors visible par le client depuis son suivi.
-- 2. Le client peut ajouter un commentaire à sa note et accepter qu'elle paraisse sur le site ;
--    l'administration choisit les avis publiés. Seuls ceux-là sont lisibles par les visiteurs.
-- 3. Les relances WhatsApp envoyées depuis l'administration sont notées au journal.

-- ---------- 1. Paiement de l'intervention et reçu ----------

alter table public.demandes
  add column if not exists paiement_moyen text
    check (paiement_moyen in ('especes', 'wave', 'orange_money')),
  add column if not exists paiement_le timestamptz,
  add column if not exists recu_numero text unique;

create table if not exists public.compteurs_recus (
  annee integer primary key,
  dernier integer not null
);
alter table public.compteurs_recus enable row level security;
revoke all on public.compteurs_recus from anon, authenticated;

-- p_moyen vide : paiement pas encore encaissé (ou encaissement annulé). Le numéro de reçu,
-- une fois attribué, reste au dossier : il resservira si le paiement est noté à nouveau.
create function public.admin_paiement(p_code text, p_moyen text) returns void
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

  update public.demandes set
    paiement_moyen = v_moyen,
    paiement_le = case
      when v_moyen is null then null
      when v_d.paiement_moyen is not null then v_d.paiement_le
      else now()
    end,
    recu_numero = v_numero
  where id = v_d.id;

  insert into public.journal_admin (acteur, action, cible, details)
  values (v_nom, 'PAIEMENT', v_d.code, case
    when v_moyen is null then 'Encaissement de l''intervention annulé.'
    else 'Intervention encaissée : ' || to_char(v_d.montant_confirme, 'FM999G999G999') || ' FCFA (' ||
      case v_moyen when 'especes' then 'espèces' when 'wave' then 'Wave' else 'Orange Money' end ||
      '). Reçu ' || v_numero || '.'
  end);
end;
$$;

revoke all on function public.admin_paiement(text, text) from public, anon, authenticated;
grant execute on function public.admin_paiement(text, text) to authenticated;

-- ---------- 2. Avis : commentaire, accord du client, publication ----------

alter table public.avis_demandes
  add column if not exists prenom text not null default '' check (char_length(prenom) <= 40),
  add column if not exists accord_publication boolean not null default false,
  add column if not exists publie boolean not null default false;

-- Nouvelle forme : commentaire, accord et prénom affiché. L'ancienne (3 paramètres) disparaît,
-- sinon un appel à deux paramètres serait ambigu.
drop function if exists public.noter_dossier(text, integer, text);

create function public.noter_dossier(
  p_code text, p_note integer, p_commentaire text default '',
  p_accord boolean default false, p_prenom text default ''
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_d public.demandes;
  v_commentaire text := left(btrim(coalesce(p_commentaire, '')), 500);
  v_prenom text := left(btrim(coalesce(p_prenom, '')), 40);
  v_accord boolean := coalesce(p_accord, false);
begin
  if p_note is null or p_note < 1 or p_note > 5 then
    raise exception 'note_invalide';
  end if;

  select * into v_d from public.demandes where code = upper(trim(coalesce(p_code, '')));
  if not found then
    raise exception 'dossier_introuvable';
  end if;
  if v_d.statut <> 'terminee' then
    raise exception 'dossier_non_termine';
  end if;

  insert into public.avis_demandes as a (demande_id, note, commentaire, prenom, accord_publication)
  values (v_d.id, p_note, v_commentaire, v_prenom, v_accord)
  on conflict (demande_id) do update
    set note = excluded.note,
        commentaire = excluded.commentaire,
        prenom = excluded.prenom,
        accord_publication = excluded.accord_publication,
        -- Un avis modifié (ou un accord retiré) repasse par l'administration avant d'être republié.
        publie = a.publie and excluded.accord_publication
          and excluded.note = a.note and excluded.commentaire = a.commentaire and excluded.prenom = a.prenom,
        cree_le = now();
end;
$$;

revoke all on function public.noter_dossier(text, integer, text, boolean, text) from public;
grant execute on function public.noter_dossier(text, integer, text, boolean, text) to anon, authenticated;

create function public.admin_publier_avis(p_code text, p_publie boolean) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_nom text := public.exiger_administrateur();
  v_d public.demandes;
  v_a public.avis_demandes;
begin
  select * into v_d from public.demandes where code = p_code;
  if not found then
    raise exception 'dossier_introuvable';
  end if;
  select * into v_a from public.avis_demandes where demande_id = v_d.id for update;
  if not found then
    raise exception 'avis_introuvable';
  end if;
  if coalesce(p_publie, false) and not v_a.accord_publication then
    raise exception 'accord_absent';
  end if;
  if v_a.publie = coalesce(p_publie, false) then
    return;
  end if;
  update public.avis_demandes set publie = coalesce(p_publie, false) where demande_id = v_d.id;
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_nom, 'AVIS', v_d.code, case when p_publie then 'Avis publié sur le site.' else 'Avis retiré du site.' end);
end;
$$;

revoke all on function public.admin_publier_avis(text, boolean) from public, anon, authenticated;
grant execute on function public.admin_publier_avis(text, boolean) to authenticated;

-- Avis visibles par tous : uniquement ceux que le client a acceptés et que l'équipe a publiés.
-- Ni téléphone, ni code de dossier.
create function public.avis_publies() returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(x order by x->>'date' desc), '[]')
  from (
    select jsonb_build_object(
      'note', v.note,
      'commentaire', v.commentaire,
      'prenom', v.prenom,
      'zone', d.zone,
      'service', a.service,
      'date', v.cree_le
    ) as x
    from public.avis_demandes v
    join public.demandes d on d.id = v.demande_id
    join public.appareils a on a.id = d.appareil_id
    where v.publie and v.accord_publication and v.commentaire <> ''
    order by v.cree_le desc
    limit 6
  ) s;
$$;

revoke all on function public.avis_publies() from public;
grant execute on function public.avis_publies() to anon, authenticated;

-- ---------- Lecture administration : l'avis complet ----------

create or replace function public.admin_donnees() returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_nom text := public.exiger_administrateur();
begin
  return jsonb_build_object(
    'nom', v_nom,
    'demandes', coalesce((
      select jsonb_agg(to_jsonb(d) - 'id' - 'appareil_id' || jsonb_build_object(
        'appareil', a.nom, 'service', a.service, 'note', v.note, 'commentaire', v.commentaire,
        'avis_prenom', v.prenom, 'avis_accord', v.accord_publication, 'avis_publie', v.publie, 'avis_le', v.cree_le
      ) order by d.creee_le desc)
      from public.demandes d
      join public.appareils a on a.id = d.appareil_id
      left join public.avis_demandes v on v.demande_id = d.id), '[]'),
    'commandes', coalesce((
      select jsonb_agg(to_jsonb(c) - 'id' || jsonb_build_object('lignes', (
        select jsonb_agg(jsonb_build_object('nom', l.nom_produit, 'prix', l.prix_unitaire, 'quantite', l.quantite))
        from public.lignes_commande l where l.commande_id = c.id)
      ) order by c.creee_le desc)
      from public.commandes c), '[]'),
    'prestataires', coalesce((
      select jsonb_agg(to_jsonb(p) || (
        select jsonb_build_object(
          'terminees', count(*), 'volume', coalesce(sum(d.montant_confirme), 0), 'note', round(avg(v.note), 1))
        from public.demandes d
        left join public.avis_demandes v on v.demande_id = d.id
        where d.prestataire_id = p.id and d.statut = 'terminee'
      ) order by p.creee_le desc)
      from public.candidatures_prestataires p), '[]'),
    'journal', coalesce((
      select jsonb_agg(to_jsonb(j) order by j.id desc) from public.journal_admin j), '[]')
  );
end;
$$;

-- ---------- Suivi public : le reçu en plus ----------

create or replace function public.consulter_dossier(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_d public.demandes;
  v_a public.appareils;
  v_events jsonb;
  v_note smallint;
begin
  select * into v_d from public.demandes
  where code = upper(trim(coalesce(p_code, ''))) and not publication_bloquee;
  if not found then
    return null;
  end if;

  select * into v_a from public.appareils where id = v_d.appareil_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'date', to_char(e.cree_le at time zone 'Africa/Dakar', 'DD/MM/YYYY HH24:MI'),
    'etape', e.etape,
    'texte', e.texte
  ) order by e.cree_le), '[]')
  into v_events
  from public.suivi_evenements e
  where e.demande_id = v_d.id;

  select note into v_note from public.avis_demandes where demande_id = v_d.id;

  return jsonb_build_object(
    'code', v_d.code,
    'statut', v_d.statut,
    'mode', v_d.mode,
    'pris_en_charge', v_d.pris_en_charge_le is not null,
    'restitue', v_d.restitue,
    'zone', v_d.zone,
    'creneau', coalesce(v_d.creneau, 'Créneau à confirmer'),
    'service', v_a.service,
    'appareil', v_a.nom,
    'estimation_min', v_d.estimation_min,
    'estimation_max', v_d.estimation_max,
    'montant_confirme', v_d.montant_confirme,
    'creee_le', v_d.creee_le,
    'journal', jsonb_build_array(jsonb_build_object(
      'date', to_char(v_d.creee_le at time zone 'Africa/Dakar', 'DD/MM/YYYY HH24:MI'),
      'etape', 1,
      'texte', 'Demande reçue par Hud Hud. Analyse et prise de contact à venir.'
    )) || v_events,
    'note', v_note,
    -- Reçu : seulement une fois la réparation encaissée. Ni livreur ni téléphone.
    'recu', case when v_d.paiement_moyen is not null then jsonb_build_object(
      'numero', v_d.recu_numero,
      'le', v_d.paiement_le,
      'moyen', v_d.paiement_moyen,
      'montant', v_d.montant_confirme,
      'frais_livraison', case when v_d.frais_livraison_moyen is not null then jsonb_build_object(
        'montant', v_d.frais_livraison_montant,
        'moyen', v_d.frais_livraison_moyen,
        'le', v_d.frais_livraison_payes_le) end
    ) end
  );
end;
$$;

-- ---------- 3. Relances WhatsApp notées au journal ----------

create function public.admin_noter_relance(p_code text, p_titre text) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_nom text := public.exiger_administrateur();
  v_titre text := left(btrim(coalesce(p_titre, '')), 80);
begin
  if v_titre = '' then
    raise exception 'titre_vide';
  end if;
  if not exists (select 1 from public.demandes where code = p_code) then
    raise exception 'dossier_introuvable';
  end if;
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_nom, 'RELANCE', p_code, 'Message WhatsApp préparé : ' || v_titre || '.');
end;
$$;

revoke all on function public.admin_noter_relance(text, text) from public, anon, authenticated;
grant execute on function public.admin_noter_relance(text, text) to authenticated;
