import { lazy, Suspense } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router';
import { AccountsPage } from '@/features/accounts/AccountsPage';
import { BillsPage } from '@/features/bills/BillsPage';
import { BudgetPage } from '@/features/budget/BudgetPage';
import { CardDetailPage } from '@/features/cards/CardDetailPage';
import { CardsPage } from '@/features/cards/CardsPage';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { GoalsPage } from '@/features/goals/GoalsPage';
import { MorePage } from '@/features/more/MorePage';
import { PlannerPage } from '@/features/planner/PlannerPage';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { ActivityPage } from '@/features/transactions/ActivityPage';
import { useApp } from './context';
import { Shell } from './Shell';
import { UpdatePrompt } from './UpdatePrompt';

const OnboardingPage = lazy(() => import('@/features/onboarding/OnboardingPage'));
const ReportsPage = lazy(() => import('@/features/reports/ReportsPage'));
const CalendarPage = lazy(() => import('@/features/calendar/CalendarPage'));

/** Hash routing, because GitHub Pages cannot rewrite deep links to index.html. */
export function App() {
  const { settings } = useApp();
  return (
    <>
      <Suspense fallback={null}>
        {settings.onboarded ? (
          <HashRouter>
            <Routes>
              <Route element={<Shell />}>
                <Route index element={<DashboardPage />} />
                <Route path="activity" element={<ActivityPage />} />
                <Route path="budget" element={<BudgetPage />} />
                <Route path="more" element={<MorePage />} />
                <Route path="bills" element={<BillsPage />} />
                <Route path="cards" element={<CardsPage />} />
                <Route path="cards/:cardId" element={<CardDetailPage />} />
                <Route path="planner" element={<PlannerPage />} />
                <Route path="goals" element={<GoalsPage />} />
                <Route path="calendar" element={<CalendarPage />} />
                <Route path="reports" element={<ReportsPage />} />
                <Route path="accounts" element={<AccountsPage />} />
                <Route path="settings" element={<SettingsPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
            </Routes>
          </HashRouter>
        ) : (
          <OnboardingPage />
        )}
      </Suspense>
      <UpdatePrompt />
    </>
  );
}
