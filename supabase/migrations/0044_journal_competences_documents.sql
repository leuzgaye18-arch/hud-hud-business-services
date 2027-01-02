-- 0044 : journal des actions sensibles, compétences vérifiées côté serveur,
-- retrait contrôlé des documents d'équipement et date de la dernière alerte.
-- À exécuter une seule fois après 0043_fonctions_regroupees.sql (SQL Editor).
-- Note purement additive : aucune table, colonne ou donnée n'est supprimée.
-- Les fonctions touchées sont réécrites en entier (pas de nouvelle couche _vNN).

-- ---------- 1. Compétences : même règle que l'écran d'affectation ----------

-- Métiers des candidatures qui ne portent pas le nom du service du devis (copie de serviceDe côté site).
create or replace function public.service_de_specialite(p_specialite text) returns text
language sql immutable
set search_path = ''
as $$
  select case p_specialite
    when 'Réparation téléphones' then 'Réparation de téléphones'
    when 'Installation réseau' then 'Réseau et Wi-Fi'
    when 'Domotique & sécurité' then 'Domotique et sécurité'
    else p_specialite end;
$$;

-- Vrai quand une spécialité du technicien correspond au service du dossier.
create or replace function public.technicien_competent(p_prestataire uuid, p_demande uuid) returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce((
    select a.service = any (array(select public.service_de_specialite(s) from unnest(c.specialites) s))
    from public.demandes d
    join public.appareils a on a.id = d.appareil_id
    join public.candidatures_prestataires c on c.id = p_prestataire
    where d.id = p_demande), false);
$$;

revoke all on function public.service_de_specialite(text) from public, anon, authenticated;
revoke all on function public.technicien_competent(uuid, uuid) from public, anon, authenticated;

-- Techniciens validés classés pour un dossier : spécialité 38, zone 20, disponibilité 42 (ou 22 en intervention),
-- comme pertinence() côté site. Un technicien en congé accepté aujourd'hui passe en dernier.
-- Réservé à l'équipe ; aucune donnée d'argent (part, gains) n'est renvoyée.
create or replace function public.techniciens_adaptes(p_code text) returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_d public.demandes;
  v_service text;
begin
  perform public.exiger_administrateur();
  select * into v_d from public.demandes where code = upper(trim(coalesce(p_code, '')));
  if not found then
    raise exception 'dossier_introuvable';
  end if;
  select service into v_service from public.appareils where id = v_d.appareil_id;

  return coalesce((
    select jsonb_agg(t.ligne order by t.conge, t.score desc, t.charge, t.nom)
    from (
      select c.nom,
        x.conge,
        (case when x.competent then 38 else 0 end) + (case when x.zone_ok then 20 else 0 end)
          + (case c.dispo when 'disponible' then 42 when 'intervention' then 22 else 0 end) as score,
        x.charge,
        jsonb_build_object(
          'id', c.id,
          'nom', c.nom,
          'dispo', c.dispo,
          'specialites', to_jsonb(c.specialites),
          'zones', to_jsonb(c.zones),
          'competent', x.competent,
          'zone_ok', x.zone_ok,
          'en_conge', x.conge,
          'charge', x.charge,
          'score', (case when x.competent then 38 else 0 end) + (case when x.zone_ok then 20 else 0 end)
            + (case c.dispo when 'disponible' then 42 when 'intervention' then 22 else 0 end)) as ligne
      from public.candidatures_prestataires c
      cross join lateral (
        select
          coalesce(v_service = any (array(select public.service_de_specialite(s) from unnest(c.specialites) s)), false) as competent,
          v_d.zone = any (c.zones) as zone_ok,
          exists (select 1 from public.conges g
                  where g.prestataire_id = c.id and g.statut = 'acceptee'
                    and (now() at time zone 'Africa/Dakar')::date between g.du and g.au) as conge,
          (select count(*)::int from public.demandes m
           where m.prestataire_id = c.id
             and m.statut in ('sollicite', 'affectee', 'diagnostic', 'en_cours', 'suspendue')) as charge
      ) x
      where c.statut = 'acceptee'
    ) t), '[]'::jsonb);
end;
$$;

revoke all on function public.techniciens_adaptes(text) from public, anon;
grant execute on function public.techniciens_adaptes(text) to authenticated;

-- Le gérant garde le dernier mot : une affectation hors compétence, ou pendant un congé accepté,
-- reste possible mais elle est inscrite au journal.
create or replace function public.demandes_noter_affectation() returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_c public.candidatures_prestataires;
  v_hors boolean;
  v_conge boolean;
begin
  if new.prestataire_id is null or new.prestataire_id is not distinct from old.prestataire_id then
    return new;
  end if;
  select * into v_c from public.candidatures_prestataires where id = new.prestataire_id;
  v_hors := not public.technicien_competent(new.prestataire_id, new.id);
  v_conge := exists (select 1 from public.conges g
                     where g.prestataire_id = new.prestataire_id and g.statut = 'acceptee'
                       and (now() at time zone 'Africa/Dakar')::date between g.du and g.au);
  if v_hors or v_conge then
    insert into public.journal_admin (acteur, action, cible, details) values (
      coalesce((select a.nom from public.administrateurs a where a.user_id = (select auth.uid())), 'Système'),
      case when v_hors then 'AFFECTATION HORS COMPÉTENCE' else 'AFFECTATION PENDANT UN CONGÉ' end,
      new.code,
      left(coalesce(v_c.nom, 'Technicien') || ' affecté'
        || case when v_hors then ' sans la spécialité du service demandé' else '' end
        || case when v_conge then case when v_hors then ', et' else '' end || ' pendant un congé accepté' else '' end
        || '.', 800));
  end if;
  return new;
end;
$$;

revoke all on function public.demandes_noter_affectation() from public, anon, authenticated;

drop trigger if exists demandes_noter_affectation on public.demandes;
create trigger demandes_noter_affectation after update of prestataire_id on public.demandes
  for each row execute function public.demandes_noter_affectation();

-- ---------- 2. Documents d'équipement : ajout et retrait tracés ----------

create or replace function public.ajouter_document_equipement(p_equipement uuid, p_chemin text, p_type text, p_nom text)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_admin boolean := public.est_administrateur();
  v_nom text := left(btrim(coalesce(p_nom, '')), 160);
begin
  if not (v_admin or public.equipement_a_moi(p_equipement)) then
    raise exception 'equipement_introuvable';
  end if;
  if split_part(p_chemin, '/', 1) <> p_equipement::text
    or not exists (select 1 from storage.objects where bucket_id = 'equipements' and name = p_chemin) then
    raise exception 'fichier_absent';
  end if;
  if coalesce(p_type, '') = '' then
    update public.equipements set photo = p_chemin where id = p_equipement;
    return;
  end if;
  if (select count(*) from public.equipement_documents where equipement_id = p_equipement) >= 50 then
    raise exception 'trop_de_documents';
  end if;
  begin
    insert into public.equipement_documents (equipement_id, type, nom, chemin, source)
    values (p_equipement, p_type, v_nom, p_chemin, case when v_admin then 'hudhud' else 'client' end);
  exception when check_violation or unique_violation then
    raise exception 'saisie_invalide';
  end;
  insert into public.equipement_journal (equipement_id, auteur, changements)
  values (p_equipement, (select auth.uid()), jsonb_build_object('document_ajoute', jsonb_build_object('type', p_type, 'nom', v_nom)));
  if v_admin then
    insert into public.journal_admin (acteur, action, cible, details)
    select public.exiger_administrateur(), 'DOCUMENT AJOUTÉ', e.nom, left(p_type || ' : ' || v_nom, 800)
    from public.equipements e where e.id = p_equipement;
  end if;
end;
$$;

-- Retire un document de la liste et renvoie le chemin du fichier, que le site efface ensuite du stockage.
-- Le client ne retire que les documents qu'il a ajoutés ; l'équipe peut tout retirer.
create or replace function public.retirer_document_equipement(p_id uuid) returns text
language plpgsql security definer
set search_path = ''
as $$
declare
  v_admin boolean := public.est_administrateur();
  v_doc public.equipement_documents;
begin
  select * into v_doc from public.equipement_documents where id = p_id for update;
  if not found or not (v_admin or (public.equipement_a_moi(v_doc.equipement_id) and v_doc.source = 'client')) then
    raise exception 'document_introuvable';
  end if;
  delete from public.equipement_documents where id = p_id;
  insert into public.equipement_journal (equipement_id, auteur, changements)
  values (v_doc.equipement_id, (select auth.uid()),
    jsonb_build_object('document_retire', jsonb_build_object('type', v_doc.type, 'nom', v_doc.nom, 'source', v_doc.source)));
  if v_admin then
    insert into public.journal_admin (acteur, action, cible, details)
    select public.exiger_administrateur(), 'DOCUMENT RETIRÉ', e.nom, left(v_doc.type || ' : ' || v_doc.nom, 800)
    from public.equipements e where e.id = v_doc.equipement_id;
  end if;
  return v_doc.chemin;
end;
$$;

revoke all on function public.retirer_document_equipement(uuid) from public, anon;
grant execute on function public.retirer_document_equipement(uuid) to authenticated;

-- Effacement du fichier : seulement par quelqu'un qui y a accès, et seulement quand plus rien ne s'en sert
-- (ni un document de la liste, ni la photo de l'équipement).
create or replace function public.fichier_equipement_libre(p_chemin text) returns boolean
language sql stable security definer
set search_path = ''
as $$
  select not exists (select 1 from public.equipement_documents where chemin = p_chemin)
     and not exists (select 1 from public.equipements where photo = p_chemin);
$$;

revoke all on function public.fichier_equipement_libre(text) from public, anon;
grant execute on function public.fichier_equipement_libre(text) to authenticated;

drop policy if exists "Retrait des fichiers d'équipement" on storage.objects;
create policy "Retrait des fichiers d'équipement" on storage.objects
  for delete to authenticated
  using (bucket_id = 'equipements'
    and (select public.acces_fichier_equipement(name))
    and (select public.fichier_equipement_libre(name)));

-- ---------- 3. Autres actions sensibles inscrites au journal ----------

-- Photo d'intervention retirée par le technicien.
create or replace function public.prestataire_retirer_photo(p_chemin text)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_moi public.candidatures_prestataires := public.mon_prestataire();
  v_code text;
begin
  delete from public.photos_interventions f
  using public.demandes d
  where f.chemin = p_chemin
    and d.id = f.demande_id
    and d.prestataire_id = v_moi.id
    and public.mission_photos_ouvertes(d.statut)
  returning d.code into v_code;
  if not found then
    raise exception 'mission_fermee';
  end if;
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_moi.nom, 'PHOTO RETIRÉE', v_code, 'Photo d''intervention retirée par le technicien.');
end;
$$;

-- Note interne supprimée : son texte est gardé dans le journal.
create or replace function public.admin_supprimer_note(p_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_nom text := public.exiger_administrateur();
  v_n public.notes_dossiers;
  v_code text;
begin
  select * into v_n from public.notes_dossiers where id = p_id for update;
  if not found then
    raise exception 'note_introuvable';
  end if;
  if public.mon_role_admin() is distinct from 'gerant' and v_n.auteur_id is distinct from (select auth.uid()) then
    raise exception 'reserve_gerant';
  end if;
  select code into v_code from public.demandes where id = v_n.demande_id;
  delete from public.notes_dossiers where id = p_id;
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_nom, 'NOTE SUPPRIMÉE', coalesce(v_code, 'Dossier'), left('Note supprimée : ' || coalesce(v_n.texte, ''), 800));
end;
$$;

-- Accord du client pour le contact direct : chaque changement est tracé.
create or replace function public.enregistrer_contact_direct(p_accord boolean)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_p public.profils := public.profil_connecte();
begin
  if p_accord is null then
    raise exception 'saisie_invalide';
  end if;
  update public.profils set contact_direct = p_accord, contact_direct_le = now(), maj_le = now()
  where user_id = v_p.user_id;
  if v_p.contact_direct is distinct from p_accord then
    insert into public.journal_admin (acteur, action, cible, details)
    values (coalesce(nullif(v_p.nom, ''), 'Client'),
      case when p_accord then 'ACCORD CONTACT DONNÉ' else 'ACCORD CONTACT RETIRÉ' end,
      coalesce(v_p.telephone, 'Compte client'),
      case when p_accord then 'Le client accepte d''être joint directement par le technicien.'
        else 'Le client ne veut plus être joint directement par le technicien.' end);
  end if;
end;
$$;

-- Rappel de rendez-vous marqué comme prévenu, ou remis à faire.
create or replace function public.admin_rappel(p_cle text, p_prevenu boolean default true)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_nom text := public.exiger_administrateur();
begin
  if p_cle is null or char_length(p_cle) not between 5 and 160 or p_cle !~ '^(rdv|visite|entretien|clim):' then
    raise exception 'rappel_invalide';
  end if;
  if p_prevenu then
    insert into public.rappels_rdv (cle, par) values (p_cle, v_nom)
    on conflict (cle) do update set prevenu_le = now(), par = excluded.par;
  else
    delete from public.rappels_rdv where cle = p_cle;
  end if;
  delete from public.rappels_rdv where prevenu_le < now() - interval '60 days';
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_nom, case when p_prevenu then 'CLIENT PRÉVENU' else 'RAPPEL REMIS À FAIRE' end,
    split_part(p_cle, ':', 2), left(p_cle, 800));
end;
$$;

-- Visites et factures préparées automatiquement : une ligne seulement quand quelque chose est créé
-- (la fonction tourne à chaque ouverture de l'administration).
create or replace function public.admin_preparer_contrats()
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_nom text := public.exiger_administrateur();
  v_visites int := (select count(*) from public.visites_contrats);
  v_fc int := (select count(*) from public.factures_contrats);
  v_fm int := (select count(*) from public.factures_mensuelles);
begin
  perform public.preparer_contrats();
  perform public.preparer_factures_mensuelles();
  v_visites := (select count(*) from public.visites_contrats) - v_visites;
  v_fc := (select count(*) from public.factures_contrats) - v_fc;
  v_fm := (select count(*) from public.factures_mensuelles) - v_fm;
  if v_visites > 0 or v_fc > 0 or v_fm > 0 then
    insert into public.journal_admin (acteur, action, cible, details)
    values (v_nom, 'PRÉPARATION AUTOMATIQUE', 'Contrats',
      v_visites || ' visite(s), ' || v_fc || ' facture(s) de contrat et ' || v_fm || ' facture(s) mensuelle(s) créées.');
  end if;
end;
$$;

-- ---------- 4. Alertes téléphone : activation tracée et date de la dernière alerte ----------

alter table public.abonnements_push add column if not exists derniere_alerte_le timestamptz;
create index if not exists abonnements_push_compte_idx on public.abonnements_push (user_id);

create or replace function public.admin_activer_alertes(p_endpoint text, p_p256dh text, p_auth text, p_appareil text default '')
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_nom text := public.exiger_administrateur();
  v_nouveau boolean := not exists (select 1 from public.abonnements_push where endpoint = p_endpoint);
begin
  insert into public.abonnements_push (endpoint, p256dh, auth, user_id, appareil)
  values (p_endpoint, p_p256dh, p_auth, (select auth.uid()), left(coalesce(p_appareil, ''), 120))
  on conflict (endpoint) do update
    set p256dh = excluded.p256dh, auth = excluded.auth, user_id = excluded.user_id,
        appareil = excluded.appareil, cree_le = now();
  if v_nouveau then
    insert into public.journal_admin (acteur, action, cible, details)
    values (v_nom, 'ALERTES ACTIVÉES', coalesce(nullif(left(p_appareil, 120), ''), 'Appareil'), 'Cet appareil reçoit les alertes de nouvelle demande.');
  end if;
end;
$$;

create or replace function public.admin_desactiver_alertes(p_endpoint text)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_nom text := public.exiger_administrateur();
  v_appareil text;
begin
  delete from public.abonnements_push where endpoint = p_endpoint and user_id = (select auth.uid())
  returning appareil into v_appareil;
  if found then
    insert into public.journal_admin (acteur, action, cible, details)
    values (v_nom, 'ALERTES DÉSACTIVÉES', coalesce(nullif(v_appareil, ''), 'Appareil'), 'Cet appareil ne reçoit plus les alertes.');
  end if;
end;
$$;

-- Date de la dernière alerte reçue par cet appareil (remplie par la fonction alerte-equipe).
create or replace function public.admin_derniere_alerte(p_endpoint text) returns timestamptz
language plpgsql stable security definer
set search_path = ''
as $$
begin
  perform public.exiger_administrateur();
  return (select derniere_alerte_le from public.abonnements_push where endpoint = p_endpoint and user_id = (select auth.uid()));
end;
$$;

revoke all on function public.admin_derniere_alerte(text) from public, anon;
grant execute on function public.admin_derniere_alerte(text) to authenticated;
