'use client';

import { ScoringConfigurationEditor } from '@/components/scoring-configuration-editor';

export default function TeaasScoringPage() {
  return <div className="page-content"><header className="page-header"><div><p className="eyebrow">ADMINISTRATION</p><h1>TEaaS Scoring Parameters</h1><p className="page-subtitle">Configure the confirmed TEaaS rubric and recalculate active TEaaS leads.</p></div></header><ScoringConfigurationEditor leadType="TEAAS" /></div>;
}
