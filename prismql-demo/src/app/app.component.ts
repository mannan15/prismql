import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { PrismQlEditorApi, PrismQlEditorComponent, PrismQlEngine, PrismQlFieldConfig, PrismQlPresetConfig, PrismQlQueryChangeEvent, resolveTodayOffset } from '@prismql/angular';
import { TicketMetadataService } from './services/ticket-metadata.service';

interface DemoTicket { tenant_id: string; ticket_code: string; tag: string; status: string; amount: number; created_date: string; summary: string; }

@Component({
  selector: 'app-root',
  imports: [PrismQlEditorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.component.html',
})
export class AppComponent {
  private readonly metadata = inject(TicketMetadataService);
  private editorApi?: PrismQlEditorApi;
  readonly todayIso = resolveTodayOffset(0);
  readonly rawQuery = signal('');
  readonly mappedQuery = signal('');
  readonly appliedMappedQuery = signal('');
  readonly loadedFields = signal<PrismQlFieldConfig[]>([]);
  readonly datePickerMode = signal<'default' | 'custom' | 'calendar-only'>('default');
  readonly datePickerModeLabel = computed(() => this.datePickerMode() === 'default' ? 'Calendar + TODAY ± N' : this.datePickerMode() === 'custom' ? 'Custom 14d / 90d / 1y' : 'Calendar Only');
  readonly lastStatus = signal('Live results synced');
  readonly initialPresets: PrismQlPresetConfig[] = [
    { id: 'default-status', label: 'Default + Status', description: 'Active CORE tickets', query: 'Project = "CORE" AND Status IN ("Open", "In Progress") ORDER BY Amount DESC', isDefault: true, isShared: true },
    { id: 'last-7-days', label: 'Last 7 Days', description: 'Rolling 7-day range', query: 'Project = "CORE" AND "Created Date" BETWEEN (TODAY - 7) AND TODAY', isShared: true }
  ];
  readonly allTickets: DemoTicket[] = [
    { tenant_id: 'CORE', ticket_code: 'CORE-101', tag: 'AUTH', status: 'Open', amount: 1200, created_date: resolveTodayOffset(0), summary: 'OAuth token refresh race condition' },
    { tenant_id: 'CORE', ticket_code: 'CORE-104', tag: 'UI01', status: 'In Progress', amount: 450, created_date: resolveTodayOffset(-2), summary: 'Add PrismQL autocomplete' },
    { tenant_id: 'CORE', ticket_code: 'CORE-109', tag: 'PERF', status: 'Resolved', amount: 2500, created_date: resolveTodayOffset(-5), summary: 'Optimize reporting index scan' },
    { tenant_id: 'CORE', ticket_code: 'CORE-112', tag: 'BUG9', status: 'Closed', amount: 80, created_date: resolveTodayOffset(-14), summary: 'Fix tooltip alignment on mobile' },
    { tenant_id: 'BILLING', ticket_code: 'BILL-201', tag: 'TAX26', status: 'Open', amount: 3400, created_date: resolveTodayOffset(-1), summary: 'Invoice PDF tax rounding discrepancy' },
    { tenant_id: 'INFRA', ticket_code: 'INF-305', tag: 'K8S', status: 'In Progress', amount: 950, created_date: resolveTodayOffset(-3), summary: 'Upgrade Kubernetes ingress controller' }
  ];
  readonly filteredTickets = computed(() => { const mq = this.appliedMappedQuery(); return mq.trim() ? this.evalQuery(mq, this.allTickets) : this.allTickets; });
  async onEditorReady(api: PrismQlEditorApi): Promise<void> {
    this.editorApi = api;
    const fields = await api.loadFields(this.metadata, { suggestionBindings: [{ fieldId: 'status', provider: ctx => this.metadata.getStatusSuggestions(ctx) }, { fieldId: 'ticket_code', provider: ctx => this.metadata.getTicketCodeSuggestions(ctx) }] });
    this.loadedFields.set(fields);
    const cur = api.getQuery(); this.rawQuery.set(cur.rawQuery); this.mappedQuery.set(cur.mappedQuery); if (cur.isValid) this.appliedMappedQuery.set(cur.mappedQuery);
  }
  setDatePickerMode(mode: 'default' | 'custom' | 'calendar-only'): void {
    this.datePickerMode.set(mode); if (!this.editorApi) return;
    if (mode === 'default') this.editorApi.configureDatePicker({ showCalendar: true, showTodayOffset: true, showQuickPresets: true, singlePresets: undefined, rangePresets: undefined });
    else if (mode === 'custom') this.editorApi.configureDatePicker({ showCalendar: true, showTodayOffset: true, showQuickPresets: true, singlePresets: [{ label: 'TODAY', expr: 'TODAY' }, { label: '14d Ago', expr: '(TODAY - 14)' }, { label: '90d Ago', expr: '(TODAY - 90)' }], rangePresets: [{ label: 'Last 14 Days', expr: '(TODAY - 14) AND TODAY' }, { label: 'Last 90 Days', expr: '(TODAY - 90) AND TODAY' }, { label: 'Last Year', expr: '(TODAY - 365) AND TODAY' }] });
    else this.editorApi.configureDatePicker({ showCalendar: true, showTodayOffset: false, showQuickPresets: false });
  }
  onQueryChange(e: PrismQlQueryChangeEvent): void { this.rawQuery.set(e.rawQuery); this.mappedQuery.set(e.mappedQuery); if (e.isValid) this.appliedMappedQuery.set(e.mappedQuery); }
  onQuerySubmit(e: PrismQlQueryChangeEvent): void { this.appliedMappedQuery.set(e.mappedQuery); this.lastStatus.set("Executed at " + new Date().toLocaleTimeString()); }
  private evalQuery(mapped: string, rows: DemoTicket[]): DemoTicket[] {
    const tokens = new PrismQlEngine(this.loadedFields()).tokenize(mapped);
    const orderIdx = tokens.findIndex(t => t.type === 'WORD' && t.value.toUpperCase() === 'ORDER');
    const ft = orderIdx >= 0 ? tokens.slice(0, orderIdx) : tokens;
    if (!ft.length) return rows;
    return rows.filter(row => { let i = 0; const parseOr = (): boolean => { let l = parseAnd(); while (ft[i]?.value.toUpperCase() === "OR") { i++; l = parseAnd() || l; } return l; }; const parseAnd = (): boolean => { let l = parsePrimary(); while (ft[i]?.value.toUpperCase() === "AND") { i++; l = parsePrimary() && l; } return l; }; const parsePrimary = (): boolean => { if (ft[i]?.type === "LPAREN") { i++; const r = parseOr(); if (ft[i]?.type === "RPAREN") i++; return r; } const f = ft[i++]; const op = ft[i++]; if (!f || !op) return true; const col = f.value.split(".").pop()!; const rv = (row as unknown as Record<string, string | number>)[col]; const o = op.value.toUpperCase(); if (o === "IN" || o === "NOT IN") { const list: string[] = []; if (ft[i]?.type === "LPAREN") i++; while (i < ft.length && ft[i].type !== "RPAREN") { if (ft[i].type !== "COMMA") list.push(ft[i].value.toLowerCase()); i++; } if (ft[i]?.type === "RPAREN") i++; const m = list.includes(String(rv).toLowerCase()); return o === "IN" ? m : !m; } if (o === "BETWEEN") { const s = ft[i++]?.value ?? ""; if (ft[i]?.value.toUpperCase() === "AND") i++; const e = ft[i++]?.value ?? ""; return String(rv) >= s && String(rv) <= e; } const v = ft[i++]?.value ?? ""; if (typeof rv === "number") { const n = Number(v); return o === "=" ? rv === n : o === "!=" ? rv !== n : o === ">" ? rv > n : o === ">=" ? rv >= n : o === "<" ? rv < n : rv <= n; } const a = String(rv).toLowerCase(); const b = v.toLowerCase(); return o === "=" ? a === b : o === "!=" ? a !== b : o === "~" ? a.includes(b) : !a.includes(b); }; try { return parseOr(); } catch { return true; } });
  }
}