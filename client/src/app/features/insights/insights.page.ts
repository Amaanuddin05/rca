import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ChartData, ChartOptions } from 'chart.js';
import { Card } from 'primeng/card';
import { UIChart } from 'primeng/chart';
import { Skeleton } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';
import { InsightsDto, InsightsService } from '../../core/api';
import { FISHBONE_CATEGORY, RCA_STATUS } from '../../shared/labels';

/**
 * Learning across RCAs (ISO 55000 / 41001 continual improvement): which root
 * causes recur, which assets suffer most and which actions are late.
 */
@Component({
  selector: 'app-insights-page',
  imports: [DatePipe, RouterLink, Card, UIChart, Skeleton, TableModule, Tag],
  templateUrl: './insights.page.html',
})
export class InsightsPage implements OnInit {
  private readonly insightsApi = inject(InsightsService);

  protected readonly statusLabels = RCA_STATUS;
  protected readonly insights = signal<InsightsDto | null>(null);

  protected readonly categoryChart = computed(() =>
    barData(
      (this.insights()?.rootCauseCategories ?? []).map((row) => ({
        label: FISHBONE_CATEGORY[row.category].label,
        value: row.count,
      })),
      'RCAs',
    ),
  );
  protected readonly causeChart = computed(() =>
    barData(
      (this.insights()?.failureCauses ?? []).map((row) => ({
        label: `${row.code} ${row.label}`,
        value: row.count,
      })),
      'RCAs',
    ),
  );
  protected readonly assetChart = computed(() =>
    barData(
      (this.insights()?.mostAffectedAssets ?? []).map((row) => ({
        label: row.tag,
        value: Math.round((row.downtimeMinutes / 60) * 10) / 10,
      })),
      'Downtime (h)',
    ),
  );
  protected readonly options = barOptions();

  ngOnInit(): void {
    this.insightsApi.getInsights().subscribe({
      next: (insights) => this.insights.set(insights),
      error: () => undefined,
    });
  }
}

/** Single-series horizontal bars in the theme's primary colour. */
function barData(rows: { label: string; value: number }[], seriesLabel: string): ChartData<'bar'> {
  const primary = cssVar('--p-primary-500');
  return {
    labels: rows.map((row) => row.label),
    datasets: [
      {
        label: seriesLabel,
        data: rows.map((row) => row.value),
        backgroundColor: primary,
        borderRadius: 4,
        barThickness: 18,
      },
    ],
  };
}

function barOptions(): ChartOptions<'bar'> {
  const text = cssVar('--p-text-muted-color');
  const grid = cssVar('--p-content-border-color');
  return {
    indexAxis: 'y',
    maintainAspectRatio: false,
    plugins: { legend: { display: false } },
    scales: {
      x: { beginAtZero: true, ticks: { color: text, precision: 0 }, grid: { color: grid } },
      y: { ticks: { color: text }, grid: { display: false } },
    },
  };
}

/** Chart.js draws on canvas, so theme colours are read from PrimeNG's CSS variables. */
function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}
