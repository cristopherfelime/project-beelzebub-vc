// Pure Node-safe Data Privacy Laws & Privacy-by-Design Engine (Beelzebub v3.1)
// Zero React imports, zero browser globals, zero external URLs, pure ASCII.

export type PrivacyJurisdictionId =
  | 'id-uu-pdp'
  | 'my-pdpa-2024'
  | 'eu-gdpr'
  | 'sg-pdpa'
  | 'us-ccpa-cpra'
  | 'us-hipaa'
  | 'eu-ai-act';

export interface JurisdictionProfile {
  id: PrivacyJurisdictionId;
  name: string;
  region: string;
  regulator: string;
  effectiveNote: string;
  breachNotifyRegulatorHours: number | null;
  breachNotifySubjectRule: string;
  dpoRequirement: string;
  maxPenaltySummary: string;
  crossBorderRule: string;
  sensitiveDataExamples: string[];
  aiProfilingRule: string;
  keyEngineeringControls: string[];
}

export const PRIVACY_JURISDICTIONS: readonly JurisdictionProfile[] = [
  {
    id: 'id-uu-pdp',
    name: 'Indonesia UU PDP (Law No. 27/2022) + PP 33/2026',
    region: 'Indonesia (SEA)',
    regulator: 'Badan PDP (Komdigi interim) + OJK / Bank Indonesia (fintech)',
    effectiveNote:
      'UU PDP transitional period ended Oct 17, 2024; implementing PP 33/2026 promulgated Jul 16, 2026, taking full effect Jan 16, 2027.',
    breachNotifyRegulatorHours: 72,
    breachNotifySubjectRule:
      'Mandatory written notice within 3x24 hours (72h) to both the supervisory authority and affected data subjects.',
    dpoRequirement:
      'Mandatory Pejabat PDP (DPO) for public service processing, core large-scale systematic monitoring, or large-scale specific/sensitive data.',
    maxPenaltySummary:
      'Administrative fines up to 2% of annual revenue plus criminal liability (imprisonment and criminal fines for unlawful disclosure or falsification).',
    crossBorderRule:
      'Requires equal/higher destination protection (adequacy), binding safeguards, or explicit consent; PP 71/2019 mandates domestic storage for Public PSE and OJK/BI oversight for fintech.',
    sensitiveDataExamples: [
      'NIK / KTP (16-digit national ID)',
      'NPWP tax identifiers',
      'Biometric eKYC and genetic data',
      'Personal financial and payment data',
      'Health records and children data',
    ],
    aiProfilingRule:
      'Mandatory DPIA for automated decision-making, AI profiling, and large-scale specific data, with subject right to object to solely automated decisions with legal effect.',
    keyEngineeringControls: [
      'Pin Jakarta asia-southeast2 storage for Public PSE and OJK/BI fintech workloads',
      'Automate 3x24h (72h) dual-channel breach clock and audit trail',
      'Enforce per-subject DEK crypto-shredding across Iceberg/Parquet and backups',
      'Redact NIK, NPWP, and Luhn PAN at API ingress before logs or RAG embeddings',
    ],
  },
  {
    id: 'my-pdpa-2024',
    name: 'Malaysia PDPA Amendment Act 2024',
    region: 'Malaysia (SEA)',
    regulator: 'JPDP (Personal Data Protection Commissioner, Ministry of Digital)',
    effectiveNote:
      'Phased enforcement across 2025-2026 under active JPDP audits (locally resident DPO, 72h breach notice, biometric sensitivity, direct processor liability).',
    breachNotifyRegulatorHours: 72,
    breachNotifySubjectRule:
      'Mandatory 72-hour breach notification to JPDP Commissioner and notice to affected subjects without unnecessary delay when significant harm occurs.',
    dpoRequirement:
      'Mandatory locally resident Data Protection Officer (DPO) registered with JPDP for controllers meeting scale or sensitivity thresholds.',
    maxPenaltySummary:
      'Up to RM 1,000,000 fine and/or 3 years imprisonment, with direct statutory liability on Data Processors and personal officer liability.',
    crossBorderRule:
      'Old country whitelist repealed; requires substantially similar law or equivalent protection validated via Transfer Impact Assessments (TIAs) and contractual safeguards.',
    sensitiveDataExamples: [
      'Biometric data (eKYC facial/liveness templates, fingerprints)',
      'MyKad / NRIC national identifiers',
      'Physical or mental health records',
      'Political opinions and religious beliefs',
      'Criminal offense records',
    ],
    aiProfilingRule:
      'Biometric eKYC and AI pipelines require explicit consent for sensitive biometric data, TIA/DPIA review, and machine-readable Right to Data Portability exports.',
    keyEngineeringControls: [
      'Appoint and register a locally resident Malaysia DPO with JPDP',
      'Classify biometric eKYC templates as sensitive personal data protected with CMEK',
      'Complete Transfer Impact Assessments (TIAs) before cross-border transfers',
      'Bind cloud and AI sub-processors with direct PDPA security and 72h breach SLAs',
    ],
  },
  {
    id: 'eu-gdpr',
    name: 'EU GDPR (Regulation 2016/679)',
    region: 'European Union / EEA',
    regulator: 'EDPB & National Data Protection Authorities (DPAs)',
    effectiveNote:
      'In force since May 25, 2018; global benchmark for privacy-by-design, lawful bases, Art. 17 erasure, and cross-border adequacy.',
    breachNotifyRegulatorHours: 72,
    breachNotifySubjectRule:
      'Notify supervisory authority within 72 hours (Art. 33) and affected individuals without undue delay when high risk to rights and freedoms exists (Art. 34).',
    dpoRequirement:
      'Mandatory DPO (Art. 37) for public authorities, regular large-scale systematic monitoring, or large-scale Special Category data processing.',
    maxPenaltySummary:
      'Up to 4% of global annual turnover or EUR 20,000,000 (whichever is higher) for Tier-2 infringements.',
    crossBorderRule:
      'Requires EU adequacy decision, Standard Contractual Clauses (SCCs) paired with a Transfer Impact Assessment (TIA) and supplementary controls, or BCRs.',
    sensitiveDataExamples: [
      'Biometric identification data',
      'Genetic and health records',
      'Racial or ethnic origin',
      'Political, religious, or union membership',
      'Sexual orientation',
    ],
    aiProfilingRule:
      'Art. 22 restricts solely automated decisions producing legal or similarly significant effects; Art. 35 mandates DPIAs for high-risk profiling and AI systems.',
    keyEngineeringControls: [
      'Host EEA PII in europe-west1 or pair SCCs + TIA + EU-held CMEK',
      'Implement Art. 17 Right to Erasure via crypto-shredding and stream/RAG tombstones',
      'Enforce Art. 22 human-in-the-loop review on automated denials or scoring',
      'Automate Art. 30 RoPA and Art. 35 DPIA gates inside CI/CD pipelines',
    ],
  },
  {
    id: 'sg-pdpa',
    name: 'Singapore PDPA (Personal Data Protection Act)',
    region: 'Singapore (SEA)',
    regulator: 'PDPC (Personal Data Protection Commission)',
    effectiveNote:
      'Amended 2020-2022 with mandatory 3-calendar-day breach notification and escalated financial penalties up to 10% of Singapore annual turnover.',
    breachNotifyRegulatorHours: 72,
    breachNotifySubjectRule:
      'Notify PDPC within 3 calendar days (72h) after assessing a notifiable breach (significant harm or >= 500 affected individuals) and notify affected individuals.',
    dpoRequirement:
      'Mandatory DPO designation required for every organization regardless of size, with publicly accessible business contact details.',
    maxPenaltySummary:
      'Up to 10% of annual turnover in Singapore (if SG turnover exceeds SGD 10M) or SGD 1,000,000, whichever is higher.',
    crossBorderRule:
      'Transfer Limitation Obligation requires recipient organizations to provide a legally enforceable standard of protection comparable to Singapore PDPA.',
    sensitiveDataExamples: [
      'NRIC / FIN national identifiers',
      'Financial account and credit histories',
      'Medical and insurance records',
      'Biometric authentication data',
      'Minors personal data',
    ],
    aiProfilingRule:
      'PDPC Advisory Guidelines on AI Recommendation and Decision Systems require consent or business-improvement checks, user transparency, and technical security controls.',
    keyEngineeringControls: [
      'Publish DPO contact and enforce strict NRIC minimization at ingress',
      'Pin SEA regional hub workloads in asia-southeast1 (Singapore)',
      'Automate 3-calendar-day PDPC breach threshold alerts (>= 500 individuals)',
      'Enforce comparable-protection DPAs for all cross-border API integrations',
    ],
  },
  {
    id: 'us-ccpa-cpra',
    name: 'US California CCPA / CPRA',
    region: 'United States (California)',
    regulator: 'CPPA (California Privacy Protection Agency) & California AG',
    effectiveNote:
      'CCPA effective 2020; CPRA expanded Sensitive Personal Information controls, consumer correction/deletion rights, and CPPA enforcement from 2023 onward.',
    breachNotifyRegulatorHours: null,
    breachNotifySubjectRule:
      'Notify affected California residents without unreasonable delay under CA Civ. Code 1798.82 and notify the California AG if > 500 California residents are affected.',
    dpoRequirement:
      'No formal statutory DPO title, though CPPA enforces cybersecurity audits, risk assessments, and designated privacy governance ownership.',
    maxPenaltySummary:
      'Up to USD 2,500 per unintentional violation, USD 7,500 per intentional or minors violation, plus private right of action (USD 100-750 per consumer per breach).',
    crossBorderRule:
      'No general data localization mandate; requires strict Service Provider / Contractor contracts barring unauthorized sale, sharing, or secondary ad targeting.',
    sensitiveDataExamples: [
      'SSN, driver license, and passport numbers',
      'Precise geolocation coordinates',
      'Financial account credentials and security codes',
      'Biometric and genetic data',
      'Health and private electronic communications',
    ],
    aiProfilingRule:
      'Grants opt-out rights for sale/sharing and cross-context behavioral ads, requires automated honoring of Global Privacy Control (GPC) signals, and regulates Automated Decision-Making Technology (ADMT).',
    keyEngineeringControls: [
      'Honor Sec-GPC: 1 browser headers automatically at the API gateway',
      'Provide Do Not Sell or Share and Limit Sensitive Personal Info endpoints',
      'Wire verifiable consumer deletion and correction workflows end-to-end',
      'Enforce vendor Service Provider purpose limitation contracts',
    ],
  },
  {
    id: 'us-hipaa',
    name: 'US HIPAA (Privacy, Security & Breach Notification Rules)',
    region: 'United States (Healthcare)',
    regulator: 'HHS OCR (Department of Health and Human Services Office for Civil Rights)',
    effectiveNote:
      'Federal US healthcare compliance framework governing Covered Entities and Business Associates handling Protected Health Information (PHI).',
    breachNotifyRegulatorHours: 1440,
    breachNotifySubjectRule:
      'Notify affected individuals without unreasonable delay and within 60 calendar days (1440h); report breaches affecting >= 500 individuals to HHS OCR within 60 days.',
    dpoRequirement:
      'Mandatory designation of both a HIPAA Privacy Officer and a HIPAA Security Officer.',
    maxPenaltySummary:
      'Tiered civil monetary penalties up to USD 50,000+ per violation (annual caps exceeding USD 2M per category) plus criminal liability for willful PHI misuse.',
    crossBorderRule:
      'Requires an executed Business Associate Agreement (BAA) before any cloud service or LLM API touches PHI; zero-retention HIPAA-eligible tiers mandatory.',
    sensitiveDataExamples: [
      'Protected Health Information (PHI)',
      'Medical record and health plan numbers',
      'Clinical diagnoses and lab reports',
      'Billing and insurance claim histories',
      'Biometric patient identifiers',
    ],
    aiProfilingRule:
      'AI and LLM pipelines ingesting PHI require a signed BAA and minimum-necessary access controls, or formal HIPAA Safe Harbor de-identification prior to training or RAG indexing.',
    keyEngineeringControls: [
      'Sign cloud/LLM BAA and restrict pipelines strictly to HIPAA-eligible services',
      'Encrypt PHI with controller-held KMS keys to qualify for encryption Safe Harbor',
      'Enforce immutable audit logs and minimum-necessary RBAC/ABAC access',
      'Strip all 18 HIPAA Safe Harbor identifiers before ML training or RAG indexing',
    ],
  },
  {
    id: 'eu-ai-act',
    name: 'EU AI Act (Regulation 2024/1689)',
    region: 'European Union / Extraterritorial',
    regulator: 'EU AI Office & National Market Surveillance Authorities',
    effectiveNote:
      'Phased rollout from 2025 (prohibited AI practices & AI literacy) through Aug 2026 (high-risk AI obligations & GPAI transparency) and 2027 (embedded regulated products).',
    breachNotifyRegulatorHours: 360,
    breachNotifySubjectRule:
      'Report serious high-risk AI incidents to market surveillance authorities within 15 days (360h) max (2 days for critical infrastructure, 10 days for fatality).',
    dpoRequirement:
      'Requires designated AI governance ownership, technical conformity documentation, and Fundamental Rights Impact Assessments (FRIA) for high-risk deployers.',
    maxPenaltySummary:
      'Up to 7% of global annual turnover or EUR 35M for prohibited AI practices; up to 3% or EUR 15M for high-risk AI obligation violations.',
    crossBorderRule:
      'Extraterritorial scope whenever AI outputs are used in the EU; non-EU providers of high-risk AI systems must appoint an authorized EU representative.',
    sensitiveDataExamples: [
      'Real-time biometric categorization and emotion recognition',
      'Creditworthiness and employment screening datasets',
      'Clinical triage and safety-critical AI telemetry',
      'Law enforcement and border control biometrics',
    ],
    aiProfilingRule:
      'Risk-tiered AI governance banning unacceptable practices (social scoring, untargeted facial scraping) and mandating dataset lineage, bias testing, transparency, and human oversight for high-risk AI.',
    keyEngineeringControls: [
      'Record immutable training and RAG dataset lineage manifests in CI/CD',
      'Enforce human-in-the-loop override and decision explainability for high-risk AI',
      'Retain automated AI audit logs for at least 6 months of traceability',
      'Block prohibited biometric categorization and emotion-inference features in review',
    ],
  },
];

export type CrossBorderSourceId =
  | 'id-uu-pdp'
  | 'my-pdpa-2024'
  | 'eu-gdpr'
  | 'sg-pdpa'
  | 'us-ccpa-cpra';

export type CloudRegionTarget =
  | 'asia-southeast2'
  | 'asia-southeast1'
  | 'europe-west1'
  | 'us-central1';

export type PrivacySector =
  | 'general-saas'
  | 'fintech-ojk-bi'
  | 'public-pse'
  | 'healthcare-phi';

export type DataSensitivityLevel =
  | 'general'
  | 'biometric-ekyc'
  | 'financial-payment'
  | 'minors';

export interface CrossBorderTransferInput {
  sourceJurisdiction: CrossBorderSourceId;
  targetCloudRegion: CloudRegionTarget;
  sector: PrivacySector;
  dataSensitivity: DataSensitivityLevel;
  hasAdequacyOrScc: boolean;
  hasExplicitConsent: boolean;
  hasDpiaAndTia: boolean;
  usesCustomerManagedKms: boolean;
}

export interface CrossBorderTransferVerdict {
  status: 'compliant' | 'conditional' | 'blocked';
  headline: string;
  requiredControls: string[];
  violations: string[];
  recommendedGcpRegion: string;
  finopsTradeoffNote: string;
}

const RECOMMENDED_REGION_BY_SOURCE: Record<CrossBorderSourceId, string> = {
  'id-uu-pdp': 'asia-southeast2 (Jakarta, Indonesia)',
  'my-pdpa-2024': 'asia-southeast1 (Singapore SEA hub + MY TIA/residency review)',
  'eu-gdpr': 'europe-west1 (Belgium, EEA)',
  'sg-pdpa': 'asia-southeast1 (Singapore)',
  'us-ccpa-cpra': 'us-central1 (Iowa, US)',
};

function isDomesticRegion(
  source: CrossBorderSourceId,
  region: CloudRegionTarget,
): boolean {
  switch (source) {
    case 'id-uu-pdp':
      return region === 'asia-southeast2';
    case 'sg-pdpa':
      return region === 'asia-southeast1';
    case 'eu-gdpr':
      return region === 'europe-west1';
    case 'us-ccpa-cpra':
      return region === 'us-central1';
    case 'my-pdpa-2024':
      // None of the four standard GCP targets is inside Malaysia; all require MY PDPA cross-border checks.
      return false;
  }
}

export function evaluateCrossBorderTransfer(
  input: CrossBorderTransferInput,
): CrossBorderTransferVerdict {
  const violations: string[] = [];
  const requiredControls: string[] = [];
  let forceConditional = false;

  const domestic = isDomesticRegion(input.sourceJurisdiction, input.targetCloudRegion);
  const recommendedGcpRegion = RECOMMENDED_REGION_BY_SOURCE[input.sourceJurisdiction];
  const isHighSensitivity =
    input.dataSensitivity === 'biometric-ekyc' ||
    input.dataSensitivity === 'financial-payment' ||
    input.dataSensitivity === 'minors';

  const finopsTradeoffNote =
    'FinOps Trade-off: Production PII must stay pinned to compliant regions such as asia-southeast2 (Jakarta) or asia-southeast1 (Singapore) even when regional compute/egress costs ~10-25% more than US regions; reserve us-central1 (GCP Always Free tier) strictly for 100% synthetic, zero-PII dev and study labs.';

  // 1. Source-jurisdiction transfer rules
  if (input.sourceJurisdiction === 'id-uu-pdp') {
    if (!domestic && input.sector === 'public-pse') {
      violations.push(
        'PP 71/2019 prohibits storing or processing Indonesia Public PSE (PSE Lingkup Publik) personal data outside Indonesia (must stay in asia-southeast2 Jakarta).',
      );
      requiredControls.push(
        'Pin GCP Org Policy constraints/gcp.resourceLocations to in:asia-southeast2-locations.',
      );
    } else if (!domestic && input.sector === 'fintech-ojk-bi') {
      forceConditional = true;
      requiredControls.push(
        'Pin primary fintech ledger in asia-southeast2 (Jakarta) or secure formal OJK / Bank Indonesia cross-border approval with PP 33/2026 binding safeguards.',
      );
      if (!input.hasAdequacyOrScc || !input.hasDpiaAndTia) {
        violations.push(
          'Indonesia OJK/BI fintech transfer outside asia-southeast2 requires binding PP 33/2026 safeguards and a completed DPIA/TIA before regulatory approval.',
        );
      }
      if (!input.usesCustomerManagedKms) {
        requiredControls.push(
          'Host Cloud KMS CMEK keys in asia-southeast2 so controller retains cryptographic custody.',
        );
      }
    } else if (!domestic) {
      if (!input.hasAdequacyOrScc && !input.hasExplicitConsent) {
        violations.push(
          'UU PDP Art. 56 + PP 33/2026 requires destination adequacy/binding safeguards or explicit data-subject consent for cross-border transfers outside Indonesia.',
        );
      }
      if (isHighSensitivity && !input.hasDpiaAndTia) {
        violations.push(
          'High-sensitivity Indonesian personal data (biometric/financial/minors) requires a completed DPIA and TIA under UU PDP + PP 33/2026.',
        );
      }
      if (!input.usesCustomerManagedKms) {
        forceConditional = true;
        requiredControls.push(
          'Enable Cloud KMS CMEK to maintain controller key custody and enable O(1) crypto-shredding.',
        );
      }
    } else {
      // Domestic asia-southeast2
      if (isHighSensitivity && !input.hasDpiaAndTia) {
        forceConditional = true;
        requiredControls.push(
          'Complete a UU PDP / PP 33/2026 DPIA before running biometric eKYC, payment profiling, or minors processing in asia-southeast2.',
        );
      }
      if (
        (input.dataSensitivity === 'biometric-ekyc' || input.dataSensitivity === 'minors') &&
        !input.hasExplicitConsent
      ) {
        forceConditional = true;
        requiredControls.push(
          'Capture verifiable explicit consent (or parental consent for minors) under UU PDP.',
        );
      }
      if (!input.usesCustomerManagedKms) {
        requiredControls.push(
          'Use Cloud KMS CMEK in asia-southeast2 for envelope encryption and DSAR crypto-shredding.',
        );
      }
    }
  } else if (input.sourceJurisdiction === 'my-pdpa-2024') {
    requiredControls.push(
      'Maintain a locally resident Malaysia DPO registered with JPDP and bind cloud sub-processors to direct PDPA 2024 security SLAs.',
    );
    if (!input.hasAdequacyOrScc || !input.hasDpiaAndTia) {
      violations.push(
        'Malaysia PDPA Amendment 2024 repealed the legacy whitelist and requires a documented Transfer Impact Assessment (TIA) plus equivalent-protection safeguards for transfers outside Malaysia.',
      );
    }
    if (input.dataSensitivity === 'biometric-ekyc' && !input.hasExplicitConsent) {
      violations.push(
        'Malaysia PDPA Amendment 2024 classifies biometric eKYC data as Sensitive Personal Data requiring explicit consent prior to processing and cross-border transfer.',
      );
    }
    if (input.dataSensitivity === 'minors' && !input.hasExplicitConsent) {
      violations.push(
        'Explicit parental/guardian consent is required for processing and transferring minors personal data under Malaysia PDPA 2024.',
      );
    }
    if (!input.usesCustomerManagedKms) {
      forceConditional = true;
      requiredControls.push(
        'Enable CMEK encryption for sensitive MyKad and biometric eKYC stores to reduce significant-harm breach exposure.',
      );
    }
  } else if (input.sourceJurisdiction === 'eu-gdpr') {
    if (!domestic) {
      if (!input.hasAdequacyOrScc) {
        violations.push(
          'EU GDPR Chapter V blocks transfers outside EEA (europe-west1) without an adequacy decision or executed Standard Contractual Clauses (SCCs).',
        );
      }
      if (!input.hasDpiaAndTia) {
        violations.push(
          'EU GDPR transfers outside EEA require a documented Transfer Impact Assessment (TIA) and Art. 35 DPIA.',
        );
      }
      if (!input.usesCustomerManagedKms) {
        forceConditional = true;
        requiredControls.push(
          'Add supplementary technical encryption (EEA-held CMEK) alongside SCCs + TIA per Schrems II guidance.',
        );
      }
    } else {
      if (isHighSensitivity && !input.hasDpiaAndTia) {
        forceConditional = true;
        requiredControls.push(
          'Complete an Art. 35 DPIA before processing biometric, payment profiling, or minors data in europe-west1.',
        );
      }
      if (
        (input.dataSensitivity === 'biometric-ekyc' || input.dataSensitivity === 'minors') &&
        !input.hasExplicitConsent
      ) {
        forceConditional = true;
        requiredControls.push(
          'Capture explicit Art. 9 consent for biometric identification or Art. 8 parental consent for minors.',
        );
      }
    }
  } else if (input.sourceJurisdiction === 'sg-pdpa') {
    if (!domestic) {
      if (!input.hasAdequacyOrScc && !input.hasExplicitConsent) {
        violations.push(
          'Singapore PDPA Transfer Limitation Obligation requires legally enforceable comparable-protection contracts/BCRs or informed consent for transfers outside asia-southeast1.',
        );
      }
      if (isHighSensitivity && !input.hasDpiaAndTia) {
        forceConditional = true;
        requiredControls.push(
          'Complete a PDPC DPIA and cross-border risk assessment for sensitive biometric, financial, or minors data.',
        );
      }
      if (!input.usesCustomerManagedKms) {
        forceConditional = true;
        requiredControls.push(
          'Enable CMEK encryption to qualify for technological protection breach safe-harbor controls.',
        );
      }
    } else if (isHighSensitivity && !input.hasDpiaAndTia) {
      forceConditional = true;
      requiredControls.push(
        'Document a PDPC DPIA for high-sensitivity datasets hosted in asia-southeast1.',
      );
    }
  } else if (input.sourceJurisdiction === 'us-ccpa-cpra') {
    if (!input.hasAdequacyOrScc) {
      forceConditional = true;
      requiredControls.push(
        'Execute a CPRA Service Provider / Contractor addendum restricting secondary sale or cross-context behavioral sharing.',
      );
    }
    if (input.dataSensitivity === 'minors' && !input.hasExplicitConsent) {
      violations.push(
        'US CCPA/CPRA requires affirmative opt-in consent before sharing or processing minors personal data.',
      );
    }
    if (input.dataSensitivity === 'biometric-ekyc' || input.dataSensitivity === 'financial-payment') {
      requiredControls.push(
        'Honor Sec-GPC: 1 headers and Limit the Use of My Sensitive Personal Information requests at the API edge.',
      );
    }
  }

  // 2. Cross-cutting Healthcare PHI overlay
  if (input.sector === 'healthcare-phi') {
    requiredControls.push(
      'Execute a signed HIPAA Business Associate Agreement (BAA) and restrict storage/inference to HIPAA-eligible tiers.',
    );
    if (!input.usesCustomerManagedKms) {
      violations.push(
        'Healthcare PHI workloads require strong encryption with controller-managed KMS keys (HIPAA encryption Safe Harbor).',
      );
    }
    if (!input.hasDpiaAndTia) {
      forceConditional = true;
      requiredControls.push(
        'Complete a HIPAA Security Risk Analysis and strip all 18 Safe Harbor identifiers before ML/RAG ingestion.',
      );
    }
  }

  let status: CrossBorderTransferVerdict['status'];
  let headline: string;
  if (violations.length > 0) {
    status = 'blocked';
    headline = `BLOCKED: ${input.sourceJurisdiction} -> ${input.targetCloudRegion} violates ${violations.length} statutory residency or safeguard rule(s).`;
  } else if (forceConditional) {
    status = 'conditional';
    headline = `CONDITIONAL: ${input.sourceJurisdiction} -> ${input.targetCloudRegion} requires additional regulatory approvals or technical controls before go-live.`;
  } else {
    status = 'compliant';
    headline = `COMPLIANT: ${input.sourceJurisdiction} -> ${input.targetCloudRegion} satisfies residency, transfer safeguard, and encryption controls.`;
  }

  return {
    status,
    headline,
    requiredControls,
    violations,
    recommendedGcpRegion,
    finopsTradeoffNote,
  };
}

export interface BreachTriageInput {
  jurisdictions: PrivacyJurisdictionId[];
  hoursSinceDiscovery: number;
  affectedRecords: number;
  includesSensitiveOrBiometric: boolean;
  encryptedWithUncompromisedKey: boolean;
  isProcessorNotController: boolean;
}

export interface BreachDeadlineResult {
  jurisdictionId: PrivacyJurisdictionId;
  jurisdictionName: string;
  regulator: string;
  deadlineHours: number | null;
  hoursRemaining: number | null;
  urgency: 'overdue' | 'critical' | 'action-required' | 'exempt-encrypted';
  mustNotifyRegulator: boolean;
  mustNotifySubjects: boolean;
  actionSummary: string;
}

export interface BreachTriageReport {
  overallUrgency: 'overdue' | 'critical' | 'action-required' | 'exempt-encrypted';
  tightestDeadlineHours: number | null;
  deadlines: BreachDeadlineResult[];
  processorObligationNote: string;
  immediatePlaybook: string[];
}

const JURISDICTION_BY_ID: Record<PrivacyJurisdictionId, JurisdictionProfile> =
  PRIVACY_JURISDICTIONS.reduce(
    (acc, item) => {
      acc[item.id] = item;
      return acc;
    },
    {} as Record<PrivacyJurisdictionId, JurisdictionProfile>,
  );

const URGENCY_RANK: Record<BreachDeadlineResult['urgency'], number> = {
  'exempt-encrypted': 0,
  'action-required': 1,
  critical: 2,
  overdue: 3,
};

export function evaluateBreachTriage(input: BreachTriageInput): BreachTriageReport {
  const hours = Math.max(
    0,
    Number.isFinite(input.hoursSinceDiscovery) ? input.hoursSinceDiscovery : 0,
  );
  const records = Math.max(
    0,
    Math.floor(Number.isFinite(input.affectedRecords) ? input.affectedRecords : 0),
  );

  const seen = new Set<PrivacyJurisdictionId>();
  const uniqueJurisdictions: PrivacyJurisdictionId[] = [];
  for (const id of input.jurisdictions) {
    if (!seen.has(id) && JURISDICTION_BY_ID[id]) {
      seen.add(id);
      uniqueJurisdictions.push(id);
    }
  }

  const deadlines: BreachDeadlineResult[] = uniqueJurisdictions.map((id) => {
    const profile = JURISDICTION_BY_ID[id];
    const deadlineHours = profile.breachNotifyRegulatorHours;

    // Encryption Safe Harbor applies to confidentiality privacy frameworks (not EU AI Act safety incidents)
    if (input.encryptedWithUncompromisedKey && id !== 'eu-ai-act') {
      return {
        jurisdictionId: id,
        jurisdictionName: profile.name,
        regulator: profile.regulator,
        deadlineHours,
        hoursRemaining: null,
        urgency: 'exempt-encrypted',
        mustNotifyRegulator: false,
        mustNotifySubjects: false,
        actionSummary:
          'Encryption Safe Harbor triggered: ciphertext is unintelligible because KMS/DEK keys were never compromised. Preserve forensic KMS access logs to prove key integrity on audit.',
      };
    }

    const hoursRemaining =
      deadlineHours !== null ? Number((deadlineHours - hours).toFixed(1)) : null;

    let urgency: BreachDeadlineResult['urgency'];
    if (hoursRemaining !== null) {
      if (hoursRemaining <= 0) {
        urgency = 'overdue';
      } else if (hoursRemaining <= 24) {
        urgency = 'critical';
      } else {
        urgency = 'action-required';
      }
    } else {
      // Unbounded statutory phrase ("without unreasonable delay" e.g. US CCPA/CPRA)
      urgency =
        input.includesSensitiveOrBiometric || records >= 500 || hours >= 48
          ? 'critical'
          : 'action-required';
    }

    let mustNotifyRegulator = true;
    let mustNotifySubjects = true;
    let actionSummary = '';

    switch (id) {
      case 'id-uu-pdp':
        mustNotifyRegulator = true;
        mustNotifySubjects = true;
        actionSummary =
          'Submit written 3x24h (72h) breach notification to Badan PDP / Komdigi (plus OJK/BI if fintech) AND affected Indonesian data subjects detailing compromised fields, timeline, and remediation.';
        break;
      case 'my-pdpa-2024':
        mustNotifyRegulator = true;
        mustNotifySubjects = input.includesSensitiveOrBiometric || records >= 1000;
        actionSummary = mustNotifySubjects
          ? 'File mandatory 72h breach notice with JPDP Commissioner via registered Malaysia DPO and notify affected subjects without unnecessary delay (significant harm / biometric or >= 1,000 records).'
          : 'Assess significant-harm threshold with registered Malaysia DPO, file 72h JPDP notice if threshold is crossed, and log incident evidence.';
        break;
      case 'eu-gdpr':
        mustNotifyRegulator = true;
        mustNotifySubjects = input.includesSensitiveOrBiometric || records >= 500;
        actionSummary = mustNotifySubjects
          ? 'Submit Art. 33 notification to lead EU DPA within 72h AND Art. 34 direct notice to affected individuals due to high risk to rights and freedoms.'
          : 'Submit Art. 33 notification to lead EU DPA within 72h and document Art. 33(5) internal breach register.';
        break;
      case 'sg-pdpa': {
        const notifiable = input.includesSensitiveOrBiometric || records >= 500;
        mustNotifyRegulator = notifiable;
        mustNotifySubjects = notifiable;
        actionSummary = notifiable
          ? 'Notifiable breach (significant harm or >= 500 individuals): notify PDPC within 3 calendar days (72h) and notify affected individuals.'
          : 'Below 500-individual/significant-harm PDPC threshold: document internal assessment with DPO and monitor for scope expansion.';
        break;
      }
      case 'us-ccpa-cpra':
        mustNotifyRegulator = records > 500;
        mustNotifySubjects = true;
        actionSummary = mustNotifyRegulator
          ? 'Notify affected California residents without unreasonable delay under CA Civ. Code 1798.82 AND submit sample notice to the California Attorney General (> 500 residents).'
          : 'Notify affected California residents without unreasonable delay under CA Civ. Code 1798.82 and preserve forensic containment evidence.';
        break;
      case 'us-hipaa':
        mustNotifyRegulator = true;
        mustNotifySubjects = true;
        actionSummary =
          records >= 500
            ? 'Major PHI breach (>= 500 individuals): notify affected patients, HHS OCR, and prominent media within 60 calendar days (1440h).'
            : 'PHI breach (< 500 individuals): notify affected patients within 60 calendar days and log for annual HHS OCR submission.';
        break;
      case 'eu-ai-act':
        mustNotifyRegulator = true;
        mustNotifySubjects = input.includesSensitiveOrBiometric;
        actionSummary =
          'Report serious high-risk AI incident to national market surveillance authority within 15 days (360h) max (or 2-10 days for critical infrastructure/severe harm) and freeze affected model revision.';
        break;
    }

    return {
      jurisdictionId: id,
      jurisdictionName: profile.name,
      regulator: profile.regulator,
      deadlineHours,
      hoursRemaining,
      urgency,
      mustNotifyRegulator,
      mustNotifySubjects,
      actionSummary,
    };
  });

  let overallUrgency: BreachDeadlineResult['urgency'] =
    deadlines.length === 0 ? 'action-required' : 'exempt-encrypted';
  let tightestDeadlineHours: number | null = null;

  for (const item of deadlines) {
    if (URGENCY_RANK[item.urgency] > URGENCY_RANK[overallUrgency]) {
      overallUrgency = item.urgency;
    }
    if (item.urgency !== 'exempt-encrypted' && item.deadlineHours !== null) {
      if (tightestDeadlineHours === null || item.deadlineHours < tightestDeadlineHours) {
        tightestDeadlineHours = item.deadlineHours;
      }
    }
  }

  const processorObligationNote = input.isProcessorNotController
    ? 'DATA PROCESSOR MODE: Notify the Data Controller without undue delay (target <= 24h under DPA SLAs) so the Controller meets statutory 72h clocks. Under Malaysia PDPA Amendment 2024 and EU GDPR Art. 33(2), processors carry direct statutory security and breach-reporting liability.'
    : 'DATA CONTROLLER MODE: You carry primary statutory liability to notify supervisory authorities and affected data subjects before the tightest regulatory clock expires.';

  const immediatePlaybook: string[] = [
    '1. Contain blast radius immediately: revoke leaked IAM/API credentials, block public bucket ACLs, and snapshot Cloud Audit Logs.',
    input.encryptedWithUncompromisedKey
      ? '2. Verify Cloud KMS / HSM audit logs cryptographically to prove DEK/KEK material was never accessed or decrypted (Safe Harbor defense).'
      : '2. Classify exposed PII fields (NIK, MyKad, biometric templates, PAN, PHI) and lock exact discovery timestamp (T0) for statutory clocks.',
    input.isProcessorNotController
      ? '3. Escalate a structured breach packet to the Data Controller within 24h with affected tenant scope and containment proof.'
      : '3. Engage DPO / Pejabat PDP and legal counsel to prepare phased regulatory filings before the tightest statutory deadline.',
    input.includesSensitiveOrBiometric
      ? '4. Trigger high-risk subject mitigation: invalidate exposed eKYC tokens, reset compromised credentials, and prepare direct individual notices.'
      : '4. Preserve immutable forensic artifacts and verify zero residual PII leaks across logs, backups, and RAG vector indexes.',
  ];

  return {
    overallUrgency,
    tightestDeadlineHours,
    deadlines,
    processorObligationNote,
    immediatePlaybook,
  };
}

export type ErasureStoreId =
  | 'oltp-postgres'
  | 'iceberg-lakehouse'
  | 'kafka-stream'
  | 'rag-vector-db'
  | 'immutable-backups';

export type ErasureStrategy =
  | 'naive-delete'
  | 'crypto-shredding-envelope'
  | 'tombstone-plus-kms';

export interface ErasureArchitectureInput {
  stores: ErasureStoreId[];
  strategy: ErasureStrategy;
  hasAuditRetentionLaw: boolean;
}

export interface ErasureStoreOutcome {
  store: ErasureStoreId;
  label: string;
  erased: boolean;
  compliant: boolean;
  detail: string;
}

export interface ErasureSimulationResult {
  overallCompliant: boolean;
  residualLeakStores: string[];
  outcomes: ErasureStoreOutcome[];
  engineeringVerdict: string;
}

const STORE_LABELS: Record<ErasureStoreId, string> = {
  'oltp-postgres': 'OLTP PostgreSQL',
  'iceberg-lakehouse': 'Apache Iceberg / Parquet Lakehouse',
  'kafka-stream': 'Kafka / Redpanda Event Stream',
  'rag-vector-db': 'RAG Vector DB (pgvector / Qdrant)',
  'immutable-backups': 'Immutable GCS / S3 Backups',
};

export function simulateDsarErasure(
  input: ErasureArchitectureInput,
): ErasureSimulationResult {
  const seen = new Set<ErasureStoreId>();
  const uniqueStores: ErasureStoreId[] = [];
  for (const store of input.stores) {
    if (!seen.has(store) && STORE_LABELS[store]) {
      seen.add(store);
      uniqueStores.push(store);
    }
  }

  const outcomes: ErasureStoreOutcome[] = uniqueStores.map((store) => {
    const label = STORE_LABELS[store];

    if (input.strategy === 'naive-delete') {
      switch (store) {
        case 'oltp-postgres':
          return input.hasAuditRetentionLaw
            ? {
                store,
                label,
                erased: true,
                compliant: false,
                detail:
                  'SQL DELETE removes the user row but either breaks legally mandated 7-10y tax/AML ledger integrity or leaves raw PII duplicated inside immutable accounting tables.',
              }
            : {
                store,
                label,
                erased: true,
                compliant: true,
                detail:
                  'Primary OLTP row deleted cleanly, though downstream lakehouse, stream, vector, and backup copies remain untouched.',
              };
        case 'iceberg-lakehouse':
          return {
            store,
            label,
            erased: false,
            compliant: false,
            detail:
              'Immutable Parquet files and historical Iceberg snapshots still contain plaintext NIK/MyKad/email records readable via time-travel queries.',
          };
        case 'kafka-stream':
          return {
            store,
            label,
            erased: false,
            compliant: false,
            detail:
              'Historical Kafka segments retain raw PII events and compacted topics never receive null-value tombstones from an OLTP DELETE.',
          };
        case 'rag-vector-db':
          return {
            store,
            label,
            erased: false,
            compliant: false,
            detail:
              'Indexed document chunks and dense embeddings remain retrievable by LLM agents and vulnerable to embedding inversion.',
          };
        case 'immutable-backups':
          return {
            store,
            label,
            erased: false,
            compliant: false,
            detail:
              'WORM/immutable GCS & S3 dumps preserve plaintext PII for 30-365 days; any PITR restore silently resurrects erased users.',
          };
      }
    }

    if (input.strategy === 'crypto-shredding-envelope') {
      switch (store) {
        case 'oltp-postgres':
          return {
            store,
            label,
            erased: true,
            compliant: true,
            detail: input.hasAuditRetentionLaw
              ? 'Per-subject PII DEK destroyed in Key Vault while decoupled pseudonymized tax/AML ledger rows stay intact under statutory retention.'
              : 'Per-subject DEK destroyed in Key Vault; encrypted OLTP PII columns are cryptographically unreadable in O(1) time.',
          };
        case 'iceberg-lakehouse':
          return {
            store,
            label,
            erased: true,
            compliant: true,
            detail:
              'All historical Parquet files and Iceberg time-travel snapshots hold ciphertext bound to the destroyed per-subject DEK -- O(1) erasure without multi-TB file rewrites.',
          };
        case 'immutable-backups':
          return {
            store,
            label,
            erased: true,
            compliant: true,
            detail:
              'Immutable WORM backups and PITR snapshots yield only unrecoverable ciphertext once the per-subject DEK is shredded in KMS.',
          };
        case 'kafka-stream':
          return {
            store,
            label,
            erased: false,
            compliant: false,
            detail:
              'Encrypted payload bytes are shredded, but unencrypted Kafka partition keys, headers, and active compacted topic state persist without explicit tombstone emission.',
          };
        case 'rag-vector-db':
          return {
            store,
            label,
            erased: false,
            compliant: false,
            detail:
              'ANN vector embeddings and search text cannot stay envelope-encrypted during cosine retrieval, leaving residual chunks until explicitly purged by subject_id.',
          };
      }
    }

    // Strategy: 'tombstone-plus-kms'
    switch (store) {
      case 'oltp-postgres':
        return {
          store,
          label,
          erased: true,
          compliant: true,
          detail: input.hasAuditRetentionLaw
            ? 'Destroys per-subject PII DEK and tombstones profile metadata while keeping decoupled pseudonymized tax/AML financial ledger rows under separate statutory retention keys.'
            : 'Destroys per-subject DEK and scrubs OLTP profile metadata atomically with full DSAR audit receipt.',
        };
      case 'iceberg-lakehouse':
        return {
          store,
          label,
          erased: true,
          compliant: true,
          detail:
            'O(1) per-subject DEK destruction immediately shreds historical Parquet/Iceberg snapshots, paired with Iceberg row-level deletes and snapshot expiration for unencrypted metadata.',
        };
      case 'kafka-stream':
        return {
          store,
          label,
          erased: true,
          compliant: true,
          detail:
            'Destroys payload DEK and publishes null-value Kafka tombstone records on compacted topics so keys, headers, and downstream materialized views purge cleanly.',
        };
      case 'rag-vector-db':
        return {
          store,
          label,
          erased: true,
          compliant: true,
          detail:
            'Deletes all vector chunks matching subject_id ACL metadata across pgvector/Qdrant and invalidates tenant-scoped semantic LLM caches.',
        };
      case 'immutable-backups':
        return {
          store,
          label,
          erased: true,
          compliant: true,
          detail:
            'Per-subject DEK destruction renders every historical WORM backup cryptographically unreadable, preventing zombie PII resurrection on PITR restore.',
        };
    }
  });

  const residualLeakStores = outcomes
    .filter((outcome) => !outcome.compliant)
    .map((outcome) => outcome.store);
  const overallCompliant = outcomes.length > 0 && residualLeakStores.length === 0;

  let engineeringVerdict: string;
  if (outcomes.length === 0) {
    engineeringVerdict = 'Select at least one data store to simulate DSAR erasure coverage.';
  } else if (overallCompliant) {
    engineeringVerdict =
      input.strategy === 'tombstone-plus-kms'
        ? input.hasAuditRetentionLaw
          ? 'COMPLIANT: Per-subject KMS crypto-shredding + Kafka/Iceberg/RAG tombstoning achieves end-to-end erasure while preserving decoupled statutory tax/AML ledgers.'
          : 'COMPLIANT: Per-subject KMS crypto-shredding + Kafka/Iceberg/RAG tombstoning eliminates PII across mutable, streaming, vector, and immutable backup layers.'
        : 'COMPLIANT FOR SELECTED STORES: Per-subject DEK crypto-shredding renders all selected immutable/encrypted stores unrecoverable in O(1) time.';
  } else if (input.strategy === 'crypto-shredding-envelope') {
    engineeringVerdict = `PARTIAL COVERAGE: Crypto-shredding protects immutable lakehouse and backup snapshots, but residual metadata/embeddings remain in [${residualLeakStores.join(', ')}]. Upgrade to tombstone-plus-kms.`;
  } else {
    engineeringVerdict = `AUDIT FAILURE: Naive SQL DELETE leaves residual plaintext PII across [${residualLeakStores.join(', ')}], violating GDPR Art. 17 and Indonesia UU PDP / PP 33/2026 erasure mandates.`;
  }

  return {
    overallCompliant,
    residualLeakStores,
    outcomes,
    engineeringVerdict,
  };
}

export type PiiMatchKind = 'PAN' | 'ID_NIK' | 'ID_NPWP' | 'MY_MYKAD' | 'PHONE' | 'EMAIL';

export interface PiiScrubMatch {
  kind: PiiMatchKind;
  maskedToken: string;
  count: number;
}

export interface PiiScrubResult {
  redactedText: string;
  matches: PiiScrubMatch[];
  totalRedacted: number;
  warnings: string[];
}

function isValidLuhn(digits: string): boolean {
  if (!/^\d{13,19}$/.test(digits)) {
    return false;
  }
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let d = digits.charCodeAt(i) - 48;
    if (shouldDouble) {
      d *= 2;
      if (d > 9) {
        d -= 9;
      }
    }
    sum += d;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

// ISO/IEC 7812 payment card IIN prefixes (Visa, Mastercard, Amex, Discover, JCB, UnionPay)
const PAYMENT_CARD_IIN_RE =
  /^(?:4\d{12}(?:\d{3})?(?:\d{3})?|5[1-5]\d{14}|2(?:22[1-9]|2[3-9]\d|[3-6]\d{2}|7[01]\d|720)\d{12}|3[47]\d{13}|6(?:011|5\d{2}|4[4-9]\d)\d{12}|35(?:2[89]|[3-8]\d)\d{12}|62\d{14,17})$/;

function isValidIndonesianNik(digits: string): boolean {
  if (!/^\d{16}$/.test(digits)) {
    return false;
  }
  const province = Number(digits.slice(0, 2));
  // Valid Indonesian province codes fall in 11..96 (excluding unused 20)
  if (province < 11 || province > 96 || province === 20) {
    return false;
  }
  const rawDay = Number(digits.slice(6, 8));
  const day = rawDay > 40 ? rawDay - 40 : rawDay;
  const month = Number(digits.slice(8, 10));
  if (month < 1 || month > 12) {
    return false;
  }
  if (day < 1 || day > 31) {
    return false;
  }
  return true;
}

function isValidMyKadDigits(digits: string): boolean {
  if (!/^\d{12}$/.test(digits)) {
    return false;
  }
  const month = Number(digits.slice(2, 4));
  const day = Number(digits.slice(4, 6));
  const stateCode = Number(digits.slice(6, 8));
  if (month < 1 || month > 12) {
    return false;
  }
  const maxDayByMonth = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (day < 1 || day > maxDayByMonth[month - 1]) {
    return false;
  }
  if (stateCode < 1 || stateCode > 99) {
    return false;
  }
  return true;
}

export function scrubSeaAndGlobalPii(rawText: string): PiiScrubResult {
  const counts: Record<PiiMatchKind, number> = {
    PAN: 0,
    ID_NIK: 0,
    ID_NPWP: 0,
    MY_MYKAD: 0,
    PHONE: 0,
    EMAIL: 0,
  };

  let text = rawText;

  // 1. Luhn-validated payment PAN FIRST (before 16-digit Indonesian NIK)
  text = text.replace(
    /(?<![+\dA-Za-z._-])(\d(?:[ -]?\d){12,18})(?![\dA-Za-z._-])/g,
    (match) => {
      const digits = match.replace(/[ -]/g, '');
      if (PAYMENT_CARD_IIN_RE.test(digits) && isValidLuhn(digits)) {
        counts.PAN += 1;
        return '[REDACTED_PAN]';
      }
      return match;
    },
  );

  // 2. 16-digit Indonesian NIK (KTP)
  text = text.replace(
    /(?<![+\dA-Za-z._-])(\d{16})(?![\dA-Za-z._-])/g,
    (match) => {
      if (isValidIndonesianNik(match)) {
        counts.ID_NIK += 1;
        return '[REDACTED_ID_NIK]';
      }
      return match;
    },
  );

  // 3. Indonesian NPWP (XX.XXX.XXX.X-XXX.XXX)
  text = text.replace(
    /(?<![\dA-Za-z])(\d{2}\.\d{3}\.\d{3}\.\d-\d{3}\.\d{3})(?![\dA-Za-z])/g,
    () => {
      counts.ID_NPWP += 1;
      return '[REDACTED_ID_NPWP]';
    },
  );

  // 4. Malaysian MyKad (hyphenated YYMMDD-PB-#### or hyphenless 12 digits)
  text = text.replace(
    /(?<![+\dA-Za-z._-])(\d{6}-\d{2}-\d{4}|\d{12})(?![\dA-Za-z._-])/g,
    (match) => {
      const digits = match.replace(/-/g, '');
      // Avoid misclassifying unhyphenated Indonesian local mobile numbers starting with 08
      if (!match.includes('-') && digits.startsWith('08')) {
        return match;
      }
      if (isValidMyKadDigits(digits)) {
        counts.MY_MYKAD += 1;
        return '[REDACTED_MYKAD]';
      }
      return match;
    },
  );

  // 5. SEA & International phone numbers (+62, +60, +65, +1, local ID 08xx, local MY 01x, US XXX-XXX-XXXX)
  text = text.replace(
    /(?<![A-Za-z0-9._-])(\+\d{1,3}(?:[ -]?\(?\d{1,4}\)?){2,5}|08\d{2}(?:[ -]?\d{3,5}){2,3}|01\d(?:[ -]?\d{3,4}){2}|\(\d{3}\)[ -]?\d{3}[ -]?\d{4}|\d{3}-\d{3}-\d{4})(?![A-Za-z0-9._-])/g,
    (match) => {
      const digits = match.replace(/\D/g, '');
      if (digits.length >= 9 && digits.length <= 15) {
        counts.PHONE += 1;
        return '[REDACTED_PHONE]';
      }
      return match;
    },
  );

  // 6. Email addresses
  text = text.replace(
    /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
    () => {
      counts.EMAIL += 1;
      return '[REDACTED_EMAIL]';
    },
  );

  const orderedMeta: readonly { kind: PiiMatchKind; maskedToken: string }[] = [
    { kind: 'PAN', maskedToken: '[REDACTED_PAN]' },
    { kind: 'ID_NIK', maskedToken: '[REDACTED_ID_NIK]' },
    { kind: 'ID_NPWP', maskedToken: '[REDACTED_ID_NPWP]' },
    { kind: 'MY_MYKAD', maskedToken: '[REDACTED_MYKAD]' },
    { kind: 'PHONE', maskedToken: '[REDACTED_PHONE]' },
    { kind: 'EMAIL', maskedToken: '[REDACTED_EMAIL]' },
  ];

  const matches: PiiScrubMatch[] = [];
  let totalRedacted = 0;
  for (const meta of orderedMeta) {
    const count = counts[meta.kind];
    if (count > 0) {
      matches.push({ kind: meta.kind, maskedToken: meta.maskedToken, count });
      totalRedacted += count;
    }
  }

  const warnings: string[] = [];
  if (counts.PAN > 0) {
    warnings.push(
      'Payment PAN detected: PCI-DSS prohibits storing raw card PANs in application logs, analytics lakes, or LLM prompts.',
    );
  }
  if (counts.ID_NIK > 0 || counts.ID_NPWP > 0) {
    warnings.push(
      'Indonesian NIK/NPWP detected: enforce UU PDP (Law 27/2022) + PP 33/2026 ingress minimization and 72h breach monitoring.',
    );
  }
  if (counts.MY_MYKAD > 0) {
    warnings.push(
      'Malaysian MyKad detected: redact prior to logging, RAG indexing, or cross-border transfer under Malaysia PDPA Amendment 2024.',
    );
  }
  if (totalRedacted > 0) {
    warnings.push(
      'Scrub PII at API ingress BEFORE computing embeddings, writing Kafka events, or shipping LLM traces.',
    );
  }

  return {
    redactedText: text,
    matches,
    totalRedacted,
    warnings,
  };
}
