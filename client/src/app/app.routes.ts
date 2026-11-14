import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'work-orders' },
  {
    path: 'work-orders',
    title: 'Work orders',
    loadComponent: () =>
      import('./features/work-orders/work-order-list.page').then((m) => m.WorkOrderListPage),
  },
  { path: '**', redirectTo: 'work-orders' },
];
