-- 0013 : la plateforme Supabase exige désormais une clé publique (apikey)
-- sur chaque appel de fonction. L'appel lancé à chaque nouvelle demande
-- de devis l'envoie maintenant. Cette clé est la clé publique du site :
-- elle est déjà visible dans le site, elle ne donne aucun droit particulier.

create or replace function public.alerter_nouvelle_demande()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  begin
    perform net.http_post(
      url := 'https://vbjmzgfwtoosclfdnqic.supabase.co/functions/v1/alerte-equipe',
      body := jsonb_build_object('code', new.code),
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'apikey', 'sb_publishable_OhMFpri6OQSKGlL_iXcweA_WhB4xeKg'
      )
    );
  exception when others then
    null;
  end;
  return new;
end;
$$;

revoke all on function public.alerter_nouvelle_demande() from public, anon, authenticated;
