import { describe, it, expect } from 'vitest';
import {
  PRIVACY_JURISDICTIONS,
  evaluateBreachTriage,
  evaluateCrossBorderTransfer,
  scrubSeaAndGlobalPii,
  simulateDsarErasure,
  type ErasureStoreId,
  type PrivacyJurisdictionId,
} from '../engines/privacyEngine';

describe('privacyEngine - PRIVACY_JURISDICTIONS registry', () => {
  it('exposes all 7 global and SEA privacy frameworks with accurate 2026-2027 metadata', () => {
    const expectedIds: PrivacyJurisdictionId[] = [
      'id-uu-pdp',
      'my-pdpa-2024',
      'eu-gdpr',
      'sg-pdpa',
      'us-ccpa-cpra',
      'us-hipaa',
      'eu-ai-act',
    ];
    expect(PRIVACY_JURISDICTIONS.map((j) => j.id)).toEqual(expectedIds);

    const byId = Object.fromEntries(PRIVACY_JURISDICTIONS.map((j) => [j.id, j]));

    expect(byId['id-uu-pdp'].breachNotifyRegulatorHours).toBe(72);
    expect(byId['id-uu-pdp'].effectiveNote).toContain('PP 33/2026');
    expect(byId['id-uu-pdp'].effectiveNote).toContain('Jan 16, 2027');
    expect(byId['id-uu-pdp'].maxPenaltySummary).toContain('2%');

    expect(byId['my-pdpa-2024'].breachNotifyRegulatorHours).toBe(72);
    expect(byId['my-pdpa-2024'].dpoRequirement).toMatch(/locally resident/i);
    expect(byId['my-pdpa-2024'].maxPenaltySummary).toContain('RM 1,000,000');
    expect(byId['my-pdpa-2024'].sensitiveDataExamples.join(' ')).toMatch(/biometric/i);

    expect(byId['eu-gdpr'].breachNotifyRegulatorHours).toBe(72);
    expect(byId['eu-gdpr'].maxPenaltySummary).toContain('4%');

    expect(byId['sg-pdpa'].breachNotifyRegulatorHours).toBe(72);
    expect(byId['sg-pdpa'].maxPenaltySummary).toContain('10%');

    expect(byId['us-ccpa-cpra'].breachNotifyRegulatorHours).toBeNull();
    expect(byId['us-ccpa-cpra'].aiProfilingRule).toContain('GPC');

    expect(byId['us-hipaa'].breachNotifyRegulatorHours).toBe(1440);
    expect(byId['us-hipaa'].crossBorderRule).toContain('BAA');

    expect(byId['eu-ai-act'].maxPenaltySummary).toContain('7%');
  });
});

describe('privacyEngine - evaluateCrossBorderTransfer', () => {
  it('blocks Indonesia Public PSE transfers outside asia-southeast2 under PP 71/2019 even with all flags enabled', () => {
    const blocked = evaluateCrossBorderTransfer({
      sourceJurisdiction: 'id-uu-pdp',
      targetCloudRegion: 'us-central1',
      sector: 'public-pse',
      dataSensitivity: 'general',
      hasAdequacyOrScc: true,
      hasExplicitConsent: true,
      hasDpiaAndTia: true,
      usesCustomerManagedKms: true,
    });
    expect(blocked.status).toBe('blocked');
    expect(blocked.violations.some((v) => v.includes('PP 71/2019'))).toBe(true);
    expect(blocked.recommendedGcpRegion).toContain('asia-southeast2');
    expect(blocked.finopsTradeoffNote).toContain('us-central1');
    expect(blocked.finopsTradeoffNote).toContain('asia-southeast2');

    const domestic = evaluateCrossBorderTransfer({
      sourceJurisdiction: 'id-uu-pdp',
      targetCloudRegion: 'asia-southeast2',
      sector: 'public-pse',
      dataSensitivity: 'general',
      hasAdequacyOrScc: true,
      hasExplicitConsent: true,
      hasDpiaAndTia: true,
      usesCustomerManagedKms: true,
    });
    expect(domestic.status).toBe('compliant');
    expect(domestic.violations).toEqual([]);
  });

  it('requires regional residency or OJK/BI approval plus safeguards for Indonesia fintech', () => {
    const missingSafeguards = evaluateCrossBorderTransfer({
      sourceJurisdiction: 'id-uu-pdp',
      targetCloudRegion: 'asia-southeast1',
      sector: 'fintech-ojk-bi',
      dataSensitivity: 'financial-payment',
      hasAdequacyOrScc: false,
      hasExplicitConsent: true,
      hasDpiaAndTia: false,
      usesCustomerManagedKms: false,
    });
    expect(missingSafeguards.status).toBe('blocked');
    expect(missingSafeguards.violations.length).toBeGreaterThanOrEqual(1);

    const conditionalCrossBorder = evaluateCrossBorderTransfer({
      sourceJurisdiction: 'id-uu-pdp',
      targetCloudRegion: 'asia-southeast1',
      sector: 'fintech-ojk-bi',
      dataSensitivity: 'financial-payment',
      hasAdequacyOrScc: true,
      hasExplicitConsent: true,
      hasDpiaAndTia: true,
      usesCustomerManagedKms: true,
    });
    expect(conditionalCrossBorder.status).toBe('conditional');
    expect(conditionalCrossBorder.requiredControls.join(' ')).toMatch(/OJK|Bank Indonesia/);
  });

  it('requires TIA/adequacy and explicit consent for Malaysia PDPA 2024 biometric eKYC', () => {
    const blockedNoConsent = evaluateCrossBorderTransfer({
      sourceJurisdiction: 'my-pdpa-2024',
      targetCloudRegion: 'asia-southeast1',
      sector: 'general-saas',
      dataSensitivity: 'biometric-ekyc',
      hasAdequacyOrScc: true,
      hasExplicitConsent: false,
      hasDpiaAndTia: true,
      usesCustomerManagedKms: true,
    });
    expect(blockedNoConsent.status).toBe('blocked');
    expect(blockedNoConsent.violations.some((v) => /biometric/i.test(v))).toBe(true);

    const compliantMy = evaluateCrossBorderTransfer({
      sourceJurisdiction: 'my-pdpa-2024',
      targetCloudRegion: 'asia-southeast1',
      sector: 'general-saas',
      dataSensitivity: 'biometric-ekyc',
      hasAdequacyOrScc: true,
      hasExplicitConsent: true,
      hasDpiaAndTia: true,
      usesCustomerManagedKms: true,
    });
    expect(compliantMy.status).toBe('compliant');
    expect(compliantMy.violations).toEqual([]);
  });

  it('requires SCCs + TIA + DPIA for EU GDPR transfers outside europe-west1 and CMEK for healthcare PHI', () => {
    const blockedGdpr = evaluateCrossBorderTransfer({
      sourceJurisdiction: 'eu-gdpr',
      targetCloudRegion: 'us-central1',
      sector: 'general-saas',
      dataSensitivity: 'general',
      hasAdequacyOrScc: false,
      hasExplicitConsent: false,
      hasDpiaAndTia: false,
      usesCustomerManagedKms: true,
    });
    expect(blockedGdpr.status).toBe('blocked');
    expect(blockedGdpr.violations.length).toBeGreaterThanOrEqual(2);

    const conditionalNoCmek = evaluateCrossBorderTransfer({
      sourceJurisdiction: 'eu-gdpr',
      targetCloudRegion: 'us-central1',
      sector: 'general-saas',
      dataSensitivity: 'general',
      hasAdequacyOrScc: true,
      hasExplicitConsent: false,
      hasDpiaAndTia: true,
      usesCustomerManagedKms: false,
    });
    expect(conditionalNoCmek.status).toBe('conditional');

    const blockedPhiNoKms = evaluateCrossBorderTransfer({
      sourceJurisdiction: 'us-ccpa-cpra',
      targetCloudRegion: 'us-central1',
      sector: 'healthcare-phi',
      dataSensitivity: 'general',
      hasAdequacyOrScc: true,
      hasExplicitConsent: true,
      hasDpiaAndTia: true,
      usesCustomerManagedKms: false,
    });
    expect(blockedPhiNoKms.status).toBe('blocked');
    expect(blockedPhiNoKms.violations.some((v) => /HIPAA/i.test(v))).toBe(true);
  });
});

describe('privacyEngine - evaluateBreachTriage', () => {
  it('computes tightest 72h deadline and urgency transitions across multi-jurisdiction breaches', () => {
    const overdue = evaluateBreachTriage({
      jurisdictions: ['id-uu-pdp', 'my-pdpa-2024', 'eu-gdpr', 'us-hipaa'],
      hoursSinceDiscovery: 80,
      affectedRecords: 12000,
      includesSensitiveOrBiometric: true,
      encryptedWithUncompromisedKey: false,
      isProcessorNotController: false,
    });
    expect(overdue.overallUrgency).toBe('overdue');
    expect(overdue.tightestDeadlineHours).toBe(72);
    expect(overdue.deadlines).toHaveLength(4);
    expect(overdue.deadlines[0].hoursRemaining).toBe(-8);
    expect(overdue.deadlines[0].mustNotifyRegulator).toBe(true);
    expect(overdue.deadlines[0].mustNotifySubjects).toBe(true);
    expect(overdue.deadlines[3].urgency).toBe('action-required');

    const critical = evaluateBreachTriage({
      jurisdictions: ['id-uu-pdp', 'sg-pdpa'],
      hoursSinceDiscovery: 54,
      affectedRecords: 800,
      includesSensitiveOrBiometric: false,
      encryptedWithUncompromisedKey: false,
      isProcessorNotController: true,
    });
    expect(critical.overallUrgency).toBe('critical');
    expect(critical.deadlines[0].hoursRemaining).toBe(18);
    expect(critical.processorObligationNote).toContain('DATA PROCESSOR MODE');
    expect(critical.processorObligationNote).toContain('Malaysia PDPA Amendment 2024');
  });

  it('triggers encryption Safe Harbor when KMS keys remain uncompromised', () => {
    const safe = evaluateBreachTriage({
      jurisdictions: ['id-uu-pdp', 'my-pdpa-2024', 'eu-gdpr', 'us-hipaa'],
      hoursSinceDiscovery: 40,
      affectedRecords: 50000,
      includesSensitiveOrBiometric: true,
      encryptedWithUncompromisedKey: true,
      isProcessorNotController: false,
    });
    expect(safe.overallUrgency).toBe('exempt-encrypted');
    expect(safe.tightestDeadlineHours).toBeNull();
    expect(safe.deadlines.every((d) => d.urgency === 'exempt-encrypted')).toBe(true);
    expect(safe.deadlines.every((d) => !d.mustNotifyRegulator && !d.mustNotifySubjects)).toBe(
      true,
    );
  });

  it('handles US CCPA/CPRA null numeric deadline and >500 CA AG threshold cleanly', () => {
    const ccpa = evaluateBreachTriage({
      jurisdictions: ['us-ccpa-cpra'],
      hoursSinceDiscovery: 10,
      affectedRecords: 750,
      includesSensitiveOrBiometric: false,
      encryptedWithUncompromisedKey: false,
      isProcessorNotController: false,
    });
    expect(ccpa.tightestDeadlineHours).toBeNull();
    expect(ccpa.deadlines[0].deadlineHours).toBeNull();
    expect(ccpa.deadlines[0].mustNotifyRegulator).toBe(true);
    expect(ccpa.deadlines[0].mustNotifySubjects).toBe(true);
    expect(ccpa.overallUrgency).toBe('critical');
  });
});

describe('privacyEngine - simulateDsarErasure', () => {
  const ALL_STORES: ErasureStoreId[] = [
    'oltp-postgres',
    'iceberg-lakehouse',
    'kafka-stream',
    'rag-vector-db',
    'immutable-backups',
  ];

  it('flags residual PII leaks across lakehouse, stream, RAG, and backups for naive-delete', () => {
    const result = simulateDsarErasure({
      stores: ALL_STORES,
      strategy: 'naive-delete',
      hasAuditRetentionLaw: true,
    });
    expect(result.overallCompliant).toBe(false);
    expect(result.residualLeakStores).toEqual(ALL_STORES);

    const noRetention = simulateDsarErasure({
      stores: ALL_STORES,
      strategy: 'naive-delete',
      hasAuditRetentionLaw: false,
    });
    expect(noRetention.overallCompliant).toBe(false);
    expect(noRetention.residualLeakStores).toEqual([
      'iceberg-lakehouse',
      'kafka-stream',
      'rag-vector-db',
      'immutable-backups',
    ]);
  });

  it('shreds immutable stores and backups under crypto-shredding-envelope while flagging Kafka & RAG metadata', () => {
    const partial = simulateDsarErasure({
      stores: ALL_STORES,
      strategy: 'crypto-shredding-envelope',
      hasAuditRetentionLaw: true,
    });
    expect(partial.overallCompliant).toBe(false);
    expect(partial.residualLeakStores).toEqual(['kafka-stream', 'rag-vector-db']);

    const immutableOnly = simulateDsarErasure({
      stores: ['oltp-postgres', 'iceberg-lakehouse', 'immutable-backups'],
      strategy: 'crypto-shredding-envelope',
      hasAuditRetentionLaw: true,
    });
    expect(immutableOnly.overallCompliant).toBe(true);
    expect(immutableOnly.residualLeakStores).toEqual([]);
  });

  it('achieves full 5-store DSAR compliance with decoupled tax/AML ledgers under tombstone-plus-kms', () => {
    const full = simulateDsarErasure({
      stores: ALL_STORES,
      strategy: 'tombstone-plus-kms',
      hasAuditRetentionLaw: true,
    });
    expect(full.overallCompliant).toBe(true);
    expect(full.residualLeakStores).toEqual([]);
    expect(full.outcomes.every((o) => o.erased && o.compliant)).toBe(true);
    expect(full.outcomes[0].detail).toMatch(/tax\/AML/i);
    expect(full.engineeringVerdict).toContain('COMPLIANT');
  });
});

describe('privacyEngine - scrubSeaAndGlobalPii', () => {
  it('enforces strict precedence: Luhn PAN before 16-digit Indonesian NIK, then NPWP, MyKad, phone, and email', () => {
    const raw = [
      'Card: 4532-0151-1283-0366 and unspaced Visa 4532015112830366',
      'NIK male: 3171051508950001 NIK female: 3273015206900002',
      'NPWP: 01.234.567.8-901.000',
      'MyKad hyphen: 920418-14-5678 MyKad compact: 951103105432',
      'Phones: +62 812-3456-7890, +60 12-345 6789, 0812-3456-7890, +65 9123 4567',
      'Email: siti.rahma@fintech.co.id',
      'Safe date: 2026-07-16 and order ref ORD-9941',
    ].join('\n');

    const res = scrubSeaAndGlobalPii(raw);

    expect(res.redactedText).toContain('Card: [REDACTED_PAN] and unspaced Visa [REDACTED_PAN]');
    expect(res.redactedText).toContain('NIK male: [REDACTED_ID_NIK] NIK female: [REDACTED_ID_NIK]');
    expect(res.redactedText).toContain('NPWP: [REDACTED_ID_NPWP]');
    expect(res.redactedText).toContain('MyKad hyphen: [REDACTED_MYKAD] MyKad compact: [REDACTED_MYKAD]');
    expect(res.redactedText).toContain(
      'Phones: [REDACTED_PHONE], [REDACTED_PHONE], [REDACTED_PHONE], [REDACTED_PHONE]',
    );
    expect(res.redactedText).toContain('Email: [REDACTED_EMAIL]');
    expect(res.redactedText).toContain('Safe date: 2026-07-16 and order ref ORD-9941');

    expect(res.matches).toEqual([
      { kind: 'PAN', maskedToken: '[REDACTED_PAN]', count: 2 },
      { kind: 'ID_NIK', maskedToken: '[REDACTED_ID_NIK]', count: 2 },
      { kind: 'ID_NPWP', maskedToken: '[REDACTED_ID_NPWP]', count: 1 },
      { kind: 'MY_MYKAD', maskedToken: '[REDACTED_MYKAD]', count: 2 },
      { kind: 'PHONE', maskedToken: '[REDACTED_PHONE]', count: 4 },
      { kind: 'EMAIL', maskedToken: '[REDACTED_EMAIL]', count: 1 },
    ]);
    expect(res.totalRedacted).toBe(12);
    expect(res.warnings.length).toBeGreaterThanOrEqual(4);
  });

  it('does not falsely redact invalid Luhn 16-digit non-NIK numbers or benign text', () => {
    const clean = scrubSeaAndGlobalPii(
      'Release PP 33/2026 on 2026-07-16 with budget USD 10.00 and code 0099999999999999.',
    );
    expect(clean.totalRedacted).toBe(0);
    expect(clean.matches).toEqual([]);
    expect(clean.warnings).toEqual([]);
    expect(clean.redactedText).toContain('2026-07-16');
  });
});
