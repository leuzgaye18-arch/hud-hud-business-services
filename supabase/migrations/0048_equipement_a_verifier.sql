-- ============================================================================
-- 0048 · Appareil déclaré par le client : « à vérifier » par Hud Hud
-- À exécuter une seule fois après 0047_espace_client_v2.sql.
--
-- Choix de l'utilisateur (2027-01-02), parcours B de la maquette V2 :
--   * Un appareil que le client ajoute lui-même à son parc arrive « à vérifier ».
--     Il n'a pas encore de passeport validé : pas de fiche publique par QR code.
--   * L'équipe (gérant ou secrétaire) vérifie les informations et les photos, puis :
--       - valide : l'appareil passe « actif », son passeport est créé ;
--       - refuse (motif écrit) : l'appareil est archivé, le motif est noté au journal.
--   * Le client ne peut pas changer lui-même l'état tant que la vérification n'est pas faite.
--   * Les achats faits chez Hud Hud (enregistrer_achat) et la saisie par l'équipe ne passent pas
--     par cette étape.
--   * Différent de 0047 : 0047 vérifie la compatibilité avant une installation ; 0048 vérifie
--     l'appareil lui-même au moment où il entre dans le parc.
-- ============================================================================

-- ---------- Nouvel état ----------
do $$
declare
  v_nom text;
begin
  select conname into v_nom from pg_constraint
  where conrelid = 'public.equipements'::regclass and contype = 'c'
    and pg_get_constraintdef(oid) like '%statut%' and pg_get_constraintdef(oid) like '%a_controler%';
  if v_nom is not null then
    execute format('alter table public.equipements drop constraint %I', v_nom);
  end if;
end;
$$;

alter table public.equipements add constraint equipements_statut_check
  check (statut in ('a_verifier', 'actif', 'a_controler', 'en_reparation', 'hors_service', 'archive'));

create index if not exists equipements_a_verifier_idx on public.equipements (cree_le) where statut = 'a_verifier';

-- ---------- Saisie par le client ----------
create or replace function public.enregistrer_equipement(p_id uuid, p_valeurs jsonb) returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v public.equipements;
  v_neuf boolean := p_id is null;
begin
  if v_uid is null then
    raise exception 'connexion_requise';
  end if;
  if v_neuf then
    if (select count(*) from public.equipements where compte_id = v_uid) >= 500 then
      raise exception 'trop_d_equipements';
    end if;
    v := public.equipement_neuf();
    v.compte_id := v_uid;
  else
    select * into v from public.equipements where id = p_id and compte_id = v_uid for update;
    if not found then
      raise exception 'equipement_introuvable';
    end if;
  end if;

  begin
    v := public.equipement_champs(v, p_valeurs);
    -- Ce qu'Hud Hud a établi (vente, garantie) ne se modifie pas côté client.
    if v.origine = 'ailleurs' then
      if p_valeurs ? 'fournisseur' then v.fournisseur := btrim(coalesce(p_valeurs->>'fournisseur', '')); end if;
      if p_valeurs ? 'prix_achat' then v.prix_achat := nullif(p_valeurs->>'prix_achat', '')::integer; end if;
      if p_valeurs ? 'reference_achat' then v.reference_achat := btrim(coalesce(p_valeurs->>'reference_achat', '')); end if;
    end if;
    if v.garantie_source = 'client' then
      if p_valeurs ? 'garantie_debut' then v.garantie_debut := nullif(p_valeurs->>'garantie_debut', '')::date; end if;
      if p_valeurs ? 'garantie_fin' then v.garantie_fin := nullif(p_valeurs->>'garantie_fin', '')::date; end if;
      if p_valeurs ? 'garantie_conditions' then v.garantie_conditions := btrim(coalesce(p_valeurs->>'garantie_conditions', '')); end if;
    end if;
  exception when others then
    raise exception 'saisie_invalide';
  end;

  if v_neuf then
    -- Déclaré par le client : Hud Hud vérifie avant de créer le passeport.
    v.statut := 'a_verifier';
  elsif p_valeurs ? 'statut' and p_valeurs->>'statut' <> v.statut then
    if v.statut = 'a_verifier' or p_valeurs->>'statut' not in ('actif', 'a_controler', 'hors_service', 'archive') then
      raise exception 'statut_reserve';
    end if;
    v.statut := p_valeurs->>'statut';
  end if;
  if p_valeurs ? 'abonnement_id' then
    v.abonnement_id := nullif(p_valeurs->>'abonnement_id', '')::uuid;
    if v.abonnement_id is not null and not exists (
      select 1 from public.abonnements where id = v.abonnement_id and compte_id = v_uid and statut = 'actif') then
      raise exception 'contrat_introuvable';
    end if;
  end if;
  return public.equipement_ecrire(v);
end;
$$;

-- ---------- Fiche publique (QR) : rien tant que ce n'est pas vérifié ----------
create or replace function public.fiche_equipement(p_jeton text) returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'categorie', e.categorie,
    'marque', e.marque,
    'modele', e.modele,
    'statut', e.statut,
    'garantie_hudhud', e.garantie_source = 'hudhud' and e.garantie_fin >= (now() at time zone 'Africa/Dakar')::date,
    'derniere_intervention', (
      select to_char(max(o.le), 'YYYY-MM') from public.equipement_operations o
      where o.equipement_id = e.id and o.statut = 'terminee'))
  from public.equipements e
  where e.jeton = p_jeton and e.statut not in ('archive', 'a_verifier');
$$;

-- ---------- Décision de l'équipe ----------
create function public.admin_verifier_equipement(p_id uuid, p_decision text, p_motif text default '')
returns text
language plpgsql security definer
set search_path = ''
as $$
declare
  v_nom text := public.exiger_administrateur();
  v public.equipements;
  v_motif text := btrim(coalesce(p_motif, ''));
begin
  if p_decision not in ('valider', 'refuser') then
    raise exception 'decision_invalide';
  end if;
  select * into v from public.equipements where id = p_id for update;
  if not found then
    raise exception 'equipement_introuvable';
  end if;
  if v.statut <> 'a_verifier' then
    raise exception 'deja_verifie';
  end if;
  if p_decision = 'refuser' and char_length(v_motif) < 5 then
    raise exception 'motif_requis';
  end if;

  update public.equipements
  set statut = case when p_decision = 'valider' then 'actif' else 'archive' end, maj_le = now()
  where id = p_id;

  insert into public.journal_admin (acteur, action, cible, details)
  values (v_nom, 'ÉQUIPEMENT', left(v.nom, 120),
    case when p_decision = 'valider' then 'Appareil déclaré vérifié : passeport créé.'
      else left('Appareil déclaré refusé : ' || v_motif, 800) end);
  return case when p_decision = 'valider' then 'actif' else 'archive' end;
end;
$$;

revoke all on function public.admin_verifier_equipement(uuid, text, text) from public, anon;
grant execute on function public.admin_verifier_equipement(uuid, text, text) to authenticated;
