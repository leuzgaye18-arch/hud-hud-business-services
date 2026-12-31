-- Passeport des équipements : deux corrections après relecture.
-- À exécuter une seule fois après 0035_passeport_equipements.sql.
--   1. L'équipe ne peut plus rattacher au passeport d'un client le dossier d'un autre client :
--      l'historique du passeport montrerait ce dossier (code, travaux, technicien) au mauvais client.
--   2. Le prix d'achat et la référence d'achat d'un équipement restent réservés au gérant :
--      la secrétaire n'a pas accès à l'argent.

-- ---------- 1. Rattacher un dossier : même client seulement ----------

create or replace function public.admin_lier_demande_equipement(p_code text, p_equipement uuid) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_nom text := public.exiger_administrateur();
  v_code text := upper(btrim(p_code));
  v_proprietaire uuid;
  v_compte uuid;
  v_telephone text;
begin
  select compte_id into v_proprietaire from public.equipements where id = p_equipement;
  if not found then
    raise exception 'equipement_introuvable';
  end if;
  select compte_id, telephone into v_compte, v_telephone from public.demandes where code = v_code;
  if not found then
    raise exception 'dossier_introuvable';
  end if;
  -- Passeport sans compte (saisi par l'équipe) : aucun client ne voit l'historique, le rattachement est libre.
  if v_proprietaire is not null and not (
    v_compte = v_proprietaire
    -- Dossier envoyé sans compte : il doit venir du même numéro que le propriétaire.
    or (v_compte is null and exists (
      select 1 from public.profils p
      where p.user_id = v_proprietaire
        and right(regexp_replace(coalesce(p.telephone, ''), '\D', '', 'g'), 9)
          = right(regexp_replace(v_telephone, '\D', '', 'g'), 9)))) then
    raise exception 'autre_client';
  end if;
  update public.demandes set equipement_id = p_equipement where code = v_code;
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_nom, 'ÉQUIPEMENT', v_code, 'Dossier rattaché à un passeport.');
end;
$$;

-- ---------- 2. Prix d'achat : gérant seulement ----------

create or replace function public.admin_equipements() returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_gerant boolean;
begin
  perform public.exiger_administrateur();
  v_gerant := public.mon_role_admin() is not distinct from 'gerant';
  return coalesce((
    select jsonb_agg(
      (case when v_gerant then public.equipement_json(e, false)
        else public.equipement_json(e, false) - array['prix_achat', 'reference_achat'] end)
      || jsonb_build_object(
        'client', (select jsonb_build_object('nom', p.nom, 'telephone', p.telephone) from public.profils p where p.user_id = e.compte_id))
      order by e.cree_le desc)
    from public.equipements e), '[]');
end;
$$;

-- La secrétaire ne modifie pas non plus ces deux champs : ils sont ignorés s'ils arrivent de sa part.
create or replace function public.admin_enregistrer_equipement(p_id uuid, p_valeurs jsonb) returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_nom text := public.exiger_administrateur();
  v_gerant boolean := public.mon_role_admin() is not distinct from 'gerant';
  v public.equipements;
  v_avant public.equipements;
  v_id uuid;
begin
  if p_id is null then
    v := public.equipement_neuf();
  else
    select * into v from public.equipements where id = p_id for update;
    if not found then
      raise exception 'equipement_introuvable';
    end if;
  end if;
  v_avant := v;
  if not v_gerant then
    p_valeurs := p_valeurs - 'prix_achat' - 'reference_achat';
  end if;
  begin
    v := public.equipement_champs(v, p_valeurs);
    if p_valeurs ? 'compte_id' then v.compte_id := nullif(p_valeurs->>'compte_id', '')::uuid; end if;
    if p_valeurs ? 'origine' then v.origine := p_valeurs->>'origine'; end if;
    if p_valeurs ? 'fournisseur' then v.fournisseur := btrim(coalesce(p_valeurs->>'fournisseur', '')); end if;
    if p_valeurs ? 'prix_achat' then v.prix_achat := nullif(p_valeurs->>'prix_achat', '')::integer; end if;
    if p_valeurs ? 'reference_achat' then v.reference_achat := btrim(coalesce(p_valeurs->>'reference_achat', '')); end if;
    if p_valeurs ? 'technicien' then v.technicien := btrim(coalesce(p_valeurs->>'technicien', '')); end if;
    if p_valeurs ? 'statut' then v.statut := p_valeurs->>'statut'; end if;
    if p_valeurs ? 'garantie_debut' then v.garantie_debut := nullif(p_valeurs->>'garantie_debut', '')::date; end if;
    if p_valeurs ? 'garantie_fin' then v.garantie_fin := nullif(p_valeurs->>'garantie_fin', '')::date; end if;
    if p_valeurs ? 'garantie_conditions' then v.garantie_conditions := btrim(coalesce(p_valeurs->>'garantie_conditions', '')); end if;
    if p_valeurs ? 'prochaine_maintenance' then v.prochaine_maintenance := nullif(p_valeurs->>'prochaine_maintenance', '')::date; end if;
  exception when others then
    raise exception 'saisie_invalide';
  end;
  if v_avant.compte_id is not null and v.compte_id is distinct from v_avant.compte_id then
    raise exception 'transfert_interdit';
  end if;
  if (v.garantie_debut, v.garantie_fin, v.garantie_conditions) is distinct from
     (v_avant.garantie_debut, v_avant.garantie_fin, v_avant.garantie_conditions) then
    v.garantie_source := 'hudhud';
  end if;
  v_id := public.equipement_ecrire(v);
  insert into public.journal_admin (acteur, action, cible, details)
  values (v_nom, 'ÉQUIPEMENT', left(v.nom, 120), case when p_id is null then 'Passeport créé.' else 'Passeport modifié.' end);
  return v_id;
end;
$$;

revoke all on function public.admin_lier_demande_equipement(text, uuid), public.admin_equipements(),
  public.admin_enregistrer_equipement(uuid, jsonb) from public, anon;
grant execute on function public.admin_lier_demande_equipement(text, uuid), public.admin_equipements(),
  public.admin_enregistrer_equipement(uuid, jsonb) to authenticated;
