-- Comptes clients et prestataires ouverts avec Google.
-- À exécuter une seule fois après 0004_contenu.sql.
-- Google donne le nom et le courriel ; le téléphone est demandé avant d'entrer.
-- Un compte prestataire n'ouvre l'espace de travail qu'après l'accord de l'administration :
-- le numéro saisi n'est pas vérifié par SMS, il ne suffit donc pas à prouver l'identité.

create table public.profils (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role text not null check (role in ('client', 'prestataire')),
  nom text not null check (char_length(nom) between 2 and 120),
  telephone text not null check (telephone ~ '^\+221(7[05-8]|3[03])\d{7}$'),
  courriel text not null default '' check (char_length(courriel) <= 200),
  prestataire_id uuid references public.candidatures_prestataires (id) on delete set null,
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now()
);

create index profils_telephone_idx on public.profils (telephone);
create unique index profils_prestataire_idx on public.profils (prestataire_id) where prestataire_id is not null;

alter table public.profils enable row level security;
revoke all on public.profils from anon, authenticated;

-- Le profil de la personne connectée, avec l'accès à l'espace prestataire.
create function public.mon_profil() returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'role', p.role,
    'nom', p.nom,
    'telephone', p.telephone,
    'courriel', p.courriel,
    'acces_prestataire', coalesce(c.statut = 'acceptee', false),
    'prestataire', case when c.statut = 'acceptee' then c.nom end
  )
  from public.profils p
  left join public.candidatures_prestataires c on c.id = p.prestataire_id
  where p.user_id = (select auth.uid());
$$;

-- Crée ou complète le profil. Le courriel vient du compte Google, jamais du navigateur.
create function public.enregistrer_profil(p_role text, p_nom text, p_telephone text) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  -- 77 123 45 67, 221771234567, 00221… et +221… donnent tous +221771234567.
  v_telephone text := regexp_replace(regexp_replace(coalesce(p_telephone, ''), '\D', '', 'g'), '^00', '');
  v_nom text := btrim(coalesce(p_nom, ''));
begin
  if v_uid is null then
    raise exception 'connexion_requise';
  end if;
  if p_role not in ('client', 'prestataire') then
    raise exception 'role_invalide';
  end if;
  if char_length(v_telephone) = 9 then
    v_telephone := '221' || v_telephone;
  end if;
  v_telephone := '+' || v_telephone;

  insert into public.profils as p (user_id, role, nom, telephone, courriel)
  values (v_uid, p_role, v_nom, v_telephone,
          coalesce((select email from auth.users where id = v_uid), ''))
  on conflict (user_id) do update
    set nom = excluded.nom,
        telephone = excluded.telephone,
        courriel = excluded.courriel,
        -- Un prestataire autorisé garde son rôle ; changer de numéro retire l'accès.
        role = case when p.prestataire_id is null then excluded.role else p.role end,
        prestataire_id = case when p.telephone = excluded.telephone then p.prestataire_id end,
        maj_le = now();

  return public.mon_profil();
end;
$$;

-- ---------- Administration ----------

create function public.admin_comptes() returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
begin
  perform public.exiger_administrateur();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', user_id, 'role', role, 'nom', nom, 'telephone', telephone, 'courriel', courriel,
      'prestataire_id', prestataire_id, 'cree_le', cree_le
    ) order by cree_le desc)
    from public.profils), '[]');
end;
$$;

-- Relie un compte Google à une candidature acceptée, ou retire ce lien (p_prestataire nul).
create function public.admin_autoriser_compte(p_compte uuid, p_prestataire uuid) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_nom text := public.exiger_administrateur();
  v_compte public.profils;
  v_cible text;
begin
  select * into v_compte from public.profils where user_id = p_compte;
  if not found then
    raise exception 'compte_introuvable';
  end if;
  if p_prestataire is not null then
    select nom into v_cible from public.candidatures_prestataires where id = p_prestataire and statut = 'acceptee';
    if v_cible is null then
      raise exception 'prestataire_non_valide';
    end if;
    update public.profils set prestataire_id = null where prestataire_id = p_prestataire and user_id <> p_compte;
  end if;
  update public.profils
    set prestataire_id = p_prestataire, role = case when p_prestataire is null then role else 'prestataire' end
    where user_id = p_compte;
  insert into public.journal_admin (acteur, action, cible, details) values
    (v_nom, 'ACCÈS PRESTATAIRE', coalesce(v_cible, v_compte.nom),
     case when p_prestataire is null
       then 'Connexion Google retirée (' || v_compte.courriel || ').'
       else 'Connexion Google autorisée (' || v_compte.courriel || ').' end);
end;
$$;

revoke all on function public.mon_profil, public.enregistrer_profil, public.admin_comptes,
  public.admin_autoriser_compte from public, anon, authenticated;
grant execute on function public.mon_profil, public.enregistrer_profil, public.admin_comptes,
  public.admin_autoriser_compte to authenticated;
