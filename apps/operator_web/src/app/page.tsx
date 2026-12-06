'use client';

import React, { useState } from 'react';
import { OperatorShell, OperatorNavTab } from '../components/layout/OperatorShell';
import { OverviewTab } from '../components/dashboard/OverviewTab';
import { OperationsConsole } from '../components/operations/OperationsConsole';
import { AssignmentsTab } from '../components/assignments/AssignmentsTab';
import { AvailabilityTab } from '../components/availability/AvailabilityTab';
import { OperatorReputationTab } from '../components/reputation/OperatorReputationTab';
import { ToastProvider } from '../components/common/ToastProvider';

export default function OperatorPage() {
  const [activeTab, setActiveTab] = useState<OperatorNavTab>('dashboard');

  return (
    <ToastProvider>
      <OperatorShell activeTab={activeTab} onTabChange={setActiveTab}>
        {(currentTab) => (
          <div key={currentTab} className="tab-content-enter">
            {(() => {
              switch (currentTab) {
                case 'operations':
                  return <OperationsConsole />;
                case 'assignments':
                  return <AssignmentsTab onOpenShift={() => setActiveTab('operations')} />;
                case 'availability':
                  return <AvailabilityTab />;
                case 'reputation':
                  return <OperatorReputationTab />;
                case 'dashboard':
                default:
                  return (
                    <OverviewTab
                      onOpenOperations={() => setActiveTab('operations')}
                    />
                  );
              }
            })()}
          </div>
        )}
      </OperatorShell>
    </ToastProvider>
  );
}

