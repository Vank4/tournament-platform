'use client';

import React, { useState, useEffect } from 'react';
import { AdminShell, AdminTab } from '../components/layout/AdminShell';
import { AdminOverview } from '../components/dashboard/AdminOverview';
import { CompetitionConsole } from '../components/competition/CompetitionConsole';
import { InstanceApprovalConsole } from '../components/instances/InstanceApprovalConsole';
import { ModerationConsole } from '../components/moderation/ModerationConsole';
import { ExceptionsCorrectionsConsole } from '../components/exceptions/ExceptionsCorrectionsConsole';
import { FinanceLedgerConsole } from '../components/finance/FinanceLedgerConsole';
import { SeasonEventConsole } from '../components/engagement/SeasonEventConsole';
import { ComplianceConsole } from '../components/compliance/ComplianceConsole';
import { OperatorTrustConsole } from '../components/operators/OperatorTrustConsole';
import { RulesGovernanceConsole } from '../components/governance/RulesGovernanceConsole';
import { AccountsTeamsConsole } from '../components/accounts/AccountsTeamsConsole';
import { CommsSupportConsole } from '../components/comms/CommsSupportConsole';
import { PageMetricAnimator } from '../components/common/CountUpNumber';

export default function AdminWebPage() {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');

  // Disable automatic browser scroll restoration so page always starts cleanly at top
  useEffect(() => {
    if (typeof window !== 'undefined' && 'scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
  }, []);

  // Synchronize tab state with URL query parameters (?tab=...) on mount & browser navigation
  useEffect(() => {
    const syncTabFromUrl = () => {
      const params = new URLSearchParams(window.location.search);
      const tab = params.get('tab') as AdminTab;
      if (
        tab &&
        [
          'overview',
          'accounts',
          'competition',
          'instances',
          'moderation',
          'exceptions',
          'operators',
          'finance',
          'engagement',
          'comms',
          'compliance',
          'rules',
          'profile',
          'settings',
        ].includes(tab)
      ) {
        setActiveTab(tab);
      } else {
        setActiveTab('overview');
      }
    };

    syncTabFromUrl();
    window.addEventListener('popstate', syncTabFromUrl);
    return () => window.removeEventListener('popstate', syncTabFromUrl);
  }, []);

  // Always reset scroll to top when activeTab changes
  useEffect(() => {
    const body = document.querySelector('.admin-body');
    if (body) {
      body.scrollTop = 0;
    }
  }, [activeTab]);

  const handleTabChange = (tab: AdminTab, subTab?: string, focusId?: string) => {
    setActiveTab(tab);
    if (typeof window !== 'undefined') {
      let newUrl = '/';
      if (tab !== 'overview') {
        const params = new URLSearchParams();
        params.set('tab', tab);
        if (subTab) params.set('sub', subTab);
        if (focusId) params.set('focus', focusId);
        newUrl = `/?${params.toString()}`;
      }
      window.history.pushState(null, '', newUrl);
      window.dispatchEvent(
        new CustomEvent('tvp:deeplink', {
          detail: { tab, subTab: subTab ?? null, focusId: focusId ?? null },
        })
      );
      const body = document.querySelector('.admin-body');
      if (body) {
        body.scrollTop = 0;
      }
    }
  };

  return (
    <AdminShell activeTab={activeTab} onTabChange={handleTabChange}>
      <PageMetricAnimator key={activeTab} pageKey={activeTab}>
        {activeTab === 'overview' && (
          <AdminOverview onNavigateTab={handleTabChange} />
        )}
        {activeTab === 'accounts' && (
          <AccountsTeamsConsole
            onOpenOperatorOnboarding={() => handleTabChange('operators', 'applications')}
            onNavigateTab={handleTabChange}
          />
        )}
        {activeTab === 'competition' && <CompetitionConsole />}
        {activeTab === 'instances' && <InstanceApprovalConsole />}
        {activeTab === 'moderation' && <ModerationConsole />}
        {activeTab === 'exceptions' && <ExceptionsCorrectionsConsole />}
        {activeTab === 'operators' && <OperatorTrustConsole />}
        {activeTab === 'finance' && <FinanceLedgerConsole />}
        {activeTab === 'engagement' && <SeasonEventConsole />}
        {activeTab === 'comms' && <CommsSupportConsole />}
        {activeTab === 'compliance' && <ComplianceConsole />}
        {activeTab === 'rules' && (
          <RulesGovernanceConsole onBackOverview={() => handleTabChange('overview')} />
        )}
      </PageMetricAnimator>
    </AdminShell>
  );
}
