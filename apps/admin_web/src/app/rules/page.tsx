'use client';

import React from 'react';
import { AdminShell } from '../../components/layout/AdminShell';
import { RulesGovernanceConsole } from '../../components/governance/RulesGovernanceConsole';

export default function RulesPage() {
  return (
    <AdminShell
      activeTab="rules"
      onTabChange={(tab) => {
        if (tab !== 'rules') {
          window.location.href = tab === 'overview' ? '/' : `/?tab=${tab}`;
        }
      }}
    >
      <RulesGovernanceConsole />
    </AdminShell>
  );
}
