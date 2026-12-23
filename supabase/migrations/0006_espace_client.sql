-- Espace client : les vraies demandes, commandes, abonnements et réponses du client connecté avec Google.
-- À exécuter une seule fois après 0005_comptes.sql.
-- Ce qui est créé une fois connecté est relié au compte et s'affiche en entier.
-- Ce qui a été créé avant, avec le même numéro, s'affiche seulement en résumé (code, appareil, statut) :
-- le numéro n'est pas vérifié par SMS, il ne doit donc pas suffire à lire une facture ou une adresse.

alter table public.demandes add column compte_id uuid references auth.users (id) on delete set null;
alter table public.commandes add column compte_id uuid references auth.users (id) on delete set null;
alter table public.abonnements add column compte_id uuid references auth.users (id) on delete set null;
alter table public.messages_clients add column compte_id uuid references auth.users (id) on delete set null;

create index demandes_compte_idx on public.demandes (compte_id) where compte_id is not null;
create index commandes_compte_idx on public.commandes (compte_id) where compte_id is not null;
create index abonnements_compte_idx on public.abonnements (compte_id) where compte_id is not null;
create index messages_clients_compte_idx on public.messages_clients (compte_id) where compte_id is not null;

-- Relie chaque création au compte connecté, sans changer les fonctions qui créent.
-- Un visiteur sans compte n'a pas d'identifiant : la colonne reste vide.
create function public.relier_compte() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  new.compte_id := (select auth.uid());
  return new;
end;
$$;

revoke all on function public.relier_compte from public, anon, authenticated;

create trigger demandes_relier_compte before insert on public.demandes
  for each row execute function public.relier_compte();
create trigger commandes_relier_compte before insert on public.commandes
  for each row execute function public.relier_compte();
create trigger abonnements_relier_compte before insert on public.abonnements
  for each row execute function public.relier_compte();
create trigger messages_clients_relier_compte before insert on public.messages_clients
  for each row execute function public.relier_compte();

-- Tout l'espace du client connecté, en une seule lecture.
create function public.mon_espace() returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_tel text;
begin
  if v_uid is null then
    raise exception 'connexion_requise';
  end if;
  select telephone into v_tel from public.profils where user_id = v_uid;
  if v_tel is null then
    raise exception 'profil_requis';
  end if;

  return jsonb_build_object(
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
            from public.lignes_commande l where l.commande_id = c.id), '[]')) as j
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
        'entreprise', case when b.compte_id is not null then b.entreprise end) order by b.cree_le desc)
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
      ) x), '[]')
  );
end;
$$;

revoke all on function public.mon_espace from public, anon, authenticated;
grant execute on function public.mon_espace to authenticated;
