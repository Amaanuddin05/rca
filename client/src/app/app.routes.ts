import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'work-orders' },
  {
    path: 'work-orders',
    title: 'Work orders',
    loadComponent: () =>
      import('./features/work-orders/work-order-list.page').then((m) => m.WorkOrderListPage),
  },
  {
    path: 'assets/:id',
    title: 'Asset',
    loadComponent: () =>
      import('./features/assets/asset-detail.page').then((m) => m.AssetDetailPage),
  },
  {
    path: 'rcas',
    title: 'Root cause analyses',
    loadComponent: () => import('./features/rcas/rca-list.page').then((m) => m.RcaListPage),
  },
  {
    path: 'rcas/:id',
    title: 'RCA workspace',
    loadComponent: () =>
      import('./features/rcas/workspace/rca-workspace.page').then((m) => m.RcaWorkspacePage),
  },
  {
    path: 'rcas/:id/report',
    title: 'RCA report',
    loadComponent: () => import('./features/report/report.page').then((m) => m.ReportPage),
  },
  {
    path: 'review',
    title: 'Review queue',
    loadComponent: () =>
      import('./features/review/review-queue.page').then((m) => m.ReviewQueuePage),
  },
  {
    path: 'review/:id',
    title: 'Review RCA',
    loadComponent: () => import('./features/review/review.page').then((m) => m.ReviewPage),
  },
  {
    path: 'insights',
    title: 'Insights',
    loadComponent: () => import('./features/insights/insights.page').then((m) => m.InsightsPage),
  },
  { path: '**', redirectTo: 'work-orders' },
];
