-- 0021 : suivi des frais de livraison (mode « livraison » de la migration 0020).
-- Le client paie 2 500 FCFA pour la course aller ; le retour est offert par Hud Hud.
-- L'administration note le livreur choisi, puis l'encaissement des frais (espèces, Wave ou Orange Money).
-- Le client ne voit rien de plus : ces informations restent dans l'administration.

alter table public.demandes
  add column if not exists livreur text not null default '',
  add column if not exists frais_livraison_montant integer,
  add column if not exists frais_livraison_moyen text
    check (frais_livraison_moyen in ('especes', 'wave', 'orange_money')),
  add column if not exists frais_livraison_payes_le timestamptz;

-- p_moyen vide : frais pas encore encaissés (ou encaissement annulé).
create function public.admin_livraison(p_code text, p_livreur text, p_moyen text) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_nom text := public.exiger_administrateur();
  v_d public.demandes;
  v_livreur text := left(btrim(coalesce(p_livreur, '')), 80);
  v_moyen text := nullif(btrim(coalesce(p_moyen, '')), '');
  v_details text[] := '{}';
begin
  if v_moyen is not null and v_moyen not in ('especes', 'wave', 'orange_money') then
    raise exception 'moyen_invalide';
  end if;
  select * into v_d from public.demandes where code = p_code for update;
  if not found then
    raise exception 'dossier_introuvable';
  end if;
  if v_d.mode <> 'livraison' then
    raise exception 'mode_invalide';
  end if;

  if v_livreur is distinct from v_d.livreur then
    v_details := v_details || case when v_livreur = '' then 'Livreur retiré.' else 'Livreur : ' || v_livreur || '.' end;
  end if;
  if v_moyen is distinct from v_d.frais_livraison_moyen then
    v_details := v_details || case
      when v_moyen is null then 'Encaissement des frais de livraison annulé.'
      else 'Frais de livraison encaissés : 2 500 FCFA (' ||
        case v_moyen when 'especes' then 'espèces' when 'wave' then 'Wave' else 'Orange Money' end || ').'
    end;
  end if;
  if cardinality(v_details) = 0 then
    return;
  end if;

  update public.demandes set
    livreur = v_livreur,
    frais_livraison_moyen = v_moyen,
    -- Montant fixe du site (FRAIS_RECUPERATION) ; gardé tel qu'encaissé si le tarif change plus tard.
    frais_livraison_montant = case when v_moyen is null then null else coalesce(v_d.frais_livraison_montant, 2500) end,
    frais_livraison_payes_le = case
      when v_moyen is null then null
      when v_d.frais_livraison_moyen is not null then v_d.frais_livraison_payes_le
      else now()
    end
  where id = v_d.id;

  insert into public.journal_admin (acteur, action, cible, details)
  values (v_nom, 'LIVRAISON', v_d.code, array_to_string(v_details, ' '));
end;
$$;

revoke all on function public.admin_livraison(text, text, text) from public, anon, authenticated;
grant execute on function public.admin_livraison(text, text, text) to authenticated;
