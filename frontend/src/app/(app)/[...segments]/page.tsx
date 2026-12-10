const labels: Record<string, string> = {
  dashboard: 'Dashboard', tasks: 'Tasks', 'field-activity': 'Field Activity', trash: 'Trash',
  leads: 'Leads', industrial: 'Industrial Leads', retail: 'Retail Business Leads', teaas: 'TEaaS Leads', new: 'New Lead',
  admin: 'Administration', 'priority-parameters': 'Priority Parameters', masters: 'Admin Masters', offices: 'Offices',
  'reporting-timings': 'Reporting Timings', settings: 'Settings', 'system-activity': 'System Activity',
};

export default async function ModulePage({ params }: { params: Promise<{ segments: string[] }> }) {
  const { segments } = await params;
  const title = labels[segments.at(-1) ?? ''] ?? 'Grid V2';
  return <div className="page-content">
    <header className="page-header"><div><p className="eyebrow">CLEAR ENERGY · GRID V2</p><h1>{title}</h1><p className="page-subtitle">Phase 1 workspace</p></div></header>
    <section className="content-card"><p className="empty-state">This screen is not connected to persisted workflows yet. It will show live Grid data when its Phase 1 feature is implemented.</p></section>
  </div>;
}
