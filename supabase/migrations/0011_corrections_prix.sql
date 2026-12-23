-- Corrections de prix : 9 matériels ajustés aux prix du marché à Dakar.
-- À exécuter une seule fois après 0010_accessoires_electromenager.sql.
-- Un prix déjà modifié dans l'administration n'est pas touché : la ligne ne change que si le prix est encore l'ancien.

update public.produits as p set prix = c.nouveau
from (values
  ('tablette-android-stylet', 120000, 75000),
  ('hp-spectre-x360-reconditionne', 420000, 350000),
  ('macbook-air-m4', 700000, 790000),
  ('macbook-pro-16-reconditionne', 950000, 850000),
  ('crestron-flex-tactile', 700000, 950000),
  ('huawei-terminal-fibre-wifi', 85000, 55000),
  ('box-fibre-huawei-echolife', 45000, 35000),
  ('aspirateur-electrolux-ultraone', 120000, 150000),
  ('refrigerateur-multiportes-ecran', 950000, 1450000)
) as c(id, ancien, nouveau)
where p.id = c.id and p.prix = c.ancien;
