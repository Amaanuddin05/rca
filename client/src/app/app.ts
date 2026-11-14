import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink, RouterOutlet } from '@angular/router';
import { MenuItem } from 'primeng/api';
import { ConfirmDialog } from 'primeng/confirmdialog';
import { Menubar } from 'primeng/menubar';
import { Select } from 'primeng/select';
import { Tag } from 'primeng/tag';
import { Toast } from 'primeng/toast';
import { AiStatusStore } from './core/ai-status.store';
import { CurrentUserStore } from './core/current-user.store';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, FormsModule, Menubar, Select, Tag, Toast, ConfirmDialog],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App implements OnInit {
  protected readonly currentUser = inject(CurrentUserStore);
  protected readonly aiStatus = inject(AiStatusStore);

  protected readonly menu: MenuItem[] = [
    { label: 'Work orders', icon: 'pi pi-wrench', routerLink: '/work-orders' },
    { label: 'RCAs', icon: 'pi pi-sitemap', routerLink: '/rcas' },
    { label: 'Review', icon: 'pi pi-check-square', routerLink: '/review' },
    { label: 'Insights', icon: 'pi pi-chart-bar', routerLink: '/insights' },
  ];

  ngOnInit(): void {
    this.currentUser.load();
    this.aiStatus.load();
  }
}
