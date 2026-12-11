import { Fragment, useMemo, useState } from 'react';
import {
  parseMathExpression,
  substituteMathAst,
  type MathEquationSpec,
  type MathNode,
  type MathVarBinding,
} from '../engines/mathAstEngine';

export type EquationDisplayMode = 'symbolic' | 'live' | 'both';

function renderSymbolStemAndSub(raw: string) {
  const idx = raw.indexOf('_');
  if (idx > 0 && idx < raw.length - 1) {
    return (
      <>
        <span>{raw.slice(0, idx)}</span>
        <sub className="math-sub">{raw.slice(idx + 1).replace(/_/g, ' ')}</sub>
      </>
    );
  }
  return <span>{raw}</span>;
}

function MathAstNodeView({
  node,
  activeVarKey,
  onSelectVar,
  onHoverVar,
}: {
  node: MathNode;
  activeVarKey?: string | null;
  onSelectVar?: (varKey: string) => void;
  onHoverVar?: (varKey: string | null) => void;
}) {
  switch (node.kind) {
    case 'rows':
      return (
        <div className="math-rows">
          {node.rows.map((row, idx) => (
            <div key={idx} className="math-row">
              <MathAstNodeView
                node={row}
                activeVarKey={activeVarKey}
                onSelectVar={onSelectVar}
                onHoverVar={onHoverVar}
              />
            </div>
          ))}
        </div>
      );

    case 'clauses':
      return (
        <div className="math-clauses">
          {node.clauses.map((clause, idx) => (
            <Fragment key={idx}>
              {idx > 0 && (
                <span className="math-clause-sep" aria-hidden="true">
                  |
                </span>
              )}
              <span className="math-clause">
                <MathAstNodeView
                  node={clause}
                  activeVarKey={activeVarKey}
                  onSelectVar={onSelectVar}
                  onHoverVar={onHoverVar}
                />
              </span>
            </Fragment>
          ))}
        </div>
      );

    case 'seq':
      return (
        <span className="math-seq">
          {node.items.map((item, idx) => (
            <MathAstNodeView
              key={idx}
              node={item}
              activeVarKey={activeVarKey}
              onSelectVar={onSelectVar}
              onHoverVar={onHoverVar}
            />
          ))}
        </span>
      );

    case 'frac':
      return (
        <span className="math-frac" role="math" aria-label="fraction">
          <span className="math-frac-num">
            <MathAstNodeView
              node={node.num}
              activeVarKey={activeVarKey}
              onSelectVar={onSelectVar}
              onHoverVar={onHoverVar}
            />
          </span>
          <span className="math-frac-bar" aria-hidden="true" />
          <span className="math-frac-den">
            <MathAstNodeView
              node={node.den}
              activeVarKey={activeVarKey}
              onSelectVar={onSelectVar}
              onHoverVar={onHoverVar}
            />
          </span>
        </span>
      );

    case 'sup':
      return (
        <span className="math-script-wrap">
          <MathAstNodeView
            node={node.base}
            activeVarKey={activeVarKey}
            onSelectVar={onSelectVar}
            onHoverVar={onHoverVar}
          />
          <sup className="math-sup">
            <MathAstNodeView
              node={node.exp}
              activeVarKey={activeVarKey}
              onSelectVar={onSelectVar}
              onHoverVar={onHoverVar}
            />
          </sup>
        </span>
      );

    case 'sub':
      return (
        <span className="math-script-wrap">
          <MathAstNodeView
            node={node.base}
            activeVarKey={activeVarKey}
            onSelectVar={onSelectVar}
            onHoverVar={onHoverVar}
          />
          <sub className="math-sub">
            <MathAstNodeView
              node={node.sub}
              activeVarKey={activeVarKey}
              onSelectVar={onSelectVar}
              onHoverVar={onHoverVar}
            />
          </sub>
        </span>
      );

    case 'group':
      return (
        <span className="math-group">
          <span className="math-paren">{node.open}</span>
          <MathAstNodeView
            node={node.inner}
            activeVarKey={activeVarKey}
            onSelectVar={onSelectVar}
            onHoverVar={onHoverVar}
          />
          <span className="math-paren">{node.close}</span>
        </span>
      );

    case 'op': {
      const compactOp = node.value === ',' || node.value === ':';
      return (
        <span className={`math-op ${compactOp ? 'compact' : ''}`}>{node.value}</span>
      );
    }

    case 'fn':
      return <span className="math-fn">{node.name}</span>;

    case 'var': {
      const isHighlighted = Boolean(node.key && activeVarKey && node.key === activeVarKey);
      const titleText = node.label
        ? `${node.label}${node.unit ? ` (${node.unit})` : ''}`
        : undefined;

      if (node.key && (onSelectVar || onHoverVar)) {
        return (
          <button
            type="button"
            className={`math-var interactive ${isHighlighted ? 'active' : ''}`}
            title={titleText}
            aria-label={titleText ?? node.symbol}
            onClick={() => onSelectVar?.(node.key!)}
            onMouseEnter={() => onHoverVar?.(node.key!)}
            onMouseLeave={() => onHoverVar?.(null)}
            onFocus={() => onHoverVar?.(node.key!)}
            onBlur={() => onHoverVar?.(null)}
          >
            {renderSymbolStemAndSub(node.symbol)}
          </button>
        );
      }

      return (
        <span
          className={`math-var ${isHighlighted ? 'active' : ''}`}
          title={titleText}
        >
          {renderSymbolStemAndSub(node.symbol)}
        </span>
      );
    }

    case 'num': {
      if (node.substitutedFrom) {
        const meta = node.substitutedFrom;
        const isHighlighted = Boolean(activeVarKey && meta.key === activeVarKey);
        const titleText = meta.label
          ? `${meta.label} = ${node.value}${meta.unit ? ` ${meta.unit}` : ''}`
          : `${meta.symbol} = ${node.value}`;

        return (
          <button
            type="button"
            className={`math-sub-val ${isHighlighted ? 'active' : ''}`}
            title={titleText}
            aria-label={titleText}
            onClick={() => onSelectVar?.(meta.key)}
            onMouseEnter={() => onHoverVar?.(meta.key)}
            onMouseLeave={() => onHoverVar?.(null)}
            onFocus={() => onHoverVar?.(meta.key)}
            onBlur={() => onHoverVar?.(null)}
          >
            <span className="tabular-num">{node.value}</span>
            {meta.unit && <span className="math-unit">{meta.unit}</span>}
          </button>
        );
      }
      return <span className="math-num">{node.value}</span>;
    }

    case 'text':
      return <span className="math-text">{node.value}</span>;
  }
}

export function MathExpression({
  expression,
  spec,
  bindings,
  activeVarKey,
  onSelectVar,
  onHoverVar,
}: {
  expression: string;
  spec?: MathEquationSpec;
  bindings?: Record<string, MathVarBinding>;
  activeVarKey?: string | null;
  onSelectVar?: (varKey: string) => void;
  onHoverVar?: (varKey: string | null) => void;
}) {
  const ast = useMemo(() => {
    const parsed = parseMathExpression(expression, spec?.variables);
    return bindings ? substituteMathAst(parsed, bindings) : parsed;
  }, [expression, spec, bindings]);

  return (
    <div className="math-expr">
      <MathAstNodeView
        node={ast}
        activeVarKey={activeVarKey}
        onSelectVar={onSelectVar}
        onHoverVar={onHoverVar}
      />
    </div>
  );
}

export function LiveEquationRibbon({
  spec,
  bindings,
  resultLabel,
  activeVarKey,
  onHoverVar,
  onSelectVar,
}: {
  spec: MathEquationSpec;
  bindings: Record<string, MathVarBinding>;
  resultLabel: string;
  activeVarKey?: string | null;
  onHoverVar?: (varKey: string | null) => void;
  onSelectVar?: (varKey: string) => void;
}) {
  const [mode, setMode] = useState<EquationDisplayMode>('live');
  const [baseline, setBaseline] = useState<string>();
  const variable = activeVarKey ? spec.variables[activeVarKey] : undefined;

  return (
    <div className="math-ribbon" role="region" aria-label="Live Formula Equation Ribbon">
      <div className="math-ribbon-top">
        <div className="math-comparison">
          <output><strong>Now</strong> {resultLabel}</output>
          {baseline && <span><strong>Saved</strong> {baseline}</span>}
        </div>
        <div className="math-ribbon-actions">
          <button className="btn btn-secondary btn-sm" onClick={() => setBaseline(baseline ? undefined : resultLabel)}>
            {baseline ? 'Clear comparison' : 'Save for comparison'}
          </button>
          <div className="math-mode-switch" role="group" aria-label="Equation display mode">
            {(
              [
                { id: 'symbolic', label: 'Formula' },
                { id: 'live', label: 'Live' },
                { id: 'both', label: 'Both' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`pill ${mode === opt.id ? 'active' : ''}`}
                aria-pressed={mode === opt.id}
                onClick={() => setMode(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {(mode === 'symbolic' || mode === 'both') && (
        <div className="math-ribbon-line">
          <span className="math-line-tag">Formula</span>
          <MathExpression
            expression={spec.expression}
            spec={spec}
            activeVarKey={activeVarKey}
            onHoverVar={onHoverVar}
            onSelectVar={onSelectVar}
          />
        </div>
      )}

      {(mode === 'live' || mode === 'both') && (
        <div className="math-ribbon-line live">
          <span className="math-line-tag">Live</span>
          <MathExpression
            expression={spec.expression}
            spec={spec}
            bindings={bindings}
            activeVarKey={activeVarKey}
            onHoverVar={onHoverVar}
            onSelectVar={onSelectVar}
          />
        </div>
      )}
      <div className="math-caption">
        {variable && activeVarKey ? <>{variable.label} · {bindings[activeVarKey]?.display ?? bindings[activeVarKey]?.value} {variable.unit}</>
          : 'Select a variable to see its meaning. Save a result to compare it with your next change.'}
      </div>
    </div>
  );
}
