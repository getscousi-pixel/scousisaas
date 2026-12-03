-- Phase 4: Seed MediQo Health (Client #1) Pilot License, Products, Settings & Pilot Opportunities

do $$
declare
  v_org_id uuid;
  v_src_linkedin uuid;
  v_src_facebook uuid;
  v_src_x uuid;
  v_src_syften uuid;
  v_opp_id uuid;
begin
  -- 1. Ensure MediQo Health exists and is active
  insert into public.organizations (name, slug, website, plan, status, description, offer, keywords, competitors)
  values (
    'MediQo Health',
    'mediqo-health',
    'https://mediqo.health',
    'pro',
    'active',
    'Australian healthcare AI suite for GP, dental, and allied health clinics: Ambient Clinical Scribe, AI Clinic Receptionist, and Practice Manager Compliance Assistant.',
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
  on conflict (slug) do update set
    name = excluded.name,
    website = excluded.website,
    plan = excluded.plan,
    status = excluded.status,
    description = excluded.description,
    offer = excluded.offer,
    keywords = excluded.keywords,
    competitors = excluded.competitors,
    updated_at = now()
  returning id into v_org_id;

  -- 2. Seed MediQo's 3 pilot products
  insert into public.products (organization_id, key, name, description, url, intent_keys, priority, active, metadata)
  values
    (
      v_org_id,
      'ai_scribe',
      'MediQo Ambient Clinical Scribe',
      'Hands-free ambient AI clinical documentation for Australian GPs, doctors and allied health. Integrates with Best Practice and Medical Director to eliminate consultation notes paperwork.',
      'https://mediqo.health/scribe',
      array['ai_scribe','ambient_scribe','clinical_notes','medical_scribe','doctor_burnout','consultation_notes','physiotherapy_notes','heidi_alternative','lyrebird_alternative'],
      10,
      true,
      '{"offer":"Start with a free 14-day clinic trial","claims":["Designed for Australian General Practice and allied health","Zero typing during consults","Compatible with Best Practice and Medical Director"]}'::jsonb
    ),
    (
      v_org_id,
      'ai_receptionist',
      'MediQo AI Clinic Receptionist',
      '24/7 intelligent phone and triage assistant for medical, dental and allied health clinics. Answers patient calls, handles appointment bookings, and resolves reception overload.',
      'https://mediqo.health/receptionist',
      array['ai_receptionist','phone_triage','reception_overload','after_hours_calls','appointment_booking','clinic_phone_assistant','dental_reception'],
      20,
      true,
      '{"offer":"Book a free clinic phone audit and demo","claims":["Never miss a patient call","Integrates with clinic booking systems","24/7 after-hours triage and appointment management"]}'::jsonb
    ),
    (
      v_org_id,
      'practice_manager',
      'MediQo Practice Manager & Compliance Assistant',
      'AI-assisted practice operations for Australian GP clinics: RACGP 5th Edition accreditation preparation, MBS item billing guidance, policy library, and clinic workflow automation.',
      'https://mediqo.health/practice-manager',
      array['practice_management','racgp_accreditation','mbs_billing','hotdoc_integration','clinic_operations','policy_library'],
      30,
      true,
      '{"offer":"Access free RACGP accreditation checklist","claims":["RACGP 5th Edition accreditation mapping","MBS item compliance & billing tips","Standard Australian GP clinic policy templates"]}'::jsonb
    )
  on conflict (organization_id, key) do update set
    name = excluded.name,
    description = excluded.description,
    url = excluded.url,
    intent_keys = excluded.intent_keys,
    priority = excluded.priority,
    active = excluded.active,
    metadata = excluded.metadata,
    updated_at = now();

  -- 3. Seed MediQo tenant settings
  insert into public.settings (organization_id, key, value)
  values
    (
      v_org_id,
      'brand_voice',
      '{"text":"Warm, credible Australian healthcare peer tone. Answer the clinical or practice operations question genuinely first. Mention MediQo naturally only when relevant, highlighting Best Practice/Medical Director compatibility, Australian GP context, or RACGP/MBS alignment without hard selling."}'::jsonb
    ),
    (
      v_org_id,
      'keywords',
      '["AI scribe Australia","ambient scribe","clinical documentation","practice manager software","RACGP accreditation","MBS billing","Heidi vs Lyrebird"]'::jsonb
    ),
    (
      v_org_id,
      'competitors',
      '["Heidi Health","Lyrebird Health"]'::jsonb
    ),
    (
      v_org_id,
      'response_policy',
      '{"default":"answer_and_recommend","low_answer_confidence":"recommend_only","sensitive":"do_not_reply","no_forced_promotion":true}'::jsonb
    )
  on conflict (organization_id, key) do update set
    value = excluded.value,
    updated_at = now();

  -- 4. Resolve source IDs
  select id into v_src_linkedin from public.sources where key = 'linkedin' limit 1;
  select id into v_src_facebook from public.sources where key = 'facebook' limit 1;
  select id into v_src_x from public.sources where key = 'x' limit 1;
  select id into v_src_syften from public.sources where key = 'syften' limit 1;

  v_src_linkedin := coalesce(v_src_linkedin, v_src_syften);
  v_src_facebook := coalesce(v_src_facebook, v_src_syften);
  v_src_x := coalesce(v_src_x, v_src_syften);

  -- 5. Seed MediQo pilot opportunities, classifications, and drafts
  -- Opportunity 1: LinkedIn -> ai_scribe
  insert into public.opportunities (
    organization_id, source_id, external_id, platform, community, author, title, content,
    original_url, published_at, detected_at, matched_filter, status
  )
  values (
    v_org_id, v_src_linkedin, 'mediqo-pilot-001', 'linkedin', 'Australian Healthcare Leaders',
    'Dr. Sarah Jenkins', 'Drowning in clinical notes every evening after consults',
    'Between seeing 32 patients a day and typing up consultation notes into Best Practice, our GP clinic team is facing major admin burnout. Has anyone implemented ambient AI scribing with good results in Australia?',
    'https://www.linkedin.com/', now() - interval '25 minutes', now() - interval '15 minutes',
    'AI scribe Australia', 'awaiting_review'
  )
  on conflict (organization_id, source_id, external_id) do update set
    title = excluded.title,
    content = excluded.content,
    status = excluded.status,
    updated_at = now()
  returning id into v_opp_id;

  insert into public.classifications (
    organization_id, opportunity_id, relevance_score, intent, dialect, commercial_intent,
    recommended_product_key, recommended_product_keys, response_mode, answer_confidence,
    should_reply, confidence, reason, model, prompt_version
  )
  values (
    v_org_id, v_opp_id, 5, 'ai_scribe', 'unknown', 5,
    'ai_scribe', array['ai_scribe'], 'answer_and_recommend', 0.960,
    true, 0.960, 'Direct high-intent query from an Australian GP seeking an ambient clinical scribe compatible with Best Practice.',
    'gpt-4o-mini', 'scousi-v1'
  )
  on conflict (opportunity_id) do update set
    recommended_product_key = excluded.recommended_product_key,
    recommended_product_keys = excluded.recommended_product_keys,
    reason = excluded.reason,
    updated_at = now();

  insert into public.drafts (organization_id, opportunity_id, version, body, model, status)
  values (
    v_org_id, v_opp_id, 1,
    'Many Australian GPs find that ambient AI scribing cuts after-hours note writing by 1–2 hours a day, especially when structured around SOAP/GP templates. At MediQo Health, we built our Ambient Clinical Scribe specifically for Australian general practice with seamless Best Practice and Medical Director workflows. Happy to set up a free 14-day clinic trial if your team wants to test it.',
    'gpt-4o-mini', 'generated'
  )
  on conflict (opportunity_id, version) do update set body = excluded.body;

  -- Opportunity 2: Facebook -> ai_receptionist
  insert into public.opportunities (
    organization_id, source_id, external_id, platform, community, author, title, content,
    original_url, published_at, detected_at, matched_filter, status
  )
  values (
    v_org_id, v_src_facebook, 'mediqo-pilot-002', 'facebook', 'Practice Managers Australia',
    'Claire Peterson', 'Phones ringing off the hook on Monday mornings',
    'Our reception team is overwhelmed with booking calls and basic triage questions every Monday morning. We are missing calls while patients are queuing at the desk. How are other clinics solving this?',
    'https://www.facebook.com/', now() - interval '55 minutes', now() - interval '40 minutes',
    'practice manager software', 'awaiting_review'
  )
  on conflict (organization_id, source_id, external_id) do update set
    title = excluded.title,
    content = excluded.content,
    status = excluded.status,
    updated_at = now()
  returning id into v_opp_id;

  insert into public.classifications (
    organization_id, opportunity_id, relevance_score, intent, dialect, commercial_intent,
    recommended_product_key, recommended_product_keys, response_mode, answer_confidence,
    should_reply, confidence, reason, model, prompt_version
  )
  values (
    v_org_id, v_opp_id, 5, 'ai_receptionist', 'unknown', 5,
    'ai_receptionist', array['ai_receptionist'], 'answer_and_recommend', 0.940,
    true, 0.950, 'Practice manager dealing with Monday morning call overflow and missed clinic bookings.',
    'gpt-4o-mini', 'scousi-v1'
  )
  on conflict (opportunity_id) do update set
    recommended_product_key = excluded.recommended_product_key,
    recommended_product_keys = excluded.recommended_product_keys,
    reason = excluded.reason,
    updated_at = now();

  insert into public.drafts (organization_id, opportunity_id, version, body, model, status)
  values (
    v_org_id, v_opp_id, 1,
    'Monday morning call spikes are one of the biggest bottlenecks for clinic front desks—usually pairing overflow call routing with automated appointment FAQ handling relieves most of the queue pressure. We built the MediQo AI Clinic Receptionist to answer overflow patient calls 24/7 and handle bookings so your desk staff can focus on patients in front of them. Happy to offer a free clinic phone audit if helpful.',
    'gpt-4o-mini', 'generated'
  )
  on conflict (opportunity_id, version) do update set body = excluded.body;

  -- Opportunity 3: X -> ai_scribe (Heidi vs Lyrebird comparison)
  insert into public.opportunities (
    organization_id, source_id, external_id, platform, community, author, title, content,
    original_url, published_at, detected_at, matched_filter, status
  )
  values (
    v_org_id, v_src_x, 'mediqo-pilot-003', 'x', 'AusDocs',
    'DrMarkLin', 'Heidi vs Lyrebird scribe for Australian general practice?',
    'Looking into ambient AI scribes for our 4-doctor GP clinic. Heidi vs Lyrebird? Mostly care about Australian accent accuracy, Best Practice compatibility, and clean MBS billing notes.',
    'https://x.com/', now() - interval '90 minutes', now() - interval '70 minutes',
    'Heidi vs Lyrebird', 'awaiting_review'
  )
  on conflict (organization_id, source_id, external_id) do update set
    title = excluded.title,
    content = excluded.content,
    status = excluded.status,
    updated_at = now()
  returning id into v_opp_id;

  insert into public.classifications (
    organization_id, opportunity_id, relevance_score, intent, dialect, commercial_intent,
    recommended_product_key, recommended_product_keys, response_mode, answer_confidence,
    should_reply, confidence, reason, model, prompt_version
  )
  values (
    v_org_id, v_opp_id, 5, 'heidi_alternative', 'unknown', 4,
    'ai_scribe', array['ai_scribe'], 'answer_and_recommend', 0.920,
    true, 0.930, 'Australian GP comparing ambient scribe competitors and Best Practice / MBS workflows.',
    'gpt-4o-mini', 'scousi-v1'
  )
  on conflict (opportunity_id) do update set
    recommended_product_key = excluded.recommended_product_key,
    recommended_product_keys = excluded.recommended_product_keys,
    reason = excluded.reason,
    updated_at = now();

  insert into public.drafts (organization_id, opportunity_id, version, body, model, status)
  values (
    v_org_id, v_opp_id, 1,
    'When comparing scribes for a 4-doctor clinic, definitely test Australian accent handling in multi-person consults and how cleanly summaries paste into Best Practice. We built MediQo Ambient Clinical Scribe specifically for Australian GPs with Best Practice and Medical Director workflows plus MBS-aware note formatting—happy to arrange a 14-day trial for your clinic to benchmark side-by-side.',
    'gpt-4o-mini', 'generated'
  )
  on conflict (opportunity_id, version) do update set body = excluded.body;

  -- Opportunity 4: Reddit -> practice_manager (RACGP / MBS)
  insert into public.opportunities (
    organization_id, source_id, external_id, platform, community, author, title, content,
    original_url, published_at, detected_at, matched_filter, status
  )
  values (
    v_org_id, v_src_syften, 'mediqo-pilot-004', 'reddit', 'r/ausjdocs',
    'gp_practice_lead', 'Preparing for RACGP 5th Edition accreditation & MBS item audits',
    'Anyone have a clean workflow or software recommendation for tracking RACGP 5th Edition policy updates and double-checking MBS billing documentation across registrars?',
    'https://www.reddit.com/', now() - interval '3 hours', now() - interval '2 hours',
    'RACGP accreditation', 'awaiting_review'
  )
  on conflict (organization_id, source_id, external_id) do update set
    title = excluded.title,
    content = excluded.content,
    status = excluded.status,
    updated_at = now()
  returning id into v_opp_id;

  insert into public.classifications (
    organization_id, opportunity_id, relevance_score, intent, dialect, commercial_intent,
    recommended_product_key, recommended_product_keys, response_mode, answer_confidence,
    should_reply, confidence, reason, model, prompt_version
  )
  values (
    v_org_id, v_opp_id, 4, 'racgp_accreditation', 'unknown', 4,
    'practice_manager', array['practice_manager'], 'answer_and_recommend', 0.900,
    true, 0.910, 'Clinic lead requesting tooling for RACGP 5th Edition accreditation and MBS billing guidance.',
    'gpt-4o-mini', 'scousi-v1'
  )
  on conflict (opportunity_id) do update set
    recommended_product_key = excluded.recommended_product_key,
    recommended_product_keys = excluded.recommended_product_keys,
    reason = excluded.reason,
    updated_at = now();

  insert into public.drafts (organization_id, opportunity_id, version, body, model, status)
  values (
    v_org_id, v_opp_id, 1,
    'Mapping your policy register directly to each RACGP 5th Edition criterion early makes the site visit way less stressful, and periodic MBS item documentation spot-checks help catch registrar gaps fast. At MediQo Health, we built a Practice Manager & Compliance Assistant with RACGP 5th Edition checklists and MBS guidance—happy to share our free accreditation checklist if useful.',
    'gpt-4o-mini', 'generated'
  )
  on conflict (opportunity_id, version) do update set body = excluded.body;
end $$;
