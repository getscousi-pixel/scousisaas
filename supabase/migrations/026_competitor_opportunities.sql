-- Allow 'competitor' status on opportunities so competitor posts are moved to Competitors with comments disabled
alter table public.opportunities
  drop constraint if exists opportunities_status_check;

alter table public.opportunities
  add constraint opportunities_status_check
  check (status in ('new','classified','qualified','ignored','drafted','awaiting_review','approved','rejected','posted','failed','competitor'));
