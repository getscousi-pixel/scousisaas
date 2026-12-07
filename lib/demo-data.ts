import type { OpportunityView, Product } from "./types";

export const demoProducts: Product[] = [
  {
    key: "ai_scribe",
    name: "MediQo Ambient Clinical Scribe",
    description: "Hands-free ambient AI clinical documentation for Australian GPs, doctors and allied health. Integrates with Best Practice and Medical Director to eliminate consultation notes paperwork.",
    url: "https://mediqo.health/scribe",
    intent_keys: ["ai_scribe", "ambient_scribe", "clinical_notes", "medical_scribe", "doctor_burnout", "consultation_notes", "physiotherapy_notes", "heidi_alternative", "lyrebird_alternative"],
    priority: 10,
    metadata: {
      offer: "Start with a free 14-day clinic trial",
      claims: ["Designed for Australian General Practice and allied health", "Zero typing during consults", "Compatible with Best Practice and Medical Director"],
    },
  },
  {
    key: "ai_receptionist",
    name: "MediQo AI Clinic Receptionist",
    description: "24/7 intelligent phone and triage assistant for medical, dental and allied health clinics. Answers patient calls, handles appointment bookings, and resolves reception overload.",
    url: "https://mediqo.health/receptionist",
    intent_keys: ["ai_receptionist", "phone_triage", "reception_overload", "after_hours_calls", "appointment_booking", "clinic_phone_assistant", "dental_reception"],
    priority: 20,
    metadata: {
      offer: "Book a free clinic phone audit and demo",
      claims: ["Never miss a patient call", "Integrates with clinic booking systems", "24/7 after-hours triage and appointment management"],
    },
  },
  {
    key: "practice_manager",
    name: "MediQo Practice Manager and Compliance Assistant",
    description: "AI-assisted practice operations for Australian GP clinics: RACGP 5th Edition accreditation preparation, MBS item billing guidance, policy library, and clinic workflow automation.",
    url: "https://mediqo.health/practice-manager",
    intent_keys: ["practice_management", "racgp_accreditation", "mbs_billing", "hotdoc_integration", "clinic_operations", "policy_library"],
    priority: 30,
    metadata: {
      offer: "Access free RACGP accreditation checklist",
      claims: ["RACGP 5th Edition accreditation mapping", "MBS item compliance and billing tips", "Standard Australian GP clinic policy templates"],
    },
  },
];

const now = Date.now();
export const demoOpportunities: OpportunityView[] = [
  {
    id: "demo-1", platform: "linkedin", community: "Australian Healthcare Leaders", author: "Dr. Sarah Jenkins", title: "Drowning in clinical notes every evening after consults",
    content: "Between seeing 32 patients a day and typing up consultation notes into Best Practice, our GP clinic team is facing major admin burnout. Has anyone implemented ambient AI scribing with good results in Australia?",
    original_url: "https://www.linkedin.com/", published_at: new Date(now - 12 * 60000).toISOString(), detected_at: new Date(now - 10 * 60000).toISOString(), relativeTime: "10m ago", status: "awaiting_review", matched_filter: "\"AI scribe\" Australia",
    engagement: { likes: 24, comments: 7 },
    classification: { relevance_score: 5, intent: "ai_scribe", dialect: "unknown", commercial_intent: 5, recommended_product_key: "ai_scribe", recommended_product_keys: ["ai_scribe"], response_mode: "answer_and_recommend", answer_confidence: 0.98, should_reply: true, confidence: 0.96, reason: "Direct high-intent query from an Australian GP seeking an ambient clinical scribe compatible with Best Practice." },
    product: demoProducts[0], products: [demoProducts[0]],
    draft: { body: "Many Australian GPs find that ambient AI scribing cuts admin time by 1–2 hours per day. At MediQo, we built our Ambient Clinical Scribe specifically for Aussie general practice with seamless Best Practice and Medical Director integration. You can test it out with a free 14-day clinic trial to see how it fits your consult flow.", version: 1, status: "generated" },
  },
  {
    id: "demo-2", platform: "facebook", community: "Practice Managers Australia", author: "Claire Peterson", title: "Phones ringing off the hook on Monday mornings",
    content: "Our reception team is overwhelmed with booking calls and basic triage questions every Monday morning. We are missing calls while patients are queuing at the desk. How are other clinics solving this?",
    original_url: "https://www.facebook.com/", published_at: new Date(now - 35 * 60000).toISOString(), detected_at: new Date(now - 28 * 60000).toISOString(), relativeTime: "28m ago", status: "awaiting_review", matched_filter: "\"AI receptionist\"",
    engagement: { likes: 14, comments: 9 },
    classification: { relevance_score: 5, intent: "ai_receptionist", dialect: "unknown", commercial_intent: 5, recommended_product_key: "ai_receptionist", recommended_product_keys: ["ai_receptionist"], response_mode: "answer_and_recommend", answer_confidence: 0.95, should_reply: true, confidence: 0.95, reason: "Practice manager struggling with reception phone overload and missed calls." },
    product: demoProducts[1], products: [demoProducts[1]],
    draft: { body: "Monday morning phone surge is a huge bottleneck for front desks. At MediQo, we developed our AI Clinic Receptionist to handle patient call overflow, answer common triage queries, and book appointments directly so your reception staff can focus on patients in the clinic. Feel free to reach out for a free clinic phone audit.", version: 1, status: "generated" },
  },
  {
    id: "demo-3", platform: "reddit", community: "r/ausdocs", author: "Dr. Mark Lin", title: "Heidi vs Lyrebird scribe for general practice?",
    content: "Looking into AI scribes for our 4-doctor clinic. Heidi scribe vs Lyrebird scribe? How is the accuracy with Australian accents and MBS billing terminology?",
    original_url: "https://www.reddit.com/", published_at: new Date(now - 55 * 60000).toISOString(), detected_at: new Date(now - 45 * 60000).toISOString(), relativeTime: "45m ago", status: "awaiting_review", matched_filter: "heidi scribe lyrebird scribe",
    engagement: { likes: 31, comments: 12 },
    classification: { relevance_score: 5, intent: "comparison", dialect: "unknown", commercial_intent: 4, recommended_product_key: "ai_scribe", recommended_product_keys: ["ai_scribe"], response_mode: "recommend_only", answer_confidence: 0.92, should_reply: true, confidence: 0.93, reason: "Clinician comparing AI scribe alternatives in Australian General Practice." },
    product: demoProducts[0], products: [demoProducts[0]],
    draft: { body: "Both Heidi and Lyrebird are solid tools, but definitely test how well they adapt to your specific consult flow and Aussie accent nuances. At MediQo, our ambient scribe is tailored specifically for Australian GPs with native Best Practice and Medical Director integration. Happy to arrange a 14-day trial for your clinic team.", version: 1, status: "generated" },
  },
];
