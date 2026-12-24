-- Suppression définitive d'un matériel de la boutique, depuis l'administration.
-- À exécuter une seule fois après 0015_photos_interventions.sql.
--
-- Un matériel déjà présent dans une commande n'est jamais supprimé : l'historique des commandes
-- et les factures en ont besoin. On le retire alors simplement de la boutique (case « Visible »).

create function public.admin_supprimer_produit(p_id text) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_nom text := public.exiger_administrateur();
  v_produit text;
begin
  if exists (select 1 from public.lignes_commande where produit_id = p_id) then
    raise exception 'produit_commande';
  end if;
  delete from public.produits where id = p_id returning nom into v_produit;
  if not found then
    raise exception 'produit_introuvable';
  end if;
  insert into public.journal_admin (acteur, action, cible, details) values
    (v_nom, 'MATÉRIEL SUPPRIMÉ', v_produit, 'Matériel supprimé de la boutique.');
end;
$$;

revoke all on function public.admin_supprimer_produit(text) from public, anon, authenticated;
grant execute on function public.admin_supprimer_produit(text) to authenticated;
