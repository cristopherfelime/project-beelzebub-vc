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

  it('never returns compliant for biometric-ekyc or minors without explicit consent on domestic OR cross-border paths', () => {
    const cases: Array<{
      sourceJurisdiction: 'eu-gdpr' | 'id-uu-pdp' | 'my-pdpa-2024';
      targetCloudRegion: 'europe-west1' | 'asia-southeast2' | 'us-central1' | 'asia-southeast1';
      dataSensitivity: 'biometric-ekyc' | 'minors';
    }> = [
      // EU GDPR domestic and cross-border
      { sourceJurisdiction: 'eu-gdpr', targetCloudRegion: 'europe-west1', dataSensitivity: 'biometric-ekyc' },
      { sourceJurisdiction: 'eu-gdpr', targetCloudRegion: 'us-central1', dataSensitivity: 'biometric-ekyc' },
      { sourceJurisdiction: 'eu-gdpr', targetCloudRegion: 'europe-west1', dataSensitivity: 'minors' },
      { sourceJurisdiction: 'eu-gdpr', targetCloudRegion: 'us-central1', dataSensitivity: 'minors' },
      // Indonesia UU PDP domestic and cross-border
      { sourceJurisdiction: 'id-uu-pdp', targetCloudRegion: 'asia-southeast2', dataSensitivity: 'biometric-ekyc' },
      { sourceJurisdiction: 'id-uu-pdp', targetCloudRegion: 'us-central1', dataSensitivity: 'biometric-ekyc' },
      { sourceJurisdiction: 'id-uu-pdp', targetCloudRegion: 'asia-southeast2', dataSensitivity: 'minors' },
      { sourceJurisdiction: 'id-uu-pdp', targetCloudRegion: 'us-central1', dataSensitivity: 'minors' },
      // Malaysia PDPA 2024 cross-border
      { sourceJurisdiction: 'my-pdpa-2024', targetCloudRegion: 'asia-southeast1', dataSensitivity: 'biometric-ekyc' },
      { sourceJurisdiction: 'my-pdpa-2024', targetCloudRegion: 'us-central1', dataSensitivity: 'minors' },
    ];

    for (const c of cases) {
      const verdict = evaluateCrossBorderTransfer({
        sourceJurisdiction: c.sourceJurisdiction,
        targetCloudRegion: c.targetCloudRegion,
        sector: 'general-saas',
        dataSensitivity: c.dataSensitivity,
        hasAdequacyOrScc: true,
        hasExplicitConsent: false,
        hasDpiaAndTia: true,
        usesCustomerManagedKms: true,
      });
      expect(verdict.status).not.toBe('compliant');
      if (c.sourceJurisdiction === 'my-pdpa-2024') {
        expect(verdict.status).toBe('blocked');
      } else {
        expect(verdict.status).toBe('conditional');
        expect(verdict.requiredControls.join(' ')).toMatch(/consent/i);
      }

      const withConsent = evaluateCrossBorderTransfer({
        sourceJurisdiction: c.sourceJurisdiction,
        targetCloudRegion: c.targetCloudRegion,
        sector: 'general-saas',
        dataSensitivity: c.dataSensitivity,
        hasAdequacyOrScc: true,
        hasExplicitConsent: true,
        hasDpiaAndTia: true,
        usesCustomerManagedKms: true,
      });
      expect(withConsent.status).toBe('compliant');
    }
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

  it('honors encryption Safe Harbor for US HIPAA / EU GDPR / MY / SG while keeping Indonesia UU PDP PP 33/2026 precautionary regulator notice', () => {
    const safeHarborOnly = evaluateBreachTriage({
      jurisdictions: ['my-pdpa-2024', 'eu-gdpr', 'sg-pdpa', 'us-ccpa-cpra', 'us-hipaa'],
      hoursSinceDiscovery: 40,
      affectedRecords: 50000,
      includesSensitiveOrBiometric: true,
      encryptedWithUncompromisedKey: true,
      isProcessorNotController: false,
    });
    expect(safeHarborOnly.overallUrgency).toBe('exempt-encrypted');
    expect(safeHarborOnly.tightestDeadlineHours).toBeNull();
    expect(safeHarborOnly.deadlines.every((d) => d.urgency === 'exempt-encrypted')).toBe(true);
    expect(
      safeHarborOnly.deadlines.every((d) => !d.mustNotifyRegulator && !d.mustNotifySubjects),
    ).toBe(true);

    const withIndonesia = evaluateBreachTriage({
      jurisdictions: ['id-uu-pdp', 'eu-gdpr', 'us-hipaa'],
      hoursSinceDiscovery: 40,
      affectedRecords: 50000,
      includesSensitiveOrBiometric: true,
      encryptedWithUncompromisedKey: true,
      isProcessorNotController: false,
    });
    const idResult = withIndonesia.deadlines.find((d) => d.jurisdictionId === 'id-uu-pdp')!;
    const gdprResult = withIndonesia.deadlines.find((d) => d.jurisdictionId === 'eu-gdpr')!;
    const hipaaResult = withIndonesia.deadlines.find((d) => d.jurisdictionId === 'us-hipaa')!;

    expect(idResult.mustNotifyRegulator).toBe(true);
    expect(idResult.mustNotifySubjects).toBe(false);
    expect(idResult.urgency).toBe('action-required');
    expect(idResult.deadlineHours).toBe(72);
    expect(idResult.hoursRemaining).toBe(32);
    expect(idResult.actionSummary).toContain('PP 33/2026');

    expect(gdprResult.urgency).toBe('exempt-encrypted');
    expect(gdprResult.mustNotifySubjects).toBe(false);
    expect(hipaaResult.urgency).toBe('exempt-encrypted');
    expect(hipaaResult.mustNotifyRegulator).toBe(false);
    expect(hipaaResult.mustNotifySubjects).toBe(false);

    expect(withIndonesia.overallUrgency).toBe('action-required');
    expect(withIndonesia.tightestDeadlineHours).toBe(72);
  });

  it('marks sub-threshold Singapore PDPA breaches as not-notifiable without inflating overall urgency or tightest deadline', () => {
    const sgOnly = evaluateBreachTriage({
      jurisdictions: ['sg-pdpa'],
      hoursSinceDiscovery: 100,
      affectedRecords: 120,
      includesSensitiveOrBiometric: false,
      encryptedWithUncompromisedKey: false,
      isProcessorNotController: false,
    });
    expect(sgOnly.overallUrgency).toBe('not-notifiable');
    expect(sgOnly.tightestDeadlineHours).toBeNull();
    expect(sgOnly.deadlines[0].urgency).toBe('not-notifiable');
    expect(sgOnly.deadlines[0].deadlineHours).toBeNull();
    expect(sgOnly.deadlines[0].hoursRemaining).toBeNull();
    expect(sgOnly.deadlines[0].mustNotifyRegulator).toBe(false);
    expect(sgOnly.deadlines[0].mustNotifySubjects).toBe(false);

    const sgWithHipaa = evaluateBreachTriage({
      jurisdictions: ['sg-pdpa', 'us-hipaa'],
      hoursSinceDiscovery: 100,
      affectedRecords: 120,
      includesSensitiveOrBiometric: false,
      encryptedWithUncompromisedKey: false,
      isProcessorNotController: false,
    });
    expect(sgWithHipaa.overallUrgency).toBe('action-required');
    expect(sgWithHipaa.tightestDeadlineHours).toBe(1440);

    const sgThresholdMet = evaluateBreachTriage({
      jurisdictions: ['sg-pdpa'],
      hoursSinceDiscovery: 80,
      affectedRecords: 500,
      includesSensitiveOrBiometric: false,
      encryptedWithUncompromisedKey: false,
      isProcessorNotController: false,
    });
    expect(sgThresholdMet.overallUrgency).toBe('overdue');
    expect(sgThresholdMet.tightestDeadlineHours).toBe(72);
    expect(sgThresholdMet.deadlines[0].mustNotifyRegulator).toBe(true);
    expect(sgThresholdMet.deadlines[0].mustNotifySubjects).toBe(true);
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

  it('redacts sentence-ending PAN, NIK, MyKad, NPWP, and Phone with trailing periods without corrupting decimals or emails', () => {
    const text = [
      'Customer NIK is 3171051508950001.',
      'Card charged: 4111-1111-1111-1111.',
      'MyKad: 920418-14-5678.',
      'Call +62-812-3456-7890.',
      'NPWP: 01.234.567.8-901.000.',
      'Decimal amount 3171051508950001.25 and email 081234567890@telco.id and 081234567890.sales@telco.id.',
    ].join(' ');

    const res = scrubSeaAndGlobalPii(text);
    expect(res.redactedText).toContain('Customer NIK is [REDACTED_ID_NIK].');
    expect(res.redactedText).toContain('Card charged: [REDACTED_PAN].');
    expect(res.redactedText).toContain('MyKad: [REDACTED_MYKAD].');
    expect(res.redactedText).toContain('Call [REDACTED_PHONE].');
    expect(res.redactedText).toContain('NPWP: [REDACTED_ID_NPWP].');
    expect(res.redactedText).toContain('Decimal amount 3171051508950001.25');
    expect(res.redactedText).toContain('email [REDACTED_EMAIL] and [REDACTED_EMAIL].');
    expect(res.matches).toEqual([
      { kind: 'PAN', maskedToken: '[REDACTED_PAN]', count: 1 },
      { kind: 'ID_NIK', maskedToken: '[REDACTED_ID_NIK]', count: 1 },
      { kind: 'ID_NPWP', maskedToken: '[REDACTED_ID_NPWP]', count: 1 },
      { kind: 'MY_MYKAD', maskedToken: '[REDACTED_MYKAD]', count: 1 },
      { kind: 'PHONE', maskedToken: '[REDACTED_PHONE]', count: 1 },
      { kind: 'EMAIL', maskedToken: '[REDACTED_EMAIL]', count: 2 },
    ]);
  });

  it('validates official 38 BPS province codes + calendar dates for NIK, JPN PB codes + guards for MyKad, and unformatted legacy/corporate NPWP', () => {
    // Invalid NIKs: invalid province 41 (non-Luhn Visa 4111111111111112), Feb 31 female (3171057102950001), invalid province 22
    // Invalid hyphenless MyKads: timestamp 260716123045, no-plus MY E.164 601205145678, 01* 011205145678, invalid PB 920418-17-5678
    // Generic order IDs: 987654321012345 and ORD-012345678901000
    const falsePositives = scrubSeaAndGlobalPii(
      'NonLuhn 4111111111111112 Feb31 3171057102950001 BadProv 2271051508950001 TS 260716123045 MyE164 601205145678 Prefix01 011205145678 BadPB 920418-17-5678 Order 987654321012345 Ref ORD-012345678901000.',
    );
    expect(falsePositives.totalRedacted).toBe(0);
    expect(falsePositives.matches).toEqual([]);

    // Valid Papua 2022 splits (93..96), leap-year female Feb 29 (00), unformatted 15-digit NPWP,
    // labeled individual 15-digit NPWP, and 0-prefixed 16-digit corporate NPWP16
    const validTargets = scrubSeaAndGlobalPii(
      'PapuaSelatan 9301011508950001 PapuaBaratDaya 9601016902000002 LegacyNPWP 012345678901000 CorpNPWP16 0012345678901000 NPWP: 245678901411000.',
    );
    expect(validTargets.redactedText).toBe(
      'PapuaSelatan [REDACTED_ID_NIK] PapuaBaratDaya [REDACTED_ID_NIK] LegacyNPWP [REDACTED_ID_NPWP] CorpNPWP16 [REDACTED_ID_NPWP] NPWP: [REDACTED_ID_NPWP].',
    );
    expect(validTargets.matches).toEqual([
      { kind: 'ID_NIK', maskedToken: '[REDACTED_ID_NIK]', count: 2 },
      { kind: 'ID_NPWP', maskedToken: '[REDACTED_ID_NPWP]', count: 3 },
    ]);
  });
});
