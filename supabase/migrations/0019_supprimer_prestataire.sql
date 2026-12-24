-- Suppression définitive d'un prestataire (ou d'une candidature non souhaitée) par l'administration.
-- À exécuter une seule fois dans Supabase (SQL Editor), après les migrations 0001 à 0018.
--
-- Refusée tant qu'une mission du prestataire est ouverte (sollicitée, affectée, diagnostic, en cours, suspendue) :
-- il faut d'abord la réaffecter ou l'annuler.
-- Sinon :
--   - sa fiche et ses messages sont effacés, son compte Google perd l'accès à l'espace prestataire ;
--   - les dossiers passés gardent son nom (colonne prestataire_nom) et leurs photos d'intervention ;
--   - l'action est inscrite au journal.

alter table public.demandes
  add column if not exists prestataire_nom text check (char_length(prestataire_nom) <= 120);

-- Les photos d'intervention restent dans le dossier quand leur auteur est supprimé.
alter table public.photos_interventions
  alter column prestataire_id drop not null,
  drop constraint if exists photos_interventions_prestataire_id_fkey,
  add constraint photos_interventions_prestataire_id_fkey
    foreign key (prestataire_id) references public.candidatures_prestataires (id) on delete set null;

create function public.admin_supprimer_prestataire(p_id uuid) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_admin text := public.exiger_administrateur();
  v_nom text;
  v_dossiers integer;
begin
  select nom into v_nom from public.candidatures_prestataires where id = p_id for update;
  if not found then
    raise exception 'prestataire_introuvable';
  end if;

  if exists (
    select 1 from public.demandes
    where prestataire_id = p_id and statut in ('sollicite', 'affectee', 'diagnostic', 'en_cours', 'suspendue')
  ) then
    raise exception 'missions_en_cours';
  end if;

  update public.demandes set prestataire_nom = v_nom, prestataire_id = null where prestataire_id = p_id;
  get diagnostics v_dossiers = row_count;

  delete from public.candidatures_prestataires where id = p_id;

  insert into public.journal_admin (acteur, action, cible, details) values
    (v_admin, 'PRESTATAIRE SUPPRIMÉ', v_nom,
     case when v_dossiers > 0
       then format('Fiche supprimée définitivement. %s dossier(s) passé(s) gardent son nom.', v_dossiers)
       else 'Fiche supprimée définitivement.' end);
end;
$$;

revoke all on function public.admin_supprimer_prestataire(uuid) from public, anon, authenticated;
grant execute on function public.admin_supprimer_prestataire(uuid) to authenticated;
