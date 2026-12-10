import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AiSourceDto, AiSourceKind } from '../core/api';

/**
 * Earlier work orders and RCAs that Claude looked up and relied on. Links open
 * in a new tab so an open suggestion is not lost.
 */
@Component({
  selector: 'app-ai-sources',
  imports: [RouterLink],
  template: `
    @if (sources().length > 0) {
      <div class="flex flex-col gap-1 text-sm">
        <span class="text-muted-color">
          <i class="pi pi-history"></i> Based on earlier records
        </span>
        <ul class="m-0 flex list-none flex-col gap-1 p-0">
          @for (source of sources(); track source.id) {
            <li>
              <a
                [routerLink]="link(source)"
                target="_blank"
                class="text-primary no-underline"
                [attr.aria-label]="'Open ' + source.number + ' in a new tab'"
              >
                <i
                  [class]="source.kind === rca ? 'pi pi-sitemap' : 'pi pi-wrench'"
                  aria-hidden="true"
                ></i>
                {{ source.number }}
              </a>
              <span class="text-muted-color"> {{ source.title }}</span>
            </li>
          }
        </ul>
      </div>
    }
  `,
})
export class AiSources {
  readonly sources = input<AiSourceDto[]>([]);

  protected readonly rca = AiSourceKind.Rca;

  /** An RCA opens its workspace; a work order opens its asset page, which lists the history. */
  protected link(source: AiSourceDto): string[] {
    return source.kind === AiSourceKind.Rca ? ['/rcas', source.id] : ['/assets', source.assetId];
  }
}
