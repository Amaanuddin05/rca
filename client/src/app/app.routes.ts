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
  { path: '**', redirectTo: 'work-orders' },
];
