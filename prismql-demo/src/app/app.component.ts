import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import {
  PrismQlEditorApi,
  PrismQlEditorComponent,
  PrismQlEngine,
  PrismQlFieldConfig,
  PrismQlPresetPlacement,
  resolveTodayOffset,
  PrismQlPresetConfig
} from '@prismql/angular';
import { TicketMetadataService } from './ticket-metadata.service';
import { PresetStorageService } from './preset-storage.service';

interface DemoTicket {
  tenant_id: string;
  ticket_code: string;
  tag: string;
  status: string;
  amount: number;
  created_date: string;
  summary: string;
}

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [PrismQlEditorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.component.html'
    
})
export class AppComponent {
  private readonly metadata = inject(TicketMetadataService);
  private readonly presetStorage = inject(PresetStorageService);
  private editorApi?: PrismQlEditorApi;

  readonly loadedFields = signal<PrismQlFieldConfig[]>([]);
  readonly rawQuery = signal('');
  readonly mappedQuery = signal('');
  readonly lastSearchLabel = signal('Live filtering active');
  readonly apiLog = signal('Initializing PrismQL...');

  readonly theme = signal<'light' | 'dark' | 'emerald'>('light');
  readonly presetPlacement = signal<PrismQlPresetPlacement>('right');
  readonly protectShared = signal(true);
  readonly overrideTarget = signal<'last-7-days' | 'default-status'>('last-7-days');
  readonly datePickerMode = signal<'default' | 'custom' | 'calendar-only'>('default');
  readonly helpMode = signal<'default' | 'custom-replace' | 'custom-append'>('default');
  readonly helpVisible = signal(true);

  readonly themeClass = computed(() =>
    this.theme() === 'dark' ? 'theme-dark' : this.theme() === 'emerald' ? 'theme-emerald' : ''
  );

  readonly allTickets: DemoTicket[] = [
    { tenant_id: 'CORE', ticket_code: 'CORE-101', tag: 'AUTH1', status: 'Open', amount: 1200, created_date: resolveTodayOffset(0), summary: 'OAuth token refresh race condition' },
    { tenant_id: 'CORE', ticket_code: 'CORE-104', tag: 'UI02', status: 'In Progress', amount: 450, created_date: resolveTodayOffset(-2), summary: 'Add PrismQL autocomplete for custom fields' },
    { tenant_id: 'CORE', ticket_code: 'CORE-109', tag: 'PERF', status: 'Resolved', amount: 2500, created_date: resolveTodayOffset(-5), summary: 'Optimize reporting index scan' },
    { tenant_id: 'CORE', ticket_code: 'CORE-112', tag: 'CSS', status: 'Closed', amount: 80, created_date: resolveTodayOffset(-14), summary: 'Fix tooltip alignment on mobile' },
    { tenant_id: 'BILLING', ticket_code: 'BILL-201', tag: 'TAX', status: 'Open', amount: 3400, created_date: resolveTodayOffset(-1), summary: 'Invoice PDF tax rounding discrepancy' },
    { tenant_id: 'INFRA', ticket_code: 'INF-305', tag: 'K8S', status: 'In Progress', amount: 950, created_date: resolveTodayOffset(-3), summary: 'Upgrade Kubernetes ingress controller' }
  ];

  readonly filteredTickets = computed(() => {
    const mq = this.mappedQuery();
    if (!mq.trim()) return this.allTickets;
    return this.evaluateMappedQuery(mq, this.allTickets);
  });

  async onEditorReady(api: PrismQlEditorApi): Promise<void> {
    this.editorApi = api;
    await api.loadFields(() => this.metadata.loadFieldMetadata(), { preserveExistingQuery: true });
    this.loadedFields.set(api.getFields());

    api.registerSuggestionProvider('status', this.metadata, 'getStatusSuggestions');
    api.registerSuggestionProvider('tag', this.metadata, 'getTagSuggestions');

    this.applyPresetValidation();
    await api.setPresetService(this.presetStorage, { applyDefault: true });

    this.rawQuery.set(api.getQuery());
    this.mappedQuery.set(api.getMappedQuery());
    this.apiLog.set('Loaded metadata, suggestion providers & PresetStorageService');
  }

  onQueryChange(raw: string): void {
    this.rawQuery.set(raw);
    if (this.editorApi?.validate().isValid) {
      this.mappedQuery.set(this.editorApi.getMappedQuery());
    }
  }

  onSearch(mapped: string): void {
    this.mappedQuery.set(mapped);
    this.lastSearchLabel.set(`Executed at ${new Date().toLocaleTimeString()}`);
  }

  cycleTheme(): void {
    const next = this.theme() === 'light' ? 'dark' : this.theme() === 'dark' ? 'emerald' : 'light';
    this.theme.set(next);
    this.apiLog.set(`Switched CSS variables theme to "${next}"`);
  }

  cyclePresetPlacement(): void {
    const order: PrismQlPresetPlacement[] = ['right', 'left', 'top', 'bottom'];
    const next = order[(order.indexOf(this.presetPlacement()) + 1) % order.length];
    this.presetPlacement.set(next);
    this.editorApi?.configurePresets({
      placement: next,
      dropdownLabel: next === 'top' || next === 'bottom' ? 'Presets' : undefined,
      saveButtonLabel: next === 'top' || next === 'bottom' ? 'Save Preset' : undefined
    });
    this.apiLog.set(`configurePresets({ placement: '${next}' })`);
  }

  toggleProtectShared(): void {
    this.protectShared.set(!this.protectShared());
    this.applyPresetValidation();
    this.apiLog.set(`Shared Edit/Delete guard: ${this.protectShared() ? 'ON' : 'OFF'}`);
  }

  private applyPresetValidation(): void {
    this.editorApi?.configurePresets({
      validatePresetEdit: (p: PrismQlPresetConfig) =>
        this.protectShared() && p.isShared
          ? { valid: false, message: `Shared preset "${p.label}" is read-only while guard is ON.` }
          : { valid: true },
      validatePresetDelete: p =>
        this.protectShared() && p.isShared
          ? { valid: false, message: `Cannot delete shared preset "${p.label}" while guard is ON.` }
          : { valid: true }
    });
  }

  toggleDefaultOverride(): void {
    const target = this.overrideTarget();
    this.editorApi?.setDefaultPresetOverride(target, true);
    this.overrideTarget.set(target === 'last-7-days' ? 'default-status' : 'last-7-days');
    this.apiLog.set(`setDefaultPresetOverride('${target}', true)`);
  }

  cycleDatePickerMode(): void {
    const next = this.datePickerMode() === 'default' ? 'custom' : this.datePickerMode() === 'custom' ? 'calendar-only' : 'default';
    this.datePickerMode.set(next);
    if (next === 'default') {
      this.editorApi?.configureDatePicker({ showCalendar: true, showTodayOffset: true, showQuickPresets: true, singlePresets: undefined, rangePresets: undefined });
    } else if (next === 'custom') {
      this.editorApi?.configureDatePicker({
        showCalendar: true,
        showTodayOffset: true,
        showQuickPresets: true,
        singlePresets: [
          { label: 'TODAY', expr: 'TODAY' },
          { label: '14d Ago', expr: '(TODAY - 14)' },
          { label: '90d Ago', expr: '(TODAY - 90)' }
        ],
        rangePresets: [
          { label: 'Last 14 Days', expr: '(TODAY - 14) AND TODAY' },
          { label: 'Last 90 Days', expr: '(TODAY - 90) AND TODAY' }
        ]
      });
    } else {
      this.editorApi?.configureDatePicker({ showCalendar: true, showTodayOffset: false, showQuickPresets: false });
    }
    this.apiLog.set(`configureDatePicker(): ${next}`);
  }

  cycleHelpMode(): void {
    const next = this.helpMode() === 'default' ? 'custom-replace' : this.helpMode() === 'custom-replace' ? 'custom-append' : 'default';
    this.helpMode.set(next);
    if (next === 'default') {
      this.editorApi?.configureHelp({ visible: true, title: 'How to Use PrismQL', mode: 'replace', sections: undefined, customMarkdown: undefined, documentUrl: undefined });
    } else if (next === 'custom-replace') {
      this.editorApi?.configureHelp({
        visible: true,
        title: 'Support Desk Query Guide',
        mode: 'replace',
        sections: undefined,
        customMarkdown: '## Support Ticket Filtering\n- Keep `Project` set to **CORE**, **BILLING**, or **INFRA**.\n- Example: `Status IN ("Open", "In Progress") AND Amount >= 500`',
        documentUrl: 'https://docs.example.com/prismql',
        documentLinkLabel: 'Open Team Wiki ↗'
      });
    } else {
      this.editorApi?.configureHelp({
        visible: true,
        title: 'PrismQL + Team Cheat Sheet',
        mode: 'append',
        customMarkdown: undefined,
        sections: [
          {
            title: '5. Team Escalation Policy',
            description: 'Billing tickets over $2,000 require daily triage.',
            example: 'Project = "BILLING" AND Amount >= 2000 ORDER BY Amount DESC'
          }
        ]
      });
    }
    this.apiLog.set(`configureHelp(): ${next}`);
  }

  toggleHelpVisible(): void {
    const next = !this.helpVisible();
    this.helpVisible.set(next);
    this.editorApi?.configureHelp({ visible: next });
  }

  private evaluateMappedQuery(mapped: string, rows: DemoTicket[]): DemoTicket[] {
    const engine = new PrismQlEngine(this.loadedFields());
    const tokens = engine.tokenize(mapped);
    const orderIdx = tokens.findIndex(t => t.type === 'WORD' && t.value.toUpperCase() === 'ORDER');
    const filterTokens = orderIdx >= 0 ? tokens.slice(0, orderIdx) : tokens;
    const orderTokens = orderIdx >= 0 ? tokens.slice(orderIdx + 2) : [];

    let filtered = rows;
    if (filterTokens.length > 0) {
      filtered = rows.filter(row => {
        let idx = 0;
        const parseOr = (): boolean => {
          let left = parseAnd();
          while (filterTokens[idx]?.value.toUpperCase() === 'OR') { idx++; left = left || parseAnd(); }
          return left;
        };
        const parseAnd = (): boolean => {
          let left = parsePrimary();
          while (filterTokens[idx]?.value.toUpperCase() === 'AND') { idx++; left = left && parsePrimary(); }
          return left;
        };
        const parsePrimary = (): boolean => {
          if (filterTokens[idx]?.type === 'LPAREN') {
            idx++;
            const r = parseOr();
            if (filterTokens[idx]?.type === 'RPAREN') idx++;
            return r;
          }
          const fieldTok = filterTokens[idx++];
          const opTok = filterTokens[idx++];
          if (!fieldTok || !opTok) return true;
          const colId = fieldTok.value.includes('.') ? fieldTok.value.split('.').pop()! : fieldTok.value;
          const rowVal = (row as unknown as Record<string, string | number>)[colId];
          const op = opTok.value.toUpperCase();

          if (op === 'IN' || op === 'NOT IN') {
            const list: string[] = [];
            if (filterTokens[idx]?.type === 'LPAREN') idx++;
            while (idx < filterTokens.length && filterTokens[idx].type !== 'RPAREN') {
              if (filterTokens[idx].type !== 'COMMA') list.push(filterTokens[idx].value.toLowerCase());
              idx++;
            }
            if (filterTokens[idx]?.type === 'RPAREN') idx++;
            const matched = list.includes(String(rowVal).toLowerCase());
            return op === 'IN' ? matched : !matched;
          }
          if (op === 'BETWEEN') {
            const startVal = filterTokens[idx++]?.value ?? '';
            if (filterTokens[idx]?.value.toUpperCase() === 'AND') idx++;
            const endVal = filterTokens[idx++]?.value ?? '';
            const s = String(rowVal);
            return s >= startVal && s <= endVal;
          }
          const valTok = filterTokens[idx++];
          if (!valTok) return true;
          if (typeof rowVal === 'number') {
            const num = Number(valTok.value);
            if (op === '=') return rowVal === num;
            if (op === '!=') return rowVal !== num;
            if (op === '>') return rowVal > num;
            if (op === '>=') return rowVal >= num;
            if (op === '<') return rowVal < num;
            if (op === '<=') return rowVal <= num;
            return true;
          }
          const a = String(rowVal).toLowerCase();
          const b = valTok.value.toLowerCase();
          if (op === '=') return a === b;
          if (op === '!=') return a !== b;
          if (op === '~') return a.includes(b);
          if (op === '!~') return !a.includes(b);
          return true;
        };
        try { return parseOr(); } catch { return true; }
      });
    }

    if (orderTokens.length > 0) {
      const specs: Array<{ colId: string; dir: 1 | -1 }> = [];
      let i = 0;
      while (i < orderTokens.length) {
        const fTok = orderTokens[i++];
        if (!fTok || fTok.type === 'COMMA') continue;
        const colId = fTok.value.includes('.') ? fTok.value.split('.').pop()! : fTok.value;
        let dir: 1 | -1 = 1;
        const next = orderTokens[i];
        if (next?.type === 'WORD' && ['ASC', 'DESC'].includes(next.value.toUpperCase())) {
          dir = next.value.toUpperCase() === 'DESC' ? -1 : 1;
          i++;
        }
        specs.push({ colId, dir });
      }
      filtered = [...filtered].sort((a, b) => {
        for (const spec of specs) {
          const av = (a as unknown as Record<string, string | number>)[spec.colId];
          const bv = (b as unknown as Record<string, string | number>)[spec.colId];
          if (av < bv) return -1 * spec.dir;
          if (av > bv) return 1 * spec.dir;
        }
        return 0;
      });
    }
    return filtered;
  }
}
