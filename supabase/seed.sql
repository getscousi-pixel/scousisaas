-- Local development seed for Scousi Multi-Tenant SaaS.
-- Ensures Pilot #1 organization (MediQo Health) is present after clean resets.

insert into public.organizations (name, slug, website, plan, status, description, offer, keywords, competitors)
values (
  'MediQo Health',
  'mediqo-health',
  'https://mediqo.health',
  'pro',
  'active',
  'Australian healthcare AI platform for GP, dental, and allied health clinics: Ambient Clinical Scribe, AI Clinic Receptionist, and Practice Manager Compliance Assistant.',
  'Start with a free 14-day clinic trial or complimentary clinic phone audit.',
  array[
    'AI scribe Australia',
    'ambient scribe',
    'clinical documentation',
    'practice manager software',
    'RACGP accreditation',
    'MBS billing',
    'Heidi vs Lyrebird'
  ],
  array['Heidi Health', 'Lyrebird Health']
)
on conflict (slug) do nothing;
