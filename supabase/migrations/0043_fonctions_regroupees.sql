-- 0043 : fonctions regroupées et chargement de l'équipe allégé (lot E de l'audit).
--
-- Depuis la note 0026, chaque note ajoutait une couche autour de la précédente
-- (admin_donnees_v26, _v27 … _v41). Chaque couche relisait tout le résultat de la
-- couche du dessous pour y coller ses champs : avec 2 000 dossiers, l'écran de
-- l'équipe mettait 2 à 3 secondes à se charger.
--
-- Cette note réécrit quatre fonctions en une seule fois chacune, avec le même
-- résultat, puis supprime les anciennes couches :
--   admin_donnees      (13 couches) : espace de l'équipe ;
--   mes_missions       (9 couches)  : espace du technicien ;
--   consulter_dossier  (9 couches)  : suivi public d'un dossier ;
--   mon_espace         (5 couches)  : espace du client.
--
-- Deux changements seulement pour admin_donnees :
--   * chaque dossier reçoit « activite_le » (dernière ligne du journal), calculé ici ;
--   * le journal envoyé garde les 180 derniers jours, plus tout l'historique des
--     dossiers récents (moins de 400 jours) ou encore ouverts. L'historique complet
--     d'un ancien dossier reste lisible à la demande (note 0040).
--
-- À exécuter après 0042.

-- ───────────────────────── Espace de l'équipe ─────────────────────────

create or replace function public.admin_donnees() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_nom text := public.exiger_administrateur();
  v_role text := public.mon_role_admin();
  -- La secrétaire ne voit ni versements, ni parts, ni prix d'achat.
  v_gerant boolean := coalesce(v_role = 'gerant', false);
  v_caches text[] := case when coalesce(v_role = 'gerant', false) then '{}'::text[]
    else array['part_prestataire', 'part_taux'] end;
  v_jour date := (now() at time zone 'Africa/Dakar')::date;
  v_r jsonb;
begin
  v_r := jsonb_build_object(
    'nom', v_nom,
    'role', v_role,
    'moi', (select auth.uid()),
    'demandes', coalesce((
      select jsonb_agg((to_jsonb(d) - 'id' - 'appareil_id' - 'demande_origine' - v_caches) || jsonb_build_object(
        'appareil', a.nom, 'service', a.service, 'note', v.note, 'commentaire', v.commentaire,
        'avis_prenom', v.prenom, 'avis_accord', v.accord_publication, 'avis_publie', v.publie, 'avis_le', v.cree_le,
        'retour_de', o.code,
        'pieces', coalesce((
          select jsonb_agg(jsonb_build_object('piece', x.piece_id, 'nom', p.nom, 'quantite', x.quantite, 'par', x.ajoute_par)
            || case when v_gerant then jsonb_build_object('prix_achat', x.prix_achat) else '{}'::jsonb end
            order by p.nom)
          from public.pieces_dossiers x join public.pieces p on p.id = x.piece_id
          where x.demande_id = d.id), '[]'::jsonb),
        'acompte_du', public.acompte_du(d),
        'activite_le', (select j.cree_le from public.journal_admin j where j.cible = d.code order by j.id desc limit 1)
      ) order by d.creee_le desc)
      from public.demandes d
      join public.appareils a on a.id = d.appareil_id
      left join public.avis_demandes v on v.demande_id = d.id
      left join public.demandes o on o.id = d.demande_origine), '[]'),
    'commandes', coalesce((
      select jsonb_agg(to_jsonb(c) - 'id' || jsonb_build_object('lignes', (
        select jsonb_agg(jsonb_build_object('nom', l.nom_produit, 'prix', l.prix_unitaire, 'quantite', l.quantite))
        from public.lignes_commande l where l.commande_id = c.id)
      ) order by c.creee_le desc)
      from public.commandes c), '[]'),
    'prestataires', coalesce((
      select jsonb_agg((to_jsonb(p) || (
        select jsonb_build_object(
          'terminees', count(*), 'volume', coalesce(sum(d.montant_confirme), 0), 'note', round(avg(v.note), 1),
          'gagne', coalesce(sum(d.part_prestataire), 0))
        from public.demandes d
        left join public.avis_demandes v on v.demande_id = d.id
        where d.prestataire_id = p.id and d.statut = 'terminee'
      ) || jsonb_build_object('recu', (
        select coalesce(sum(montant), 0) from public.versements_prestataires w where w.prestataire_id = p.id)
      )) - case when v_gerant then '{}'::text[] else array['gagne', 'recu', 'part_pourcent'] end
      order by p.creee_le desc)
      from public.candidatures_prestataires p), '[]'),
    'pieces', coalesce((
      select jsonb_agg((to_jsonb(p) || jsonb_build_object('utilisees', (
        select coalesce(sum(x.quantite), 0) from public.pieces_dossiers x where x.piece_id = p.id)))
        - case when v_gerant then '{}'::text[] else array['prix_achat'] end
        order by lower(p.nom))
      from public.pieces p), '[]'),
    'contrats', coalesce((
      select jsonb_agg(to_jsonb(b) || jsonb_build_object(
        'visites', coalesce((
          select jsonb_agg(to_jsonb(v) - 'abonnement_id' order by v.mois desc, v.rang)
          from public.visites_contrats v where v.abonnement_id = b.id), '[]'::jsonb),
        'factures', coalesce((
          select jsonb_agg(to_jsonb(f) - 'abonnement_id' order by f.debut desc)
          from public.factures_contrats f where f.abonnement_id = b.id), '[]'::jsonb)
      ) order by b.cree_le desc)
      from public.abonnements b), '[]'),
    'journal', coalesce((
      select jsonb_agg(to_jsonb(j) order by j.id desc)
      from public.journal_admin j
      where j.cree_le > now() - interval '180 days'
         or j.cible in (select d.code from public.demandes d
           where d.creee_le > now() - interval '400 days' or d.statut not in ('terminee', 'annulee'))), '[]')
  );

  -- Pour toute l'équipe.
  v_r := v_r || jsonb_build_object(
    'rappels', coalesce((
      select jsonb_agg(cle) from public.rappels_rdv where prevenu_le > now() - interval '30 days'), '[]'),
    'conges', coalesce((
      select jsonb_agg(to_jsonb(c) order by c.du desc) from public.conges c
      where c.au >= v_jour - 120), '[]'),
    'notes', coalesce((
      select jsonb_agg(jsonb_build_object('id', n.id, 'code', d.code, 'auteur', n.auteur, 'role', n.role, 'texte', n.texte,
        'le', n.cree_le, 'moi', n.auteur_id = (select auth.uid())) order by n.cree_le)
      from public.notes_dossiers n join public.demandes d on d.id = n.demande_id
      where n.cree_le > now() - interval '400 days'), '[]'),
    'inventaires', coalesce((
      select jsonb_agg(to_jsonb(i) order by i.compte_le desc) from public.inventaires i
      where i.compte_le > now() - interval '400 days'), '[]'),
    'clients_mensuels', coalesce((
      select jsonb_agg(jsonb_build_object('telephone', c.telephone, 'entreprise', c.entreprise, 'actif', c.actif)
        order by c.entreprise) from public.clients_mensuels c), '[]'),
    'attentes_pieces', coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id, 'piece', a.piece_id, 'piece_nom', p.nom, 'code', d.code,
        'nom', a.nom, 'telephone', a.telephone, 'note', a.note, 'par', a.par, 'le', a.cree_le,
        'disponible_le', a.disponible_le, 'prevenu_le', a.prevenu_le, 'prevenu_par', a.prevenu_par) order by a.cree_le)
      from public.attentes_pieces a
      left join public.pieces p on p.id = a.piece_id
      left join public.demandes d on d.id = a.demande_id
      where a.prevenu_le is null or a.prevenu_le > now() - interval '30 days'), '[]'),
    'pieces_recuperees', coalesce((
      select jsonb_agg(jsonb_build_object('id', r.id, 'code', d.code, 'appareil', a.nom, 'nom', r.nom, 'quantite', r.quantite,
        'note', r.note, 'par', r.propose_par, 'role', r.propose_role, 'le', r.propose_le, 'statut', r.statut,
        'piece', r.piece_id, 'decide_par', r.decide_par, 'decide_le', r.decide_le, 'note_decision', r.note_decision)
        order by r.propose_le desc)
      from public.pieces_recuperees r
      join public.demandes d on d.id = r.demande_id
      join public.appareils a on a.id = d.appareil_id
      where r.statut = 'proposee' or r.decide_le > now() - interval '90 days'), '[]'),
    'propositions_devis', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'code', d.code, 'appareil', a.nom, 'par', p.par,
        'constat', p.constat, 'materiel', p.materiel, 'statut', p.statut, 'note', p.note, 'le', p.le,
        'decide_par', p.decide_par, 'decide_le', p.decide_le) order by p.le desc)
      from public.propositions_devis p
      join public.demandes d on d.id = p.demande_id
      join public.appareils a on a.id = d.appareil_id
      where p.statut = 'attente' or p.decide_le > now() - interval '90 days'), '[]'));

  v_r := v_r || jsonb_build_object(
    'comptes_clients', coalesce((
      select jsonb_agg(jsonb_build_object(
        'telephone', p.telephone, 'nom', p.nom, 'type_client', p.type_client,
        'organisations', coalesce((
          select jsonb_agg(jsonb_build_object('id', o.id, 'nom', o.nom, 'activite', o.activite) order by o.cree_le)
          from public.organisations o where o.responsable = p.user_id), '[]'),
        'adresses', coalesce((
          select jsonb_agg(jsonb_build_object('id', a.id, 'libelle', a.libelle, 'zone', a.zone, 'repere', a.repere,
            'organisation', a.organisation_id, 'principale', a.principale) order by a.principale desc, a.cree_le)
          from public.adresses_clients a where a.user_id = p.user_id), '[]')))
      from public.profils p
      where p.role = 'client'
        and (p.type_client = 'entreprise'
          or exists (select 1 from public.organisations o where o.responsable = p.user_id)
          or exists (select 1 from public.adresses_clients a where a.user_id = p.user_id))), '[]'),
    'contacts_directs', coalesce((
      select jsonb_agg(jsonb_build_object('code', d.code, 'accord', public.accord_contact_direct(d),
        'par', d.contact_direct_par, 'le', d.contact_direct_le, 'ouvert', public.contact_direct_ouvert(d)))
      from public.demandes d
      where d.statut not in ('terminee', 'annulee')
        and (d.contact_direct_le is not null or public.accord_contact_direct(d))), '[]'),
    'installations', coalesce((
      select jsonb_agg(jsonb_build_object('numero', c.numero, 'code', d.code, 'statut', d.statut))
      from public.demandes d join public.commandes c on c.id = d.commande_id), '[]'::jsonb),
    'propositions_prix', coalesce((
      select jsonb_agg(to_jsonb(p) - 'donnees' || jsonb_build_object('fiche', p.donnees) order by p.propose_le desc)
      from (
        select * from public.propositions_prix where statut = 'en_attente'
        union all
        (select * from public.propositions_prix where statut <> 'en_attente' order by decide_le desc limit 30)
      ) p), '[]'::jsonb));

  if not v_gerant then
    return v_r;
  end if;

  -- Gérant seulement : argent, équipe, fournisseurs.
  v_r := v_r || jsonb_build_object(
    'versements', coalesce((
      select jsonb_agg(to_jsonb(w) order by w.cree_le desc) from public.versements_prestataires w), '[]'),
    'equipe', coalesce((
      select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'nom', m.nom, 'role', m.role,
        'courriel', u.email, 'ajoute_le', m.ajoute_le) order by m.ajoute_le)
      from public.administrateurs m join auth.users u on u.id = m.user_id), '[]'),
    'codes', coalesce((select jsonb_agg(to_jsonb(c) order by c.cree_le desc) from public.codes_promo c), '[]'),
    'depenses', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.le desc, x.cree_le desc)
      from public.depenses x where x.le > v_jour - 800), '[]'),
    'fournisseurs', coalesce((select jsonb_agg(to_jsonb(f) order by lower(f.nom)) from public.fournisseurs f), '[]'),
    'commandes_fournisseurs', coalesce((
      select jsonb_agg(to_jsonb(c) || jsonb_build_object('lignes', coalesce((
        select jsonb_agg(jsonb_build_object('piece', l.piece_id, 'nom', p.nom, 'quantite', l.quantite,
          'quantite_recue', l.quantite_recue, 'prix_achat', l.prix_achat) order by p.nom)
        from public.lignes_commandes_fournisseurs l join public.pieces p on p.id = l.piece_id
        where l.commande_id = c.id), '[]'::jsonb)) order by c.cree_le desc)
      from public.commandes_fournisseurs c where c.cree_le > now() - interval '400 days'), '[]'));

  return v_r || jsonb_build_object(
    'caisses', coalesce((
      select jsonb_agg(to_jsonb(c) order by c.jour desc) from public.caisses_jours c
      where c.jour > v_jour - 400), '[]'),
    'objectifs', coalesce((
      select jsonb_agg(to_jsonb(o) order by o.mois desc) from public.objectifs_techniciens o
      where o.mois > v_jour - 400), '[]'),
    'reprises', coalesce((
      select jsonb_agg(to_jsonb(r) order by r.cree_le desc) from public.reprises r
      where r.cree_le > now() - interval '400 days'), '[]'),
    'fidelite', coalesce((
      select jsonb_object_agg(x.compte_id, public.solde_fidelite(x.compte_id))
      from (select distinct compte_id from public.fidelite_gains) x), '{}'),
    'factures_mensuelles', coalesce((
      select jsonb_agg(to_jsonb(f) || jsonb_build_object('dossiers', coalesce((
        select jsonb_agg(d.code order by d.code) from public.demandes d where d.facture_mensuelle_id = f.id), '[]'::jsonb))
        order by f.mois desc, f.numero desc)
      from public.factures_mensuelles f where f.emise_le > now() - interval '800 days'), '[]'),
    'relances_impayes', coalesce((
      select jsonb_agg(jsonb_build_object('cle', r.cle, 'le', r.relance_le, 'par', r.par, 'fois', r.fois))
      from public.relances_impayes r where r.relance_le > now() - interval '120 days'), '[]'));
end;
$$;

revoke all on function public.admin_donnees() from public, anon;
grant execute on function public.admin_donnees() to authenticated;

drop function public.admin_donnees_v41();
drop function public.admin_donnees_v40();
drop function public.admin_donnees_v38();
drop function public.admin_donnees_v37();
drop function public.admin_donnees_v36();
drop function public.admin_donnees_v31();
drop function public.admin_donnees_v30();
drop function public.admin_donnees_v29();
drop function public.admin_donnees_v28();
drop function public.admin_donnees_v27();
drop function public.admin_donnees_v26();
drop function public.admin_donnees_base();

-- ───────────────────────── Espace du technicien ─────────────────────────

create or replace function public.mes_missions() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_moi public.candidatures_prestataires := public.mon_prestataire();
  v_mois date := date_trunc('month', now() at time zone 'Africa/Dakar')::date;
  v_o public.objectifs_techniciens;
  v_r jsonb;
begin
  v_r := jsonb_build_object(
    'prestataire', (
      select jsonb_build_object(
        'id', v_moi.id,
        'nom', v_moi.nom,
        'experience', v_moi.experience,
        'specialites', to_jsonb(v_moi.specialites),
        'zones', to_jsonb(v_moi.zones),
        'dispo', v_moi.dispo,
        'terminees', count(*),
        'volume', coalesce(sum(d.part_prestataire), 0),
        'part_pourcent', v_moi.part_pourcent,
        'recu', (select coalesce(sum(montant), 0) from public.versements_prestataires w where w.prestataire_id = v_moi.id),
        'note', round(avg(v.note), 1))
      from public.demandes d
      left join public.avis_demandes v on v.demande_id = d.id
      where d.prestataire_id = v_moi.id and d.statut = 'terminee'),
    'versements', coalesce((
      select jsonb_agg(jsonb_build_object('montant', w.montant, 'moyen', w.moyen, 'le', w.cree_le) order by w.cree_le desc)
      from public.versements_prestataires w where w.prestataire_id = v_moi.id), '[]'::jsonb),
    -- Pièces disponibles à l'atelier, pour le rapport (sans les prix).
    'pieces', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'nom', p.nom, 'categorie', p.categorie, 'quantite', p.quantite)
        order by lower(p.nom))
      from public.pieces p where p.actif), '[]'::jsonb),
    'visites', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', x.id, 'mois', x.mois, 'prevue_le', x.prevue_le, 'statut', x.statut, 'compte_rendu', x.compte_rendu,
        'faite_le', x.faite_le, 'entreprise', b.entreprise, 'formule', b.formule, 'contact', b.nom,
        -- Le numéro du client reste à la coordination.
        'adresse', b.adresse, 'note', b.note_contrat
      ) order by x.prevue_le nulls last, x.mois, x.rang)
      from public.visites_contrats x join public.abonnements b on b.id = x.abonnement_id
      where x.prestataire_id = v_moi.id and x.statut <> 'annulee'
        and x.mois >= (date_trunc('month', now() at time zone 'Africa/Dakar') - interval '2 months')::date), '[]'::jsonb),
    'conges', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'du', c.du, 'au', c.au, 'motif', c.motif, 'statut', c.statut,
        'note', c.note) order by c.du desc)
      from public.conges c
      where c.prestataire_id = v_moi.id and c.au >= (now() at time zone 'Africa/Dakar')::date - 90), '[]'),
    -- Jamais le prix payé par le client : seulement s'il est confirmé, et la part du technicien (note 0042).
    'missions', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'code', d.code,
          'creee_le', d.creee_le,
          'service', a.service,
          'appareil', a.nom,
          'zone', d.zone,
          'detail', d.detail,
          'creneau', d.creneau,
          'rdv_le', d.rdv_le,
          'part_prestataire', d.part_prestataire,
          'retour_garantie', d.demande_origine is not null,
          'statut', d.statut,
          'mode', d.mode,
          'pris_en_charge_le', d.pris_en_charge_le,
          'instructions', d.instructions,
          'en_route', d.en_route,
          'arrivee_le', d.arrivee_le,
          'taches', d.taches,
          'rapport', d.rapport,
          'rapport_le', d.rapport_le,
          'note', v.note,
          'commentaire', v.commentaire,
          'pieces', coalesce((
            select jsonb_agg(jsonb_build_object('piece', x.piece_id, 'nom', p.nom, 'quantite', x.quantite) order by p.nom)
            from public.pieces_dossiers x join public.pieces p on p.id = x.piece_id
            where x.demande_id = d.id), '[]'::jsonb))
        || jsonb_build_object(
          'devis_reponse', d.devis_reponse,
          'devis_repondu_le', d.devis_repondu_le,
          'depot', d.depot - 'par',
          'attente_piece', case when d.attente_piece_le is not null then jsonb_build_object(
            'depuis', d.attente_piece_le, 'arrivee', d.piece_arrivee_le, 'note', d.attente_piece_note) end,
          'acompte_attendu', d.acompte_le is null and public.acompte_du(d) > 0
            and d.statut not in ('en_cours', 'terminee', 'annulee'),
          'notes', coalesce((
            select jsonb_agg(jsonb_build_object('id', n.id, 'auteur', n.auteur, 'role', n.role, 'texte', n.texte,
              'le', n.cree_le, 'moi', n.auteur_id = (select auth.uid())) order by n.cree_le)
            from public.notes_dossiers n where n.demande_id = d.id), '[]'::jsonb),
          'option_choisie', case when d.devis_choix is not null then d.devis_options->(d.devis_choix - 1)->>'libelle' end,
          'options_en_attente', d.devis_options is not null and d.devis_choix is null,
          'controle', d.controle,
          'pieces_recuperees', coalesce((
            select jsonb_agg(jsonb_build_object('id', r.id, 'nom', r.nom, 'quantite', r.quantite, 'note', r.note,
              'statut', r.statut, 'le', r.propose_le) order by r.propose_le)
            from public.pieces_recuperees r where r.demande_id = d.id), '[]'::jsonb),
          'propositions', coalesce((
            select jsonb_agg(jsonb_build_object('id', p.id, 'constat', p.constat, 'materiel', p.materiel, 'statut', p.statut,
              'note', p.note, 'le', p.le, 'decide_le', p.decide_le) order by p.le desc)
            from public.propositions_devis p where p.demande_id = d.id), '[]'::jsonb),
          'prix_confirme', d.montant_confirme is not null,
          'ma_part', case
            when d.part_prestataire is not null then d.part_prestataire
            when d.montant_confirme is not null and d.demande_origine is null
              then public.part_apres_pieces(d.id, d.montant_confirme, coalesce(d.part_taux, v_moi.part_pourcent, 70))
          end)
        -- Contact direct ouvert (note 0039) : le numéro du client.
        || case when public.contact_direct_ouvert(d)
          then jsonb_build_object('telephone_client', d.telephone) else '{}'::jsonb end
        order by d.creee_le desc)
      from public.demandes d
      join public.appareils a on a.id = d.appareil_id
      left join public.avis_demandes v on v.demande_id = d.id
      where d.prestataire_id = v_moi.id), '[]'::jsonb)
  );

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

drop function public.mes_missions_v41();
drop function public.mes_missions_v38();
drop function public.mes_missions_v36();
drop function public.mes_missions_v31();
drop function public.mes_missions_v30();
drop function public.mes_missions_v29();
drop function public.mes_missions_v28();
drop function public.mes_missions_v24();

-- ───────────────────────── Suivi public d'un dossier ─────────────────────────

create or replace function public.consulter_dossier(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_d public.demandes;
  v_a public.appareils;
  v_events jsonb;
  v_note smallint;
  v_fin date;
  v_r jsonb;
  v_remise integer;
  v_du integer;
  v_att public.attentes_pieces;
  v_etat text;
  v_commande text;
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
  v_fin := case when v_d.garantie_debut is not null and coalesce(v_d.garantie_mois, 0) > 0
    then (v_d.garantie_debut + make_interval(months => v_d.garantie_mois))::date end;

  v_r := jsonb_build_object(
    'code', v_d.code,
    'statut', v_d.statut,
    'mode', v_d.mode,
    'pris_en_charge', v_d.pris_en_charge_le is not null,
    'restitue', v_d.restitue,
    'zone', v_d.zone,
    'creneau', coalesce(v_d.creneau, 'Créneau à confirmer'),
    'rdv_le', v_d.rdv_le,
    'service', v_a.service,
    'appareil', v_a.nom,
    'estimation_min', v_d.estimation_min,
    'estimation_max', v_d.estimation_max,
    'montant_confirme', v_d.montant_confirme,
    'creee_le', v_d.creee_le,
    'journal', jsonb_build_array(jsonb_build_object(
      'date', to_char(v_d.creee_le at time zone 'Africa/Dakar', 'DD/MM/YYYY HH24:MI'),
      'etape', 1,
      'texte', case when v_d.demande_origine is not null
        then 'Retour sous garantie reçu par Hud Hud. Sans frais : nous vous recontactons très vite.'
        else 'Demande reçue par Hud Hud. Analyse et prise de contact à venir.' end
    )) || v_events,
    'note', v_note,
    'recu', case when v_d.paiement_moyen is not null then jsonb_build_object(
      'numero', v_d.recu_numero,
      'le', v_d.paiement_le,
      'moyen', v_d.paiement_moyen,
      'montant', v_d.montant_confirme,
      'frais_livraison', case when v_d.frais_livraison_moyen is not null then jsonb_build_object(
        'montant', v_d.frais_livraison_montant,
        'moyen', v_d.frais_livraison_moyen,
        'le', v_d.frais_livraison_payes_le) end
    ) end,
    'garantie', case when v_fin is not null then jsonb_build_object(
      'mois', v_d.garantie_mois,
      'jusqu_au', v_fin,
      'active', (now() at time zone 'Africa/Dakar')::date <= v_fin) end,
    'retour_garantie', v_d.demande_origine is not null,
    -- Retour déjà ouvert sur ce dossier : le client suit celui-là au lieu d'en créer un autre.
    'retour_ouvert', (select r.code from public.demandes r
      where r.demande_origine = v_d.id and r.statut not in ('terminee', 'annulee')
      order by r.creee_le desc limit 1)
  );

  -- Signature à la remise.
  if v_d.signature_le is not null or v_d.signature_refus is not null then
    v_r := v_r || jsonb_build_object('signature', jsonb_build_object(
      'le', v_d.signature_le, 'nom', v_d.signature_nom, 'refus', v_d.signature_refus is not null));
  end if;

  -- Code promo, parrainage, avoir ou points de fidélité : le reçu montre le prix après remise.
  if v_d.fidelite > 0 or not (v_d.remise_code is null and v_d.avoir = 0) then
    v_remise := public.remise_dossier(v_d);
    v_r := v_r || jsonb_build_object('remise', jsonb_build_object(
      'code', v_d.remise_code, 'type', v_d.remise_type, 'valeur', v_d.remise_valeur,
      'parrainage', v_d.parrain_id is not null, 'avoir', v_d.avoir, 'montant', v_remise)
      || case when v_d.fidelite > 0 then jsonb_build_object('fidelite', v_d.fidelite) else '{}'::jsonb end);
    if jsonb_typeof(v_r->'recu') = 'object' then
      v_r := jsonb_set(v_r, '{recu,montant}', to_jsonb(coalesce(v_d.montant_confirme, 0) - v_remise));
    end if;
  end if;

  -- Devis (jamais pour un retour sous garantie).
  if v_d.montant_confirme is not null and v_d.demande_origine is null then
    v_r := v_r || jsonb_build_object('devis', jsonb_build_object(
      'montant', v_d.montant_confirme, 'reponse', v_d.devis_reponse, 'le', v_d.devis_repondu_le, 'rappel', v_d.devis_rappel)
      || case when v_d.devis_lignes is not null then jsonb_build_object('lignes', v_d.devis_lignes) else '{}'::jsonb end);
  end if;
  if v_d.devis_lignes is not null then
    v_r := v_r || jsonb_build_object('lignes', v_d.devis_lignes);
  end if;

  -- Acompte, dépôt à l'atelier, attente de pièce.
  v_du := public.acompte_du(v_d);
  if v_d.acompte_le is not null or (v_du > 0 and v_d.statut <> 'annulee') then
    v_r := v_r || jsonb_build_object('acompte', jsonb_build_object(
      'montant', coalesce(v_d.acompte, v_du), 'le', v_d.acompte_le, 'moyen', v_d.acompte_moyen));
  end if;
  if v_d.depot is not null then
    v_r := v_r || jsonb_build_object('depot', jsonb_build_object(
      'le', v_d.depot->'le', 'etat', v_d.depot->'etat', 'accessoires', v_d.depot->'accessoires'));
  end if;
  if v_d.attente_piece_le is not null then
    v_r := v_r || jsonb_build_object('attente_piece', jsonb_build_object(
      'depuis', v_d.attente_piece_le, 'arrivee', v_d.piece_arrivee_le));
  end if;

  -- Options du devis, contrôle qualité, restitution signée.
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

  -- Frais de diagnostic et liste d'attente d'une pièce.
  if v_d.demande_origine is null then
    v_r := v_r || jsonb_build_object('diagnostic', jsonb_build_object(
      'montant', coalesce(v_d.diagnostic_montant, public.frais_diagnostic(v_d)),
      'du', public.diagnostic_du(v_d) > 0,
      'regle_le', case when v_d.diagnostic_moyen is not null and v_d.diagnostic_moyen <> 'offert' then v_d.diagnostic_le end,
      'offert', v_d.diagnostic_moyen = 'offert'));
  end if;
  select * into v_att from public.attentes_pieces where demande_id = v_d.id order by cree_le desc limit 1;
  if found then
    v_r := v_r || jsonb_build_object('liste_attente', jsonb_build_object('le', v_att.cree_le, 'prevenu', v_att.prevenu_le is not null));
  end if;

  -- État du devis vu par le client : rien de nouveau tant que le gérant n'a pas envoyé.
  v_etat := public.devis_etat(v_d);
  if v_etat in ('brouillon', 'attente_hudhud') then
    v_etat := case
      when v_d.devis_reponse = 'acceptee' then 'accepte'
      when v_d.devis_reponse = 'refusee' then 'refuse'
      when public.devis_expire(v_d) then 'expire'
      when v_d.montant_confirme is not null and v_d.devis_envoye_le is not null then 'attente_client' end;
  end if;
  v_r := v_r || jsonb_strip_nulls(jsonb_build_object(
    'devis_etat', v_etat,
    'devis_valable_jusqu', case when v_d.devis_envoye_le is not null then public.devis_valable_jusqu(v_d) end));

  -- Commande de la boutique avec installation (note 0041).
  if v_d.commande_id is not null then
    select numero into v_commande from public.commandes where id = v_d.commande_id;
    if found then
      v_r := v_r || jsonb_build_object('commande', v_commande);
    end if;
  end if;
  return v_r;
end;
$$;

revoke all on function public.consulter_dossier(text) from public;
grant execute on function public.consulter_dossier(text) to anon, authenticated;

drop function public.consulter_dossier_v40(text);
drop function public.consulter_dossier_v36(text);
drop function public.consulter_dossier_v31(text);
drop function public.consulter_dossier_v30(text);
drop function public.consulter_dossier_v29(text);
drop function public.consulter_dossier_v28(text);
drop function public.consulter_dossier_v27(text);
drop function public.consulter_dossier_base(text);

-- ───────────────────────── Espace du client ─────────────────────────

-- Écrit parfois (code de parrainage créé à la première visite) : fonction ordinaire, pas « stable ».
create or replace function public.mon_espace() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_tel text;
  v_jour date := (now() at time zone 'Africa/Dakar')::date;
  v_p public.profils;
  v_code text;
  v_r jsonb;
begin
  if v_uid is null then
    raise exception 'connexion_requise';
  end if;
  select * into v_p from public.profils where user_id = v_uid;
  v_tel := v_p.telephone;
  if v_tel is null then
    raise exception 'profil_requis';
  end if;

  v_r := jsonb_build_object(
    'demandes', coalesce((
      select jsonb_agg(x.j order by x.creee_le desc)
      from (
        select d.creee_le, jsonb_build_object(
          'complet', true, 'code', d.code, 'appareil', a.nom, 'statut', d.statut, 'creee_le', d.creee_le,
          'zone', d.zone, 'estimation_min', d.estimation_min, 'estimation_max', d.estimation_max,
          'montant', d.montant_confirme, 'creneau', d.creneau) as j
        from public.demandes d join public.appareils a on a.id = d.appareil_id
        where d.compte_id = v_uid
        union all
        select d.creee_le, jsonb_build_object(
          'complet', false, 'code', d.code, 'appareil', a.nom, 'statut', d.statut, 'creee_le', d.creee_le) as j
        from public.demandes d join public.appareils a on a.id = d.appareil_id
        where d.compte_id is null and d.telephone = v_tel
        order by 1 desc
        limit 50
      ) x), '[]'),

    -- Interventions terminées du compte : reçu (après remise), garantie, pièces, signature.
    'interventions', coalesce((
      select jsonb_agg(
        (case when jsonb_typeof(x.j->'recu') = 'object' and public.remise_dossier(x.d) > 0
          then jsonb_set(x.j, '{recu,montant}', to_jsonb((x.j->'recu'->>'montant')::integer - public.remise_dossier(x.d)))
            || jsonb_build_object('remise', public.remise_dossier(x.d))
          else x.j end)
        || jsonb_build_object(
          'fin_le', coalesce((x.d).rapport_le, (x.d).garantie_debut::timestamptz, (x.d).paiement_le),
          'signature', case when (x.d).signature_le is not null
            then jsonb_build_object('le', (x.d).signature_le, 'nom', (x.d).signature_nom) end,
          -- Noms et quantités seulement : jamais les prix d'achat.
          'pieces', coalesce((
            select jsonb_agg(jsonb_build_object('nom', p.nom, 'quantite', pd.quantite) order by p.nom)
            from public.pieces_dossiers pd join public.pieces p on p.id = pd.piece_id
            where pd.demande_id = (x.d).id), '[]'::jsonb))
        || case when (x.d).devis_lignes is not null or (x.d).fidelite > 0
          then jsonb_strip_nulls(jsonb_build_object('lignes', (x.d).devis_lignes, 'fidelite', nullif((x.d).fidelite, 0)))
          else '{}'::jsonb end
        order by x.le desc)
      from (
        select coalesce(d.paiement_le, d.rapport_le, d.creee_le) as le, d, jsonb_build_object(
          'code', d.code, 'appareil', a.nom, 'service', a.service, 'creee_le', d.creee_le,
          'recu', case when d.paiement_moyen is not null then jsonb_build_object(
            'numero', d.recu_numero, 'le', d.paiement_le, 'moyen', d.paiement_moyen,
            'montant', d.montant_confirme + case when d.frais_livraison_moyen is not null
              then coalesce(d.frais_livraison_montant, 0) else 0 end) end,
          'garantie', case when d.garantie_debut is not null and coalesce(d.garantie_mois, 0) > 0 then jsonb_build_object(
            'mois', d.garantie_mois,
            'jusqu_au', (d.garantie_debut + make_interval(months => d.garantie_mois))::date,
            'active', v_jour <= (d.garantie_debut + make_interval(months => d.garantie_mois))::date) end,
          'retour_garantie', d.demande_origine is not null) as j
        from public.demandes d join public.appareils a on a.id = d.appareil_id
        where d.compte_id = v_uid and d.statut = 'terminee'
        order by 1 desc
        limit 100
      ) x), '[]'),

    'commandes', coalesce((
      select jsonb_agg(x.j order by x.creee_le desc)
      from (
        select c.creee_le, jsonb_build_object(
          'complet', true, 'numero', c.numero, 'facture', c.facture, 'recu', c.recu, 'statut', c.statut,
          'creee_le', c.creee_le, 'nom', c.nom_client, 'telephone', c.telephone, 'mode', c.mode_reception,
          'zone', c.zone, 'adresse', c.adresse, 'creneau', c.creneau, 'note', c.note,
          'moyen', c.moyen_paiement, 'frais', c.frais_livraison, 'total', c.total_ttc,
          'lignes', coalesce((
            select jsonb_agg(jsonb_build_object('nom', l.nom_produit, 'prix', l.prix_unitaire, 'qte', l.quantite) order by l.nom_produit)
            from public.lignes_commande l where l.commande_id = c.id), '[]'))
          || case when c.remise > 0 then jsonb_build_object('remise', c.remise, 'remise_code', c.remise_code)
            else '{}'::jsonb end as j
        from public.commandes c
        where c.compte_id = v_uid
        union all
        select c.creee_le, jsonb_build_object(
          'complet', false, 'numero', c.numero, 'statut', c.statut, 'creee_le', c.creee_le) as j
        from public.commandes c
        where c.compte_id is null and c.telephone = v_tel
        order by 1 desc
        limit 50
      ) x), '[]'),

    'abonnements', coalesce((
      select jsonb_agg(jsonb_build_object(
        'complet', b.compte_id is not null, 'formule', b.formule, 'statut', b.statut, 'cree_le', b.cree_le,
        'entreprise', case when b.compte_id is not null then b.entreprise end,
        'contrat', case when b.compte_id is not null and b.debut is not null then jsonb_build_object(
          'nom', b.nom, 'telephone', b.telephone, 'adresse', b.adresse,
          'debut', b.debut, 'rythme', b.rythme, 'prix_mensuel', b.prix_mensuel, 'visites_mois', b.visites_mois,
          'referent', (select nom from public.candidatures_prestataires where id = b.referent_id),
          'visites', coalesce((
            select jsonb_agg(jsonb_build_object(
              'mois', v.mois, 'prevue_le', v.prevue_le, 'statut', v.statut, 'compte_rendu', v.compte_rendu,
              'faite_le', v.faite_le) order by v.mois desc, v.rang)
            from public.visites_contrats v where v.abonnement_id = b.id and v.statut <> 'annulee'), '[]'::jsonb),
          'factures', coalesce((
            select jsonb_agg(jsonb_build_object(
              'numero', f.numero, 'debut', f.debut, 'fin', f.fin, 'mois', f.mois, 'montant', f.montant,
              'emise_le', f.emise_le, 'paiement_moyen', f.paiement_moyen, 'paiement_le', f.paiement_le) order by f.debut desc)
            from public.factures_contrats f where f.abonnement_id = b.id), '[]'::jsonb)) end
      ) order by b.cree_le desc)
      from public.abonnements b
      where b.compte_id = v_uid or (b.compte_id is null and b.telephone = v_tel)), '[]'),

    'messages', coalesce((
      select jsonb_agg(x.j order by x.cree_le desc)
      from (
        select m.cree_le, jsonb_build_object(
          'objet', m.objet, 'dossier', m.dossier, 'message', m.message, 'cree_le', m.cree_le,
          'reponse', m.reponse, 'repondu_le', m.repondu_le) as j
        from public.messages_clients m
        where m.compte_id = v_uid
        order by m.cree_le desc
        limit 20
      ) x), '[]'),

    'fidelite', jsonb_build_object(
      'solde', public.solde_fidelite(v_uid),
      'gagnes', (select coalesce(sum(points), 0) from public.fidelite_gains where compte_id = v_uid),
      'en_cours', (select coalesce(sum(fidelite), 0) from public.demandes
        where compte_id = v_uid and fidelite > 0 and paiement_moyen is null and statut <> 'annulee')),
    'reprises', coalesce((
      select jsonb_agg(jsonb_build_object('code', r.code, 'modele', r.modele, 'statut', r.statut, 'offre', r.offre,
        'cree_le', r.cree_le) order by r.cree_le desc)
      from public.reprises r where r.compte_id = v_uid), '[]'),
    'installations', coalesce((
      select jsonb_agg(jsonb_build_object('numero', c.numero, 'code', d.code, 'statut', d.statut) order by d.creee_le desc)
      from public.demandes d join public.commandes c on c.id = d.commande_id
      where d.compte_id = v_uid or c.telephone = v_tel), '[]'::jsonb)
  );

  -- Parrainage : code créé à la première visite d'un client.
  if v_p.role = 'client' then
    v_code := v_p.code_parrainage;
    while v_code is null loop
      v_code := 'AMI-' || public.suffixe_aleatoire();
      begin
        update public.profils set code_parrainage = v_code where user_id = v_uid;
      exception when unique_violation then
        v_code := null;
      end;
    end loop;
    v_r := v_r || jsonb_build_object('parrainage', jsonb_build_object(
      'code', v_code,
      'filleuls', (select count(*) from public.demandes where parrain_id = v_uid),
      'gagnes', (select count(*) from public.avoirs where compte_id = v_uid),
      'disponible', (select coalesce(sum(montant), 0) from public.avoirs where compte_id = v_uid and utilise_sur is null),
      'en_cours', (select coalesce(sum(d.avoir), 0) from public.demandes d
        where d.compte_id = v_uid and d.avoir > 0 and d.paiement_moyen is null)));
  end if;
  return v_r;
end;
$$;

revoke all on function public.mon_espace() from public, anon;
grant execute on function public.mon_espace() to authenticated;

drop function public.mon_espace_v40();
drop function public.mon_espace_v28();
drop function public.mon_espace_v26();
drop function public.mon_espace_base();
