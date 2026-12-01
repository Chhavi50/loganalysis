import React from 'react';
import type { Incident } from '../../types';
import { IncidentListPanel } from '../IncidentListPanel';

interface IncidentsPageProps {
  incidents: Incident[];
  onSelectIncident: (incident: Incident) => void;
  investigatingId: string | null;
  currentUserId?: string;
}

export const IncidentsPage: React.FC<IncidentsPageProps> = ({
  incidents,
  onSelectIncident,
  investigatingId,
  currentUserId,
}) => {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-lg font-bold text-white tracking-tight">Incident Management</h1>
        <p className="text-xs text-slate-400">
          Investigate clustered anomalies with the six-agent pipeline, assign owners, collaborate via comments, and export reports.
        </p>
      </div>

      <IncidentListPanel
        incidents={incidents}
        onSelectIncident={onSelectIncident}
        investigatingId={investigatingId}
        currentUserId={currentUserId}
      />
    </div>
  );
};
