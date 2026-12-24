-- Photos d'intervention envoyées par le prestataire depuis sa mission.
-- À exécuter une seule fois après 0014_messagerie_prestataires.sql.
--
-- Seule l'équipe Hud Hud les voit (fiche du dossier), avec le prestataire qui les a prises.
-- Le client n'y a pas accès. Rangement : photos-interventions/<code mission>/<identifiant>.jpg
-- Ajout et retrait possibles tant que la mission est en cours ; ensuite, lecture seule.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos-interventions', 'photos-interventions', false, 5242880, array['image/jpeg']);

create table public.photos_interventions (
  chemin text primary key
    check (chemin ~ '^HH-[A-Z0-9-]{4,40}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'),
  demande_id uuid not null references public.demandes (id) on delete cascade,
  prestataire_id uuid not null references public.candidatures_prestataires (id),
  cree_le timestamptz not null default now()
);

create index photos_interventions_demande_idx on public.photos_interventions (demande_id, cree_le);

alter table public.photos_interventions enable row level security;
revoke all on public.photos_interventions from anon, authenticated;

-- Statuts où le prestataire peut encore ajouter ou retirer une photo.
create function public.mission_photos_ouvertes(p_statut text) returns boolean
language sql immutable
set search_path = ''
as $$
  select p_statut in ('affectee', 'diagnostic', 'en_cours', 'suspendue')
$$;

-- Vrai si le chemin désigne une mission confiée au prestataire connecté
-- (encore en cours quand p_en_cours est vrai). Ne lève jamais d'erreur : sert aux règles du stockage.
create function public.ma_mission_photo(p_chemin text, p_en_cours boolean) returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profils p
    join public.candidatures_prestataires c on c.id = p.prestataire_id and c.statut = 'acceptee'
    join public.demandes d on d.prestataire_id = c.id
    where p.user_id = (select auth.uid())
      and d.code = split_part(p_chemin, '/', 1)
      and (not p_en_cours or public.mission_photos_ouvertes(d.statut))
  )
$$;

create policy "Dépôt des photos d'intervention par le prestataire"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'photos-interventions'
    and name ~ '^HH-[A-Z0-9-]{4,40}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
    and (select public.ma_mission_photo(name, true))
  );

create policy "Lecture des photos d'intervention"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'photos-interventions'
    and ((select public.est_administrateur()) or (select public.ma_mission_photo(name, false)))
  );

create policy "Retrait des photos d'intervention par le prestataire"
  on storage.objects for delete to authenticated
  using (bucket_id = 'photos-interventions' and (select public.ma_mission_photo(name, true)));

-- ---------- Côté prestataire ----------

-- Enregistre une photo déjà déposée dans le stockage. 12 photos au plus par mission.
create function public.prestataire_ajouter_photo(p_code text, p_chemin text) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_moi public.candidatures_prestataires := public.mon_prestataire();
  v_demande public.demandes;
begin
  select * into v_demande from public.demandes where code = p_code and prestataire_id = v_moi.id;
  if not found then
    raise exception 'mission_introuvable';
  end if;
  if not public.mission_photos_ouvertes(v_demande.statut) then
    raise exception 'mission_fermee';
  end if;
  if split_part(p_chemin, '/', 1) <> p_code
     or not exists (select 1 from storage.objects where bucket_id = 'photos-interventions' and name = p_chemin) then
    raise exception 'photo_introuvable';
  end if;
  if (select count(*) from public.photos_interventions where demande_id = v_demande.id) >= 12 then
    raise exception 'trop_de_photos';
  end if;

  insert into public.photos_interventions (chemin, demande_id, prestataire_id)
  values (p_chemin, v_demande.id, v_moi.id)
  on conflict (chemin) do nothing;
end;
$$;

-- Retire une photo de la mission (le site efface ensuite le fichier).
create function public.prestataire_retirer_photo(p_chemin text) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_moi public.candidatures_prestataires := public.mon_prestataire();
begin
  delete from public.photos_interventions f
  using public.demandes d
  where f.chemin = p_chemin
    and d.id = f.demande_id
    and d.prestataire_id = v_moi.id
    and public.mission_photos_ouvertes(d.statut);
  if not found then
    raise exception 'mission_fermee';
  end if;
end;
$$;

-- Chemins des photos d'une de mes missions, de la plus ancienne à la plus récente.
create function public.photos_mission(p_code text) returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_moi public.candidatures_prestataires := public.mon_prestataire();
begin
  return coalesce((
    select jsonb_agg(f.chemin order by f.cree_le, f.chemin)
    from public.photos_interventions f
    join public.demandes d on d.id = f.demande_id
    where d.code = p_code and d.prestataire_id = v_moi.id), '[]');
end;
$$;

-- ---------- Côté administration ----------

create function public.admin_photos_dossier(p_code text) returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
begin
  perform public.exiger_administrateur();
  return coalesce((
    select jsonb_agg(jsonb_build_object('chemin', f.chemin, 'cree_le', f.cree_le, 'prestataire', c.nom)
                     order by f.cree_le, f.chemin)
    from public.photos_interventions f
    join public.demandes d on d.id = f.demande_id
    join public.candidatures_prestataires c on c.id = f.prestataire_id
    where d.code = p_code), '[]');
end;
$$;

-- ---------- Droits ----------

revoke all on function public.mission_photos_ouvertes(text), public.ma_mission_photo(text, boolean),
  public.prestataire_ajouter_photo(text, text), public.prestataire_retirer_photo(text),
  public.photos_mission(text), public.admin_photos_dossier(text)
  from public, anon, authenticated;

-- ma_mission_photo sert aux règles du stockage, évaluées avec les droits du compte connecté.
grant execute on function public.ma_mission_photo(text, boolean),
  public.prestataire_ajouter_photo(text, text), public.prestataire_retirer_photo(text),
  public.photos_mission(text), public.admin_photos_dossier(text)
  to authenticated;
