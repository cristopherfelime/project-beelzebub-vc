import { useMemo, useState } from 'react';
import {
  computeBayesFraudMetrics,
  computeExperimentDesignPlan,
  computeVectorRetrievalMetrics,
  runGradientDescentDemo,
  runSamplingInferenceDemo,
  simulateSeededBinomialHistogram,
} from '../engines/mathPractice';
import type { SupplementalVisualKind } from '../curriculum/supplementalLessons';

export function MathPracticeVisual({
  kind,
}: {
  kind: Exclude<SupplementalVisualKind, 'analytics-reconciliation'>;
}) {
  // 1. Vectors
  const [angleDeg, setAngleDeg] = useState<number>(35);
  const [scaleB, setScaleB] = useState<number>(2);
  const [mrlTruncate, setMrlTruncate] = useState<boolean>(false);

  // 2. Probability
  const [prevalence, setPrevalence] = useState<number>(0.25);
  const [sampleSize, setSampleSize] = useState<number>(20);
  const [probSeed, setProbSeed] = useState<number>(42);

  // 3. Conditional
  const [baseRatePct, setBaseRatePct] = useState<number>(1.0);
  const [sensitivityPct, setSensitivityPct] = useState<number>(90);
  const [specificityPct, setSpecificityPct] = useState<number>(95);

  // 4. Gradients
  const [stepSize, setStepSize] = useState<number>(0.35);
  const [curvature, setCurvature] = useState<number>(2);

  // 5. Sampling
  const [trueEffect, setTrueEffect] = useState<number>(0);
  const [bootN, setBootN] = useState<number>(60);
  const [metricsCount, setMetricsCount] = useState<number>(5);

  // 6. Experiments
  const [mde, setMde] = useState<number>(0.02);
  const [treatSplit, setTreatSplit] = useState<number>(0.5);
  const [peeks, setPeeks] = useState<number>(1);

  const vecMetrics = useMemo(() => {
    const rad = (angleDeg * Math.PI) / 180;
    const vecA = [1, 0, 0.4, 0.3];
    const vecB = [Math.cos(rad) * scaleB, Math.sin(rad) * scaleB, 0.2 * scaleB, -0.1 * scaleB];
    return computeVectorRetrievalMetrics(vecA, vecB, mrlTruncate ? 2 : undefined);
  }, [angleDeg, scaleB, mrlTruncate]);

  const hist = useMemo(
    () => simulateSeededBinomialHistogram(prevalence, sampleSize, 250, probSeed),
    [prevalence, sampleSize, probSeed],
  );

  const bayes = useMemo(
    () => computeBayesFraudMetrics(baseRatePct / 100, sensitivityPct / 100, specificityPct / 100, 10_000),
    [baseRatePct, sensitivityPct, specificityPct],
  );

  const grad = useMemo(
    () => runGradientDescentDemo(stepSize, 4, 12, curvature),
    [stepSize, curvature],
  );

  const sampling = useMemo(
    () => runSamplingInferenceDemo(trueEffect, 1, bootN, 250, 77, metricsCount),
    [trueEffect, bootN, metricsCount],
  );

  const expPlan = useMemo(
    () =>
      computeExperimentDesignPlan({
        effectSize: mde,
        stdDev: 0.2,
        alpha: 0.05,
        power: 0.8,
        allocationRatioTreatment: treatSplit,
        peeksPlanned: peeks,
      }),
    [mde, treatSplit, peeks],
  );

  if (kind === 'math-vectors') {
    const rad = (angleDeg * Math.PI) / 180;
    const xB = 110 + Math.cos(rad) * Math.min(85, 35 * scaleB);
    const yB = 110 - Math.sin(rad) * Math.min(85, 35 * scaleB);
    return (
      <div className="panel stack">
        <div className="panel-header">
          <strong>Interactive Vector &amp; Cosine Retrieval Lab</strong>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setAngleDeg(35);
              setScaleB(2);
              setMrlTruncate(false);
            }}
          >
            Reset
          </button>
        </div>
        <div className="row-wrap">
          <label style={{ fontSize: 12.5 }}>
            Angle (deg):{' '}
            <input
              type="number"
              className="input mono"
              style={{ width: 84 }}
              min={0}
              max={180}
              value={angleDeg}
              onChange={(e) => setAngleDeg(Math.max(0, Math.min(180, Number(e.target.value) || 0)))}
            />
          </label>
          <label style={{ fontSize: 12.5 }}>
            Document Magnitude Scale:{' '}
            <input
              type="number"
              className="input mono"
              style={{ width: 84 }}
              min={0}
              max={5}
              step={0.5}
              value={scaleB}
              onChange={(e) => setScaleB(Math.max(0, Math.min(5, Number(e.target.value) || 0)))}
            />
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
            <input
              type="checkbox"
              checked={mrlTruncate}
              onChange={(e) => setMrlTruncate(e.target.checked)}
            />
            <span>Simulate MRL 4d -&gt; 2d truncation</span>
          </label>
        </div>
        <div className="grid-2" style={{ alignItems: 'center' }}>
          <svg
            viewBox="0 0 220 220"
            width="220"
            height="220"
            role="img"
            aria-label={`Query vector A and document vector B at ${angleDeg} degrees`}
            style={{ background: 'var(--bg-code)', borderRadius: 8 }}
          >
            <line x1="20" y1="110" x2="200" y2="110" stroke="var(--border)" />
            <line x1="110" y1="20" x2="110" y2="200" stroke="var(--border)" />
            <line x1="110" y1="110" x2="180" y2="110" stroke="var(--accent)" strokeWidth="3" />
            <line x1="110" y1="110" x2={xB} y2={yB} stroke="var(--ok)" strokeWidth="3" />
            <text x="182" y="106" fill="var(--text-primary)" fontSize="11">A (query)</text>
            <text x={Math.min(185, Math.max(24, xB + 4))} y={Math.max(20, yB - 4)} fill="var(--ok-text)" fontSize="11">B (doc)</text>
          </svg>
          <div className="stack" aria-live="polite" style={{ gap: 6, fontSize: 13 }}>
            <div>Dot Product (A . B): <strong className="mono">{vecMetrics.dotProduct.toFixed(4)}</strong></div>
            <div>||A||_2 = <code className="mono">{vecMetrics.normA.toFixed(3)}</code> · ||B||_2 = <code className="mono">{vecMetrics.normB.toFixed(3)}</code></div>
            <div>Cosine Similarity: <strong className="mono">{vecMetrics.cosineSimilarity === null ? 'undefined (zero norm)' : vecMetrics.cosineSimilarity.toFixed(4)}</strong> ({vecMetrics.classification})</div>
            {vecMetrics.truncatedDim !== undefined && (
              <div className="callout callout-warn" style={{ margin: 0, fontSize: 12 }}>
                2d Truncated Raw Dot = <code className="mono">{vecMetrics.truncatedRawDot?.toFixed(4)}</code> vs
                Re-normalized Cosine = <code className="mono">{vecMetrics.truncatedCosine === null ? 'null' : vecMetrics.truncatedCosine?.toFixed(4)}</code>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (kind === 'math-probability') {
    const maxProb = Math.max(0.01, ...hist.bins.map((b) => b.probability));
    return (
      <div className="panel stack">
        <div className="panel-header">
          <strong>Seeded Binomial Event Histogram (250 Trials)</strong>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setPrevalence(0.25);
              setSampleSize(20);
              setProbSeed(42);
            }}
          >
            Reset
          </button>
        </div>
        <div className="row-wrap">
          <label style={{ fontSize: 12.5 }}>
            Prevalence p (0-1):{' '}
            <input
              type="number"
              className="input mono"
              style={{ width: 84 }}
              min={0}
              max={1}
              step={0.05}
              value={prevalence}
              onChange={(e) => setPrevalence(Math.max(0, Math.min(1, Number(e.target.value) || 0)))}
            />
          </label>
          <label style={{ fontSize: 12.5 }}>
            Sample size n:{' '}
            <input
              type="number"
              className="input mono"
              style={{ width: 84 }}
              min={5}
              max={100}
              step={5}
              value={sampleSize}
              onChange={(e) => setSampleSize(Math.max(5, Math.min(100, Number(e.target.value) || 5)))}
            />
          </label>
          <label style={{ fontSize: 12.5 }}>
            Seed:{' '}
            <input
              type="number"
              className="input mono"
              style={{ width: 84 }}
              min={1}
              value={probSeed}
              onChange={(e) => setProbSeed(Math.max(1, Number(e.target.value) || 1))}
            />
          </label>
        </div>
        <div className="row-wrap" aria-live="polite" style={{ fontSize: 13 }}>
          <span className="badge mono">E[X] = {hist.expectedValue.toFixed(2)}</span>
          <span className="badge mono">Empirical Mean = {hist.empiricalMean.toFixed(2)}</span>
          <span className="badge mono">SD = {hist.theoreticalStd.toFixed(2)} (emp {hist.empiricalStd.toFixed(2)})</span>
          <span className="badge badge-ok mono">Sum P = {hist.probabilitySum.toFixed(3)}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4, height: 110, paddingTop: 10 }} aria-label="Event count histogram">
          {hist.bins.map((bin) => (
            <div key={bin.count} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
              <div
                title={`count=${bin.count}: ${(bin.probability * 100).toFixed(1)}%`}
                style={{
                  width: '100%',
                  height: `${Math.max(4, Math.round((bin.probability / maxProb) * 84))}px`,
                  background: 'var(--accent)',
                  borderRadius: '3px 3px 0 0',
                }}
              />
              <span className="mono" style={{ fontSize: 10 }}>{bin.count}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (kind === 'math-conditional') {
    return (
      <div className="panel stack">
        <div className="panel-header">
          <strong>Bayes Fraud Base-Rate Explorer (N = 10,000 Transactions)</strong>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setBaseRatePct(1.0);
              setSensitivityPct(90);
              setSpecificityPct(95);
            }}
          >
            Reset
          </button>
        </div>
        <div className="row-wrap">
          <label style={{ fontSize: 12.5 }}>
            Fraud Base Rate (%):{' '}
            <input
              type="number"
              className="input mono"
              style={{ width: 84 }}
              min={0}
              max={50}
              step={0.5}
              value={baseRatePct}
              onChange={(e) => setBaseRatePct(Math.max(0, Math.min(50, Number(e.target.value) || 0)))}
            />
          </label>
          <label style={{ fontSize: 12.5 }}>
            Sensitivity (%):{' '}
            <input
              type="number"
              className="input mono"
              style={{ width: 84 }}
              min={0}
              max={100}
              step={1}
              value={sensitivityPct}
              onChange={(e) => setSensitivityPct(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
            />
          </label>
          <label style={{ fontSize: 12.5 }}>
            Specificity (%):{' '}
            <input
              type="number"
              className="input mono"
              style={{ width: 84 }}
              min={0}
              max={100}
              step={1}
              value={specificityPct}
              onChange={(e) => setSpecificityPct(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
            />
          </label>
        </div>
        <div className="metric-grid" aria-live="polite">
          <div className="metric-card">
            <span className="metric-label">True Positives (TP)</span>
            <strong className="metric-value mono">{bayes.tp.toFixed(1)}</strong>
          </div>
          <div className="metric-card">
            <span className="metric-label">False Positives (FP)</span>
            <strong className="metric-value mono">{bayes.fp.toFixed(1)}</strong>
          </div>
          <div className="metric-card">
            <span className="metric-label">Posterior P(Fraud | Alert)</span>
            <strong className="metric-value mono">
              {bayes.posteriorFraudGivenAlert === null
                ? 'N/A (0 alerts)'
                : `${(bayes.posteriorFraudGivenAlert * 100).toFixed(1)}%`}
            </strong>
          </div>
          <div className="metric-card">
            <span className="metric-label">False Alarm Share</span>
            <strong className="metric-value mono">
              {bayes.falseDiscoveryRate === null
                ? 'N/A (0 alerts)'
                : `${(bayes.falseDiscoveryRate * 100).toFixed(1)}%`}
            </strong>
          </div>
        </div>
      </div>
    );
  }

  if (kind === 'math-gradients') {
    return (
      <div className="panel stack">
        <div className="panel-header">
          <strong>Gradient Descent Overshoot &amp; Finite-Difference Checker</strong>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setStepSize(0.35);
              setCurvature(2);
            }}
          >
            Reset
          </button>
        </div>
        <div className="row-wrap">
          <label style={{ fontSize: 12.5 }}>
            Step Size eta:{' '}
            <input
              type="number"
              className="input mono"
              style={{ width: 90 }}
              min={0.05}
              max={2.0}
              step={0.05}
              value={stepSize}
              onChange={(e) => setStepSize(Math.max(0.05, Math.min(2.0, Number(e.target.value) || 0.05)))}
            />
          </label>
          <label style={{ fontSize: 12.5 }}>
            Curvature k:{' '}
            <input
              type="number"
              className="input mono"
              style={{ width: 84 }}
              min={0.5}
              max={8}
              step={0.5}
              value={curvature}
              onChange={(e) => setCurvature(Math.max(0.5, Math.min(8, Number(e.target.value) || 1)))}
            />
          </label>
        </div>
        <div className="row-wrap" aria-live="polite">
          <span className={`badge ${grad.regime === 'diverged' ? 'badge-err' : 'badge-ok'}`}>
            Regime: {grad.regime}
          </span>
          <span className="badge mono">Critical eta = 2/k = {grad.criticalStepSize.toFixed(3)}</span>
          <span className="badge mono">Max |analytic - finite_diff| = {grad.maxFiniteDiffError.toExponential(2)}</span>
        </div>
        <div className="table-scroll">
          <table className="table">
            <thead>
              <tr>
                <th>Step</th>
                <th>x</th>
                <th>Loss L(x)</th>
                <th>Analytic Grad</th>
                <th>Finite-Diff Grad</th>
              </tr>
            </thead>
            <tbody>
              {grad.trajectory.slice(0, 7).map((pt) => (
                <tr key={pt.step}>
                  <td className="mono">{pt.step}</td>
                  <td className="mono">{pt.x.toFixed(3)}</td>
                  <td className="mono">{pt.loss.toFixed(3)}</td>
                  <td className="mono">{pt.analyticGrad.toFixed(3)}</td>
                  <td className="mono">{pt.finiteDiffGrad.toFixed(3)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (kind === 'math-sampling') {
    return (
      <div className="panel stack">
        <div className="panel-header">
          <strong>Bootstrap CI &amp; Multiple-Testing Explorer (Seed = 77)</strong>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setTrueEffect(0);
              setBootN(60);
              setMetricsCount(5);
            }}
          >
            Reset
          </button>
        </div>
        <div className="row-wrap">
          <label style={{ fontSize: 12.5 }}>
            True Effect:{' '}
            <input
              type="number"
              className="input mono"
              style={{ width: 84 }}
              min={-2}
              max={2}
              step={0.1}
              value={trueEffect}
              onChange={(e) => setTrueEffect(Number(e.target.value) || 0)}
            />
          </label>
          <label style={{ fontSize: 12.5 }}>
            Sample n:{' '}
            <input
              type="number"
              className="input mono"
              style={{ width: 84 }}
              min={15}
              max={400}
              step={15}
              value={bootN}
              onChange={(e) => setBootN(Math.max(15, Math.min(400, Number(e.target.value) || 15)))}
            />
          </label>
          <label style={{ fontSize: 12.5 }}>
            Metrics Tested m:{' '}
            <input
              type="number"
              className="input mono"
              style={{ width: 84 }}
              min={1}
              max={30}
              value={metricsCount}
              onChange={(e) => setMetricsCount(Math.max(1, Math.min(30, Number(e.target.value) || 1)))}
            />
          </label>
        </div>
        <div className="metric-grid" aria-live="polite">
          <div className="metric-card">
            <span className="metric-label">Sample Mean</span>
            <strong className="metric-value mono">{sampling.sampleMean.toFixed(3)}</strong>
          </div>
          <div className="metric-card">
            <span className="metric-label">95% Bootstrap CI</span>
            <strong className="metric-value mono">
              [{sampling.ciLow95.toFixed(3)}, {sampling.ciHigh95.toFixed(3)}]
            </strong>
          </div>
          <div className="metric-card">
            <span className="metric-label">Bonferroni alpha</span>
            <strong className="metric-value mono">{sampling.bonferroniAlpha.toFixed(4)}</strong>
          </div>
          <div className="metric-card">
            <span className="metric-label">Uncorrected FWER</span>
            <strong className="metric-value mono">
              {(sampling.familyWiseErrorAtUncorrectedAlpha * 100).toFixed(1)}%
            </strong>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="panel stack">
      <div className="panel-header">
        <strong>Experiment Power, Allocation &amp; Stopping-Rule Planner</strong>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => {
            setMde(0.02);
            setTreatSplit(0.5);
            setPeeks(1);
          }}
        >
          Reset
        </button>
      </div>
      <div className="row-wrap">
        <label style={{ fontSize: 12.5 }}>
          Min Detectable Effect (delta):{' '}
          <input
            type="number"
            className="input mono"
            style={{ width: 84 }}
            min={0.005}
            max={0.2}
            step={0.005}
            value={mde}
            onChange={(e) => setMde(Math.max(0.005, Math.min(0.2, Number(e.target.value) || 0.01)))}
          />
        </label>
        <label style={{ fontSize: 12.5 }}>
          Treatment Share (r):{' '}
          <input
            type="number"
            className="input mono"
            style={{ width: 84 }}
            min={0.1}
            max={0.9}
            step={0.05}
            value={treatSplit}
            onChange={(e) => setTreatSplit(Math.max(0.1, Math.min(0.9, Number(e.target.value) || 0.5)))}
          />
        </label>
        <label style={{ fontSize: 12.5 }}>
          Planned Peeks:{' '}
          <input
            type="number"
            className="input mono"
            style={{ width: 84 }}
            min={1}
            max={20}
            value={peeks}
            onChange={(e) => setPeeks(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
          />
        </label>
      </div>
      <div className="metric-grid" aria-live="polite">
        <div className="metric-card">
          <span className="metric-label">Required Total N (80% Power)</span>
          <strong className="metric-value mono">{expPlan.requiredTotalN.toLocaleString('en-US')}</strong>
        </div>
        <div className="metric-card">
          <span className="metric-label">Control / Treatment Split</span>
          <strong className="metric-value mono">
            {expPlan.requiredControlN.toLocaleString('en-US')} / {expPlan.requiredTreatmentN.toLocaleString('en-US')}
          </strong>
        </div>
        <div className="metric-card">
          <span className="metric-label">Imbalance Penalty</span>
          <strong className="metric-value mono">+{expPlan.imbalancePenaltyPct}%</strong>
        </div>
      </div>
      {expPlan.imbalanceWarning && (
        <div className="callout callout-warn">
          <strong>Allocation Imbalance Warning:</strong> A {Math.round(treatSplit * 100)}/
          {Math.round((1 - treatSplit) * 100)} split inflates total sample size by +{expPlan.imbalancePenaltyPct}% compared to 50/50.
        </div>
      )}
      <div className={`callout ${peeks > 1 ? 'callout-warn' : ''}`}>{expPlan.peekingWarning}</div>
    </div>
  );
}
