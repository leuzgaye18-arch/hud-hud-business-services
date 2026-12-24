-- Demande de devis : nouveau service « Maintenance informatique et TPE ».
-- À exécuter une seule fois dans Supabase (SQL Editor), après les migrations 0001 à 0016.
-- Mêmes valeurs que src/pages/devis/appareils.ts. Les autres appareils ne changent pas.

insert into public.appareils (id, nom, service, estimation_min, estimation_max)
values ('maintenance-tpe', 'Maintenance informatique & TPE', 'Maintenance informatique', 15000, 45000)
on conflict (id) do nothing;
