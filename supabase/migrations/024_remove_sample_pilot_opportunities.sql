-- Remove the 4 initial seeded sample opportunities once real live Apify opportunities are active
delete from public.opportunities
where external_id like 'mediqo-pilot-%';
