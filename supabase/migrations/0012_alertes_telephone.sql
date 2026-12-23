-- Alertes téléphone pour l'équipe : une notification à chaque nouvelle demande de devis.
--
-- Chemin : nouvelle ligne dans public.demandes
--   → déclencheur (pg_net) qui appelle la fonction Edge « alerte-equipe » avec le seul code de la demande
--   → la fonction relit la demande, l'envoie une seule fois aux téléphones abonnés (Web Push, clés VAPID).
-- Aucun secret ici : la fonction ne fait confiance qu'à la base (demande récente, pas encore signalée).

create extension if not exists pg_net with schema extensions;

-- Une seule alerte par demande, même si l'appel est répété.
alter table public.demandes add column alerte_envoyee_le timestamptz;

-- Téléphones (ou ordinateurs) de l'équipe qui ont activé les alertes.
create table public.abonnements_push (
  endpoint text primary key check (endpoint like 'https://%' and char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) between 20 and 200),
  auth text not null check (char_length(auth) between 10 and 100),
  user_id uuid not null references public.administrateurs (user_id) on delete cascade,
  appareil text not null default '' check (char_length(appareil) <= 120),
  cree_le timestamptz not null default now()
);

-- Aucune lecture directe depuis le site : tout passe par les fonctions ci-dessous.
alter table public.abonnements_push enable row level security;
revoke all on public.abonnements_push from anon, authenticated;

create function public.admin_activer_alertes(p_endpoint text, p_p256dh text, p_auth text, p_appareil text default '')
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform public.exiger_administrateur();
  insert into public.abonnements_push (endpoint, p256dh, auth, user_id, appareil)
  values (p_endpoint, p_p256dh, p_auth, (select auth.uid()), left(coalesce(p_appareil, ''), 120))
  on conflict (endpoint) do update
    set p256dh = excluded.p256dh, auth = excluded.auth, user_id = excluded.user_id,
        appareil = excluded.appareil, cree_le = now();
end;
$$;

create function public.admin_desactiver_alertes(p_endpoint text)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform public.exiger_administrateur();
  delete from public.abonnements_push where endpoint = p_endpoint and user_id = (select auth.uid());
end;
$$;

-- Vrai si cet appareil reçoit déjà les alertes.
create function public.admin_alertes_actives(p_endpoint text)
returns boolean
language plpgsql stable security definer
set search_path = ''
as $$
begin
  perform public.exiger_administrateur();
  return exists (select 1 from public.abonnements_push where endpoint = p_endpoint);
end;
$$;

revoke all on function public.admin_activer_alertes(text, text, text, text) from public, anon;
revoke all on function public.admin_desactiver_alertes(text) from public, anon;
revoke all on function public.admin_alertes_actives(text) from public, anon;
grant execute on function public.admin_activer_alertes(text, text, text, text) to authenticated;
grant execute on function public.admin_desactiver_alertes(text) to authenticated;
grant execute on function public.admin_alertes_actives(text) to authenticated;

-- Prévient la fonction d'envoi. Une erreur ici ne doit jamais empêcher le client d'envoyer sa demande.
create function public.alerter_nouvelle_demande()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  begin
    perform net.http_post(
      url := 'https://vbjmzgfwtoosclfdnqic.supabase.co/functions/v1/alerte-equipe',
      body := jsonb_build_object('code', new.code),
      headers := '{"Content-Type": "application/json"}'::jsonb
    );
  exception when others then
    null;
  end;
  return new;
end;
$$;

revoke all on function public.alerter_nouvelle_demande() from public, anon, authenticated;

create trigger alerte_nouvelle_demande
  after insert on public.demandes
  for each row execute function public.alerter_nouvelle_demande();
