import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEnvTemplate,
  computeIntegrationReadiness,
  getIntegrationGuideByProvider,
  summarizeEnvChecklist,
} from './integrationGuide';

test('buildEnvTemplate returns empty placeholders with no secrets', () => {
  const basic = buildEnvTemplate(false);
  assert.match(basic, /SUPABASE_URL=""/);
  assert.match(basic, /SUPABASE_SERVICE_ROLE_KEY=""/);
  assert.match(basic, /GEMINI_API_KEY=""/);
  assert.doesNotMatch(basic, /TELEGRAM_BOT_TOKEN/);

  const full = buildEnvTemplate(true);
  assert.match(full, /TELEGRAM_BOT_TOKEN=""/);
  assert.match(full, /WHATSAPP_PHONE_NUMBER_ID=""/);
});

test('computeIntegrationReadiness reports missing required Supabase keys accurately', () => {
  const partial = computeIntegrationReadiness('supabase', {
    SUPABASE_URL: true,
    SUPABASE_SERVICE_ROLE_KEY: false,
    SUPABASE_ANON_KEY: true,
  });
  assert.equal(partial.ready, false);
  assert.deepEqual(partial.missingRequired, ['SUPABASE_SERVICE_ROLE_KEY']);
  assert.equal(partial.configuredCount, 2);
  assert.equal(partial.totalCount, 3);

  const ready = computeIntegrationReadiness('supabase', {
    SUPABASE_URL: true,
    SUPABASE_SERVICE_ROLE_KEY: true,
    SUPABASE_ANON_KEY: false,
  });
  assert.equal(ready.ready, true);
  assert.deepEqual(ready.missingRequired, []);
});

test('summarizeEnvChecklist counts core keys correctly', () => {
  const summary = summarizeEnvChecklist({
    GEMINI_API_KEY: true,
    SUPABASE_URL: true,
    SUPABASE_SERVICE_ROLE_KEY: false,
    SUPABASE_ANON_KEY: false,
    SESSION_SECRET: true,
    APP_URL: true,
  });
  assert.equal(summary.total, 6);
  assert.equal(summary.configured, 4);
  assert.deepEqual(summary.missing, ['SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_ANON_KEY']);
});

test('getIntegrationGuideByProvider finds Telegram guide with BotFather link', () => {
  const telegram = getIntegrationGuideByProvider('telegram');
  assert.ok(telegram);
  assert.equal(telegram.portalUrl, 'https://t.me/BotFather');
  assert.ok(telegram.steps.length >= 3);
});
