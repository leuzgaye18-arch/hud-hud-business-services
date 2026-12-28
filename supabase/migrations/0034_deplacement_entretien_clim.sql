-- 0034 : frais de déplacement du technicien et entretien des climatiseurs.
-- À exécuter une fois, après 0033. Peut être relancée sans risque.
-- Le montant du déplacement (5 000 FCFA dans les zones listées, à fixer ailleurs) est une ligne
-- « déplacement » du devis détaillé : il est compris dans le prix et toujours dû.
-- Le forfait de nettoyage (20 000 FCFA par clim, déplacement compris) et les rappels
-- (6 mois après une intervention clim, campagne en mars) sont calculés dans le site.

-- ============================================================================
-- 1. Devis refusé : le déplacement du devis s'ajoute au diagnostic (mêmes règles que donnees/diagnostic.ts).
-- ============================================================================

create or replace function public.frais_diagnostic(p_d public.demandes) returns integer
language sql stable set search_path = '' as $$
  select (case when p_d.appareil_id like 'ordinateur%' then 5000 else 2000 end)
    + coalesce((
        select sum((l->>'montant')::integer)
        from jsonb_array_elements(case when jsonb_typeof(p_d.devis_lignes) = 'array' then p_d.devis_lignes else '[]'::jsonb end) l
        where l->>'type' = 'deplacement' and (l->>'montant') ~ '^[0-9]{1,9}$'
      ), 0)::integer;
$$;
revoke all on function public.frais_diagnostic(public.demandes) from public, anon, authenticated;

-- ============================================================================
-- 2. Campagne clim de mars : clé « clim:ANNÉE:NUMÉRO » dans les rappels déjà faits.
-- ============================================================================

create or replace function public.admin_rappel(p_cle text, p_prevenu boolean default true) returns void
language plpgsql security definer set search_path = '' as $$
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
end;
$$;
revoke all on function public.admin_rappel(text, boolean) from public, anon, authenticated;
grant execute on function public.admin_rappel(text, boolean) to authenticated;

-- ============================================================================
-- 3. Page d'accueil : le forfait de nettoyage des climatiseurs.
-- ============================================================================

insert into public.services_site (nom, description, tarif, delai, garantie) values
  ('Nettoyage de climatiseur',
   'Filtres, unité intérieure et extérieure, évacuation de l’eau et contrôle du gaz. Forfait par clim, déplacement compris ; recharge de gaz en plus.',
   20000, '1 h par clim, déplacement compris', '3 mois')
on conflict (nom) do nothing;
