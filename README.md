# MediQo Monitoring Tool

AI-assisted social listening, conversation monitoring, and response workflow for MediQo.

## Features

- **Next.js 16 App Router**: Fast, responsive dashboard with MediQo branding
- **Multi-Platform Monitoring**: Reddit, X (Twitter), Facebook, Instagram, LinkedIn, and YouTube
- **AI Classification & Drafting**: Automated relevance scoring, intent triage, and contextual response generation
- **1-Click Auto-Posting Extension**: Chrome extension for automated response posting without manual typing
- **Human-in-the-Loop Review**: Review, edit, approve, or dismiss drafts before publication
- **Demo Mode**: Works out of the box with realistic sample data without requiring external credentials
- **Apify & Syften Ingestion**: Flexible ingestion webhooks for automated daily scraping

## Quick Start

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open `http://localhost:3000`.

The default `APP_MODE=demo` requires no external credentials and allows instant preview of all dashboard views.

## Connecting Services

When ready for live mode:
1. Set `APP_MODE=live` in `.env.local`
2. Configure Supabase (`NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`)
3. Configure OpenAI (`OPENAI_API_KEY`)
4. Configure Apify or Syften tokens for automated scraping

## Project Structure

```text
app/                    Next.js App Router pages and API routes
components/             Dashboard, review UI, and application shell
lib/                    Data repository, AI classifiers, and service clients
extension/              MediQo multi-platform auto-posting Chrome extension
public/                 Branding assets (MediQo logo, favicons, social preview)
supabase/               Database schemas and Edge Functions
docs/                   Architecture and integration documentation
```
