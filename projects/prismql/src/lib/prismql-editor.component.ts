import { ChangeDetectionStrategy, Component, ElementRef, OnInit, ViewChild, computed, inject, input, output, signal } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { DEFAULT_PRISMQL_HELP_SECTIONS, DEFAULT_RANGE_DATE_PRESETS, DEFAULT_SINGLE_DATE_PRESETS, PrismQlClauseRange, PrismQlDatePickerConfig, PrismQlDatePickerContext, PrismQlDateQuickOption, PrismQlDeletePresetFn, PrismQlEditorApi, PrismQlFieldConfig, PrismQlFieldSource, PrismQlHelpConfig, PrismQlHelpSection, PrismQlLoadFieldsOptions, PrismQlLoadPresetsFn, PrismQlLoadSuggestionsFn, PrismQlNewPresetInput, PrismQlPresetConfig, PrismQlPresetControlsConfig, PrismQlQueryChangeEvent, PrismQlQueryChangeSource, PrismQlSavePresetFn, PrismQlSetDefaultPresetFn, PrismQlSuggestion, PrismQlSuggestionBinding, isFieldMandatory, matchesFieldKey, resolveSuggestionBinding, resolveTodayOffset } from './prismql.models';
import { PrismQlEngine } from './prismql-engine';

@Component({
  selector: 'prismql-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="relative">
      <div class="flex items-stretch gap-2">
        <div [class]="!isValid() && query().trim().length > 0 ? 'flex min-w-0 flex-1 items-center gap-2 rounded-xl border-2 border-red-400 bg-white px-3 py-2 shadow-sm ring-4 ring-red-100' : 'flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 shadow-sm focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-100'">
          <span [class]="!query().trim() ? 'flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-400' : isValid() ? 'flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-700' : 'flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-red-100 text-xs font-bold text-red-700'">{{ !query().trim() ? '○' : isValid() ? '✓' : '✕' }}</span>
          <div #editorStack class="prismql-editor-stack" (mousemove)="onEditorMouseMove($event)" (mouseleave)="hoveredClause.set(null)">
            <div #backdrop class="prismql-backdrop" [innerHTML]="highlightedHtml()" aria-hidden="true"></div>
            <input #queryInput type="text" class="prismql-input" [placeholder]="placeholder()" [value]="query()" (input)="onRawInput($event)" (scroll)="syncScroll(); hoveredClause.set(null)" (keyup)="syncScroll()" (click)="updateSuggestions(); syncScroll()" (keydown)="onKeyDown($event)" (cut)="onCut($event)" (blur)="onBlur()" autocomplete="off" spellcheck="false" />
            @if (hoveredClause(); as hc) {
              <button type="button" class="prismql-remove-btn" [style.left.px]="hc.left" [title]="'Remove ' + hc.clause.fieldDisplayName + ' filter'" (mousedown)="removeClause(hc.clause, $event)">×</button>
            }
          </div>
          @if (helpConfig().visible) {
            <button type="button" (click)="toggleHelp($event)" [title]="helpConfig().buttonTooltip" class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-xs font-bold text-slate-500 hover:bg-blue-50 hover:text-blue-700">?</button>
          }
          <button type="button" [disabled]="isResetDisabled()" (click)="resetToDefaults()" class="shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45">Reset</button>
          <button type="button" [disabled]="!isValid()" (click)="submitQuery()" class="shrink-0 rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:bg-slate-300">Search</button>
        </div>
        @if (presetControls().visible && (presetControls().showDropdownButton || presetControls().showSaveButton)) {
          <div class="flex shrink-0 items-stretch gap-1.5">
            @if (presetControls().showDropdownButton) {
              <div class="relative">
                <button type="button" (click)="togglePresetsDropdown($event)" class="flex h-full items-center gap-1 rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-600 shadow-sm hover:border-blue-300 hover:text-blue-700" [title]="presetControls().dropdownTooltip || 'Saved presets'">
                  <span>Presets</span>@if (presetControls().dropdownLabel) { <span>{{ presetControls().dropdownLabel }}</span> }<span>▾</span>
                </button>
                @if (showPresetsDropdown()) {
                  <div class="absolute right-0 top-full z-40 mt-1.5 w-80 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl" (mousedown)="keepPopoverOpen($event)" (focusin)="onPopoverFocusIn()">
                    <div class="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-3.5 py-2"><span class="text-[11px] font-semibold uppercase text-slate-500">Saved Presets ({{ presetsState().length }})</span></div>
                    <ul class="max-h-72 divide-y divide-slate-100 overflow-y-auto py-1">
                      @for (p of presetsState(); track p.id) {
                        <li class="flex items-start justify-between gap-2 px-3.5 py-2.5 hover:bg-slate-50">
                          <button type="button" (click)="applyPreset(p.query)" class="min-w-0 flex-1 text-left">
                            <div class="flex flex-wrap items-center gap-1.5"><span class="text-xs font-semibold text-slate-800">{{ p.label }}</span>@if (p.isDefault) { <span class="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">Default</span> }@if (p.isShared) { <span class="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">Shared</span> } @else { <span class="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500">Private</span> }</div>
                            @if (p.description) { <p class="mt-0.5 text-[11px] text-slate-600">{{ p.description }}</p> }
                            <p class="mt-0.5 truncate font-mono text-[11px] text-slate-400">{{ p.query }}</p>
                          </button>
                          <div class="flex shrink-0 items-center gap-0.5">
                            @if (presetControls().allowSetDefault && !p.isErrorDemo) { <button type="button" (click)="setAsDefault(p.id, $event)" class="rounded p-1 text-xs text-amber-500">★</button> }
                            @if (presetControls().allowEdit) { <button type="button" (click)="startEditPreset(p, $event)" class="rounded p-1 text-xs text-slate-400 hover:text-blue-600">✎</button> }
                            @if (presetControls().allowDelete && p.removable) { <button type="button" (click)="removePreset(p.id, $event)" class="rounded p-1 text-xs font-bold text-slate-400 hover:text-red-600">×</button> }
                          </div>
                        </li>
                      }
                    </ul>
                  </div>
                }
              </div>
            }
            @if (presetControls().showSaveButton) {
              <div class="relative">
                <button type="button" (click)="toggleSavePreset($event)" [disabled]="!editingPresetId() && (!isValid() || !query().trim())" class="flex h-full items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50 px-2.5 text-xs font-semibold text-indigo-700 shadow-sm hover:bg-indigo-100 disabled:bg-slate-100 disabled:text-slate-400">{{ presetControls().saveLabel || '+ Save' }}</button>
                @if (showSavePreset()) {
                  <div class="absolute right-0 top-full z-40 mt-1.5 w-80 rounded-xl border border-slate-200 bg-white p-4 shadow-xl" (mousedown)="keepPopoverOpen($event)" (focusin)="onPopoverFocusIn()">
                    <div class="mb-3 flex items-center justify-between border-b border-slate-100 pb-2"><h3 class="text-sm font-semibold text-slate-800">{{ editingPresetId() ? 'Edit Preset' : 'Save Preset' }}</h3><button type="button" (click)="cancelSavePreset()" class="text-xs text-slate-400">✕</button></div>
                    <div class="space-y-2.5">
                      <input type="text" [value]="newPresetLabel()" (input)="newPresetLabel.set($any($event.target).value)" placeholder="Preset name" class="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs" />
                      <input type="text" [value]="newPresetDescription()" (input)="newPresetDescription.set($any($event.target).value)" placeholder="Description (optional)" class="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs" />
                      @if (presetControls().allowSetDefault) { <label class="flex items-center gap-2 text-xs text-slate-700"><input type="checkbox" [checked]="newPresetIsDefault()" (change)="newPresetIsDefault.set($any($event.target).checked)" /> Set as default on load</label> }
                      @if (presetControls().allowShare) { <label class="flex items-center gap-2 text-xs text-slate-700"><input type="checkbox" [checked]="newPresetIsShared()" (change)="newPresetIsShared.set($any($event.target).checked)" /> Make shareable ({{ newPresetIsShared() ? 'Shared' : 'Private' }})</label> }
                      <div class="flex justify-end gap-2 pt-2"><button type="button" (click)="cancelSavePreset()" class="rounded-lg border border-slate-200 px-3 py-1 text-xs">Cancel</button><button type="button" (click)="saveCurrentAsPreset()" [disabled]="!newPresetLabel().trim()" class="rounded-lg bg-indigo-600 px-3 py-1 text-xs font-semibold text-white disabled:bg-slate-300">{{ editingPresetId() ? 'Update' : 'Save' }}</button></div>
                    </div>
                  </div>
                }
              </div>
            }
          </div>
        }
      </div>
      @if (showDropdown() && !datePickerCtx() && (suggestions().length > 0 || loadingSuggestions())) {
        <ul class="absolute left-0 right-0 top-full z-30 mt-1.5 max-h-60 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1.5 shadow-xl">
          @if (loadingSuggestions()) {
            <li class="px-3.5 py-2.5 text-xs text-slate-500">Loading suggestions...</li>
          } @else {
            @for (item of suggestions(); track item.label + item.category; let i = $index) {
              <li [class]="i === activeIndex() ? 'flex cursor-pointer items-center justify-between bg-blue-50 px-3.5 py-2 text-sm text-blue-700' : 'flex cursor-pointer items-center justify-between px-3.5 py-2 text-sm text-slate-700 hover:bg-slate-50'" (mousedown)="selectSuggestion(item, $event)">
                <span class="font-mono font-medium">{{ item.label }}</span>
                <span class="rounded bg-slate-100 px-2 py-0.5 text-[11px] uppercase text-slate-500">{{ item.detail || item.category }}</span>
              </li>
            }
          }
        </ul>
      }
      @if (showDropdown() && datePickerCtx(); as dctx) {
        <div class="absolute left-0 top-full z-30 mt-1.5 w-full max-w-lg rounded-xl border border-slate-200 bg-white p-4 shadow-xl" (mousedown)="keepPopoverOpen($event)" (focusin)="onPopoverFocusIn()">
          <div class="mb-3 flex items-center justify-between border-b border-slate-100 pb-2">
            <div><h3 class="text-sm font-semibold text-slate-800">{{ dctx.mode === 'range' ? 'Select Date Range (BETWEEN)' : 'Select Date Value' }}</h3><p class="text-xs text-slate-500">Field: <span class="font-mono font-medium text-blue-700">{{ dctx.field.displayName }}</span></p></div>
            <button type="button" (click)="closePopovers()" class="rounded-md px-2 py-1 text-xs text-slate-400 hover:bg-slate-100">Esc</button>
          </div>
          @if (dctx.mode === 'single') {
            <div class="space-y-3">
              @if (datePickerConfig().showQuickPresets && activeSingleDatePresets().length > 0) {
                <div class="flex flex-wrap gap-1.5">
                  @for (opt of activeSingleDatePresets(); track opt.label) {
                    <button type="button" (click)="insertDateExpr(opt.expr)" class="rounded-lg border border-purple-200 bg-purple-50 px-2.5 py-1 font-mono text-xs text-purple-700 hover:bg-purple-100">{{ opt.label }}</button>
                  }
                </div>
              }
              <div class="grid gap-3 sm:grid-cols-2">
                @if (datePickerConfig().showCalendar) {
                  <div class="rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <label class="mb-1.5 block text-xs font-semibold text-slate-700">Calendar Date</label>
                    <div class="flex gap-2">
                      <input type="date" [value]="singleCalendarDate()" [attr.min]="datePickerConfig().minDate || null" [attr.max]="datePickerConfig().maxDate || null" (input)="singleCalendarDate.set($any($event.target).value)" class="w-full rounded-md border border-slate-300 bg-white px-2 py-1 font-mono text-xs" />
                      <button type="button" (click)="applySingleCalendarDate()" class="shrink-0 rounded-md bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white">Use</button>
                    </div>
                  </div>
                }
                @if (datePickerConfig().showTodayOffset) {
                  <div class="rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <label class="mb-1.5 block text-xs font-semibold text-slate-700">TODAY ± Days</label>
                    <div class="flex items-center gap-1.5">
                      <span class="font-mono text-xs font-bold text-purple-700">TODAY</span>
                      <select [value]="singleOffsetSign()" (change)="singleOffsetSign.set($any($event.target).value)" class="rounded-md border border-slate-300 bg-white px-1.5 py-1 font-mono text-xs"><option value="-">-</option><option value="+">+</option></select>
                      <input type="number" min="0" [value]="singleOffsetDays()" (input)="singleOffsetDays.set(+$any($event.target).value || 0)" class="w-16 rounded-md border border-slate-300 bg-white px-2 py-1 font-mono text-xs" />
                      <button type="button" (click)="applySingleTodayOffset()" class="shrink-0 rounded-md bg-purple-600 px-2.5 py-1 text-xs font-semibold text-white">Use</button>
                    </div>
                    <p class="mt-1 text-[11px] text-slate-500">Resolves to <span class="font-mono font-semibold">{{ singleOffsetPreview() }}</span></p>
                  </div>
                }
              </div>
            </div>
          } @else {
            <div class="space-y-3">
              @if (datePickerConfig().showQuickPresets && activeRangeDatePresets().length > 0) {
                <div class="flex flex-wrap gap-1.5">
                  @for (opt of activeRangeDatePresets(); track opt.label) {
                    <button type="button" (click)="insertDateExpr(opt.expr)" class="rounded-lg border border-purple-200 bg-purple-50 px-2.5 py-1 font-mono text-xs text-purple-700 hover:bg-purple-100">{{ opt.label }}</button>
                  }
                </div>
              }
              <div class="grid gap-3 sm:grid-cols-2">
                <div class="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div class="flex items-center justify-between"><span class="text-xs font-semibold text-slate-700">Start Date</span>@if (datePickerConfig().showCalendar && datePickerConfig().showTodayOffset) { <select [value]="rangeStartMode()" (change)="rangeStartMode.set($any($event.target).value)" class="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[11px]"><option value="calendar">Calendar</option><option value="today">TODAY ± N</option></select> }</div>
                  @if (!datePickerConfig().showTodayOffset || (datePickerConfig().showCalendar && rangeStartMode() === 'calendar')) {
                    <input type="date" [value]="rangeStartDate()" [attr.min]="datePickerConfig().minDate || null" [attr.max]="datePickerConfig().maxDate || null" (input)="rangeStartDate.set($any($event.target).value)" class="w-full rounded-md border border-slate-300 bg-white px-2 py-1 font-mono text-xs" />
                  } @else {
                    <div class="flex items-center gap-1"><span class="font-mono text-xs font-bold text-purple-700">TODAY</span><select [value]="rangeStartSign()" (change)="rangeStartSign.set($any($event.target).value)" class="rounded border border-slate-300 bg-white px-1 py-1 font-mono text-xs"><option value="-">-</option><option value="+">+</option></select><input type="number" min="0" [value]="rangeStartDays()" (input)="rangeStartDays.set(+$any($event.target).value || 0)" class="w-16 rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs" /></div>
                  }
                </div>
                <div class="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div class="flex items-center justify-between"><span class="text-xs font-semibold text-slate-700">End Date</span>@if (datePickerConfig().showCalendar && datePickerConfig().showTodayOffset) { <select [value]="rangeEndMode()" (change)="rangeEndMode.set($any($event.target).value)" class="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[11px]"><option value="calendar">Calendar</option><option value="today">TODAY ± N</option></select> }</div>
                  @if (!datePickerConfig().showTodayOffset || (datePickerConfig().showCalendar && rangeEndMode() === 'calendar')) {
                    <input type="date" [value]="rangeEndDate()" [attr.min]="datePickerConfig().minDate || null" [attr.max]="datePickerConfig().maxDate || null" (input)="rangeEndDate.set($any($event.target).value)" class="w-full rounded-md border border-slate-300 bg-white px-2 py-1 font-mono text-xs" />
                  } @else {
                    <div class="flex items-center gap-1"><span class="font-mono text-xs font-bold text-purple-700">TODAY</span><select [value]="rangeEndSign()" (change)="rangeEndSign.set($any($event.target).value)" class="rounded border border-slate-300 bg-white px-1 py-1 font-mono text-xs"><option value="-">-</option><option value="+">+</option></select><input type="number" min="0" [value]="rangeEndDays()" (input)="rangeEndDays.set(+$any($event.target).value || 0)" class="w-16 rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs" /></div>
                  }
                </div>
              </div>
              <div class="flex justify-end"><button type="button" (click)="applyCustomRange()" class="rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white">Insert Range</button></div>
            </div>
          }
        </div>
      }
      @if (showHelp()) {
        <div class="absolute right-0 top-full z-40 mt-1.5 w-full max-w-xl rounded-xl border border-slate-200 bg-white p-4 shadow-xl" (mousedown)="keepPopoverOpen($event)">
          <div class="mb-3 flex items-center justify-between border-b border-slate-100 pb-2"><h3 class="text-sm font-semibold text-slate-800">{{ helpConfig().title }}</h3><button type="button" (click)="showHelp.set(false)" class="text-xs text-slate-400">Close</button></div>
          <div class="grid gap-3 text-xs text-slate-600 sm:grid-cols-2">
            @for (sec of activeHelpSections(); track sec.title) {
              <div class="space-y-1 rounded-lg bg-slate-50 p-2.5"><div class="font-semibold text-slate-800">{{ sec.title }}</div>@if (sec.description) { <p>{{ sec.description }}</p> }@if (sec.example) { <code class="block rounded bg-white px-2 py-1 font-mono text-[11px]">{{ sec.example }}</code> }</div>
            }
          </div>
        </div>
      }
      @if (lockNotice()) { <div class="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800">{{ lockNotice() }}</div> }
      @if (errors().length > 0) {
        <div class="mt-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700">
          @for (err of errors(); track err.message + err.start) { <div>• {{ err.message }}</div> }
        </div>
      }
    </div>
  `,
  styles: [`
    .prismql-editor-stack { position: relative; flex: 1; min-width: 0; overflow: visible; }
    .prismql-backdrop, .prismql-input { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 14px; line-height: 24px; padding: 4px 0; width: 100%; box-sizing: border-box; white-space: pre; }
    .prismql-backdrop { position: absolute; inset: 0; color: #0f172a; pointer-events: none; overflow: hidden; }
    .prismql-input { position: relative; background: transparent; border: none; outline: none; color: transparent; caret-color: #0f172a; }
    .prismql-input::placeholder { color: #94a3b8; }
    :host ::ng-deep .prismql-tok-field { color: #1d4ed8; } :host ::ng-deep .prismql-tok-operator { color: #b45309; } :host ::ng-deep .prismql-tok-string { color: #15803d; } :host ::ng-deep .prismql-tok-value { color: #0f766e; } :host ::ng-deep .prismql-tok-keyword { color: #7e22ce; } :host ::ng-deep .prismql-tok-paren { color: #64748b; }
    :host ::ng-deep .prismql-err-mark { text-decoration: wavy underline #dc2626; background: rgba(220,38,38,0.1); }
    :host ::ng-deep .prismql-mandatory-field { background: rgba(29,78,216,0.08); border-radius: 3px; }
    .prismql-remove-btn { position: absolute; top: -8px; z-index: 25; width: 17px; height: 17px; border: none; border-radius: 50%; background: #64748b; color: #fff; font-size: 12px; line-height: 17px; cursor: pointer; }
    .prismql-remove-btn:hover { background: #dc2626; }
  `]
})
export class PrismQlEditorComponent implements OnInit {
  private readonly sanitizer = inject(DomSanitizer);
  @ViewChild('queryInput') queryInputRef!: ElementRef<HTMLInputElement>;
  @ViewChild('backdrop') backdropRef!: ElementRef<HTMLDivElement>;
  @ViewChild('editorStack') editorStackRef!: ElementRef<HTMLDivElement>;
  readonly fields = input<PrismQlFieldConfig[]>([]);
  readonly presets = input<PrismQlPresetConfig[]>([]);
  readonly placeholder = input<string>('Enter PrismQL query...');
  readonly loadPresetsCallback = input<PrismQlLoadPresetsFn | null>(null);
  readonly savePresetCallback = input<PrismQlSavePresetFn | null>(null);
  readonly deletePresetCallback = input<PrismQlDeletePresetFn | null>(null);
  readonly setDefaultPresetCallback = input<PrismQlSetDefaultPresetFn | null>(null);
  readonly loadFieldSuggestions = input<PrismQlLoadSuggestionsFn | null>(null);
  readonly editorReady = output<PrismQlEditorApi>();
  readonly queryChange = output<PrismQlQueryChangeEvent>();
  readonly querySubmit = output<PrismQlQueryChangeEvent>();
  private readonly baseFields = signal<PrismQlFieldConfig[]>([]);
  private readonly fieldOverrides = signal<Record<string, Partial<PrismQlFieldConfig>>>({});
  private readonly effectiveFields = computed(() => (this.baseFields().length ? this.baseFields() : this.fields()).map(f => ({ ...f, ...(this.fieldOverrides()[f.columnId] || {}) })));
  private readonly engine = computed(() => new PrismQlEngine(this.effectiveFields()));
  readonly query = signal('');
  readonly presetsState = signal<PrismQlPresetConfig[]>([]);
  readonly suggestions = signal<PrismQlSuggestion[]>([]);
  readonly loadingSuggestions = signal(false);
  readonly datePickerCtx = signal<PrismQlDatePickerContext | null>(null);
  readonly showDropdown = signal(false);
  readonly activeIndex = signal(0);
  readonly hoveredClause = signal<{ clause: PrismQlClauseRange; left: number } | null>(null);
  readonly showHelp = signal(false);
  readonly showPresetsDropdown = signal(false);
  readonly showSavePreset = signal(false);
  readonly editingPresetId = signal<string | null>(null);
  readonly newPresetLabel = signal('');
  readonly newPresetDescription = signal('');
  readonly newPresetIsDefault = signal(false);
  readonly newPresetIsShared = signal(false);
  readonly lockNotice = signal<string | null>(null);
  readonly helpConfig = signal<PrismQlHelpConfig>({ visible: true, title: 'How to Use PrismQL', buttonTooltip: 'PrismQL syntax help' });
  readonly presetControls = signal<PrismQlPresetControlsConfig>({ visible: true, showDropdownButton: true, showSaveButton: true, dropdownLabel: '', dropdownTooltip: '', saveLabel: '', saveTooltip: 'Save preset', allowEdit: true, allowDelete: true, allowSetDefault: true, allowShare: true });
  readonly datePickerConfig = signal<PrismQlDatePickerConfig>({ showCalendar: true, showTodayOffset: true, showQuickPresets: true });
  readonly singleCalendarDate = signal(resolveTodayOffset(0));
  readonly singleOffsetSign = signal<'+' | '-'>('-');
  readonly singleOffsetDays = signal(7);
  readonly rangeStartMode = signal<'calendar' | 'today'>('calendar');
  readonly rangeStartDate = signal(resolveTodayOffset(-7));
  readonly rangeStartSign = signal<'+' | '-'>('-');
  readonly rangeStartDays = signal(7);
  readonly rangeEndMode = signal<'calendar' | 'today'>('calendar');
  readonly rangeEndDate = signal(resolveTodayOffset(0));
  readonly rangeEndSign = signal<'+' | '-'>('+');
  readonly rangeEndDays = signal(0);
  readonly activeSingleDatePresets = computed<PrismQlDateQuickOption[]>(() => this.datePickerConfig().singlePresets ?? DEFAULT_SINGLE_DATE_PRESETS);
  readonly activeRangeDatePresets = computed<PrismQlDateQuickOption[]>(() => this.datePickerConfig().rangePresets ?? DEFAULT_RANGE_DATE_PRESETS);
  readonly singleOffsetPreview = computed(() => resolveTodayOffset((this.singleOffsetSign() === '-' ? -1 : 1) * this.singleOffsetDays()));
  readonly activeHelpSections = computed<PrismQlHelpSection[]>(() => this.helpConfig().sections ?? DEFAULT_PRISMQL_HELP_SECTIONS);
  readonly validationResult = computed(() => this.engine().validateAndMap(this.query()));
  readonly isValid = computed(() => this.validationResult().isValid);
  readonly errors = computed(() => this.validationResult().errors);
  readonly clauses = computed(() => this.engine().getClauseRanges(this.query()));
  readonly isResetDisabled = computed(() => {
    const q = this.query().trim();
    if (!q) return true;
    if (/\bORDER\s+BY\b/i.test(q)) return false;
    const cls = this.clauses();
    return cls.length > 0 && cls.every(c => !c.removable);
  });
  readonly highlightedHtml = computed<SafeHtml>(() => {
    const q = this.query();
    if (!q) return this.sanitizer.bypassSecurityTrustHtml('');
    const tokens = this.engine().getHighlightTokens(q);
    const activeErrs = this.errors().filter(e => e.end > e.start);
    const curClauses = this.clauses();
    let html = ''; let cursor = 0;
    for (const tok of tokens) {
      if (tok.start > cursor) html += this.esc(q.slice(cursor, tok.start));
      const hasErr = activeErrs.some(e => tok.start < e.end && tok.end > e.start);
      const cl = tok.category === 'field' ? curClauses.find(c => c.fieldStart === tok.start) : undefined;
      const cls = `prismql-tok-${tok.category}${hasErr ? " prismql-err-mark" : ""}${cl && !cl.removable ? " prismql-mandatory-field" : ""}`;
      html += `<span class="${cls}"${cl?.removable ? ` data-clause-idx="${cl.index}"` : ""}>${this.esc(q.slice(tok.start, tok.end))}</span>`;
      cursor = tok.end;
    }
    if (cursor < q.length) html += this.esc(q.slice(cursor));
    return this.sanitizer.bypassSecurityTrustHtml(html);
  });
  private replaceStart = 0; private replaceEnd = 0; private suppressBlur = false; private reqSeq = 0;
  private listeners = new Set<(e: PrismQlQueryChangeEvent) => void>();
  private readonly api: PrismQlEditorApi = {
    loadFields: (src, opt) => this.loadFieldsInternal(src, opt),
    attachSuggestionProvider: b => this.attachSuggestionProviderInternal(b),
    getFields: () => [...this.effectiveFields()],
    addPreset: async p => { const np: PrismQlPresetConfig = { ...p, id: p.id || `preset-${Date.now()}`, removable: p.removable ?? true }; return this.savePresetInternal(np, false); },
    listPresets: () => [...this.presetsState()],
    loadPresets: () => this.loadPresetsInternal(),
    savePreset: (p, edit = false) => this.savePresetInternal(p, edit),
    onQueryChange: cb => { this.listeners.add(cb); return () => this.listeners.delete(cb); },
    setFieldMandatory: (k, m, dv, dop) => this.setFieldMandatoryInternal(k, m, dv, dop),
    getQuery: () => this.buildEvent('api'),
    setQuery: q => { this.query.set(q); this.emitChange('api'); },
    resetToDefaults: () => this.resetToDefaults(),
    configureHelp: cfg => this.helpConfig.update(c => ({ ...c, ...cfg })),
    configurePresets: cfg => this.presetControls.update(c => ({ ...c, ...cfg })),
    configureDatePicker: cfg => this.datePickerConfig.update(c => ({ ...c, ...cfg }))
  };
  async ngOnInit(): Promise<void> {
    if (this.presets().length) this.presetsState.set([...this.presets()]);
    await this.loadPresetsInternal();
    const def = this.presetsState().find(p => p.isDefault);
    const initial = def?.query || this.buildMandatoryDefaults();
    if (initial) { this.query.set(initial); this.emitChange('init'); }
    this.editorReady.emit(this.api);
  }
  private async loadFieldsInternal(source: PrismQlFieldSource, options?: PrismQlLoadFieldsOptions): Promise<PrismQlFieldConfig[]> {
    const list = Array.isArray(source) ? source : typeof source === 'function' ? await Promise.resolve(source()) : await Promise.resolve(source.getFields());
    this.baseFields.set(list.map(f => ({ ...f })));
    if (options?.suggestionBindings) for (const b of options.suggestionBindings) this.attachSuggestionProviderInternal(b);
    if (options?.fieldId && options?.suggestionProvider) this.attachSuggestionProviderInternal({ fieldId: options.fieldId, provider: options.suggestionProvider, methodName: options.suggestionMethodName });
    if (options?.applyMandatoryDefaults !== false) this.ensureMandatoryClausesPresent();
    return this.effectiveFields();
  }
  private attachSuggestionProviderInternal(b: PrismQlSuggestionBinding): void {
    const fn = resolveSuggestionBinding(b); if (!fn) return;
    const target = this.effectiveFields().find(f => matchesFieldKey(f, b.fieldId));
    if (target) this.fieldOverrides.update(m => ({ ...m, [target.columnId]: { ...(m[target.columnId] || {}), loadSuggestions: fn } }));
  }
  private setFieldMandatoryInternal(key: string, mandatory: boolean, dv?: string, dop?: string): void {
    const target = this.effectiveFields().find(f => matchesFieldKey(f, key)); if (!target) return;
    this.fieldOverrides.update(m => ({ ...m, [target.columnId]: { ...(m[target.columnId] || {}), mandatory, required: mandatory, ...(dv !== undefined ? { defaultValue: dv } : {}), ...(dop !== undefined ? { defaultOperator: dop } : {}) } }));
    if (mandatory) this.ensureMandatoryClausesPresent();
  }
  private async loadPresetsInternal(): Promise<PrismQlPresetConfig[]> {
    const cb = this.loadPresetsCallback();
    if (cb) { const loaded = await Promise.resolve(cb()); this.presetsState.set(loaded); }
    return this.presetsState();
  }
  private async savePresetInternal(preset: PrismQlPresetConfig, isEdit: boolean): Promise<PrismQlPresetConfig> {
    const cb = this.savePresetCallback();
    const saved = (cb ? await Promise.resolve(cb(preset, isEdit)) : undefined) || preset;
    this.presetsState.update(list => {
      const base = saved.isDefault ? list.map(p => ({ ...p, isDefault: false })) : list;
      return isEdit ? base.map(p => (p.id === saved.id ? saved : p)) : [...base, saved];
    });
    return saved;
  }
  private ensureMandatoryClausesPresent(): void {
    let q = this.query().trim();
    const used = new Set(this.clauses().map(c => c.field.columnId));
    const missing: string[] = [];
    for (const f of this.effectiveFields()) {
      if (isFieldMandatory(f) && !used.has(f.columnId) && f.defaultValue) {
        const name = /\s/.test(f.displayName) ? `"${f.displayName}"` : f.displayName;
        const val = f.type === "number" ? f.defaultValue : `"${f.defaultValue}"`;
        missing.push(`${name} ${f.defaultOperator || "="} ${val}`);
      }
    }
    if (missing.length) { q = q ? `${missing.join(' AND ')} AND ${q}` : missing.join(' AND '); this.query.set(q); this.emitChange('api'); }
  }
  private buildMandatoryDefaults(): string {
    return this.effectiveFields().filter(f => isFieldMandatory(f) && f.defaultValue).map(f => `${/\s/.test(f.displayName) ? `"${f.displayName}"` : f.displayName} ${f.defaultOperator || "="} ${f.type === "number" ? f.defaultValue : `"${f.defaultValue}"`}`).join(" AND ");
  }
  onRawInput(e: Event): void { this.query.set((e.target as HTMLInputElement).value); this.emitChange("input"); this.updateSuggestions(); this.syncScroll(); }
  onKeyDown(e: KeyboardEvent): void {
    if (e.ctrlKey && e.code === 'Space') { e.preventDefault(); this.updateSuggestions(); return; }
    if (e.key === 'Escape') { this.closePopovers(); return; }
    if ((e.key === 'Backspace' || e.key === 'Delete') && this.wouldDeleteMandatory(e.key)) { e.preventDefault(); this.flashLock('Mandatory field cannot be deleted.'); return; }
    const list = this.suggestions();
    if (this.showDropdown() && !this.datePickerCtx() && list.length > 0) {
      if (e.key === 'ArrowDown') { e.preventDefault(); this.activeIndex.set((this.activeIndex() + 1) % list.length); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); this.activeIndex.set((this.activeIndex() - 1 + list.length) % list.length); return; }
      if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); this.selectSuggestion(list[this.activeIndex()]); return; }
    }
    if (e.key === 'Enter' && this.isValid()) this.submitQuery();
  }
  onCut(e: ClipboardEvent): void { if (this.wouldDeleteMandatory('Cut')) { e.preventDefault(); this.flashLock('Mandatory field cannot be cut.'); } }
  private wouldDeleteMandatory(action: string): boolean {
    const el = this.queryInputRef?.nativeElement; if (!el) return false;
    let s = el.selectionStart ?? 0; let end = el.selectionEnd ?? s;
    if (s === end) { if (action === 'Backspace') s = Math.max(0, s - 1); else if (action === 'Delete') end = Math.min(this.query().length, end + 1); }
    return this.clauses().some(c => !c.removable && s < c.fieldEnd && end > c.fieldStart);
  }
  private flashLock(msg: string): void { this.lockNotice.set(msg); setTimeout(() => this.lockNotice.set(null), 2200); }
  updateSuggestions(): void {
    const el = this.queryInputRef?.nativeElement; const q = this.query();
    const res = this.engine().getSuggestions(q, el ? (el.selectionStart ?? q.length) : q.length);
    this.replaceStart = res.replaceStart; this.replaceEnd = res.replaceEnd;
    this.datePickerCtx.set(res.dateContext); this.activeIndex.set(0);
    this.showHelp.set(false); this.showPresetsDropdown.set(false); this.showSavePreset.set(false);
    if (res.dateContext) { const hook = this.datePickerConfig().onDatePickerOpen; if (hook && hook(res.dateContext) === false) { this.datePickerCtx.set(null); this.showDropdown.set(false); return; } }
    const slot = res.valueSlotContext; const loader = slot ? (slot.field.loadSuggestions || this.loadFieldSuggestions()) : null;
    if (slot && loader) {
      const id = ++this.reqSeq; this.loadingSuggestions.set(true); this.suggestions.set([]); this.showDropdown.set(true);
      Promise.resolve(loader({ field: slot.field, searchText: slot.filterText, currentQuery: q })).then(vals => {
        if (id !== this.reqSeq) return;
        const fmt = this.engine().formatValueSuggestions(slot.field, Array.isArray(vals) ? vals : [], slot.filterText);
        this.suggestions.set(fmt); this.loadingSuggestions.set(false); this.showDropdown.set(fmt.length > 0);
      }).catch(() => { if (id === this.reqSeq) { this.loadingSuggestions.set(false); this.showDropdown.set(false); } });
      return;
    }
    this.reqSeq++; this.loadingSuggestions.set(false); this.suggestions.set(res.suggestions);
    this.showDropdown.set(res.suggestions.length > 0 || res.dateContext !== null);
  }
  selectSuggestion(item: PrismQlSuggestion, e?: MouseEvent): void { e?.preventDefault(); this.insertText(item.insertValue + (item.insertValue.endsWith('(') ? '' : ' ')); }
  insertDateExpr(expr: string): void { this.suppressBlur = false; this.insertText(expr + ' '); }
  applySingleCalendarDate(): void { this.insertDateExpr(`"${this.singleCalendarDate()}"`); }
  applySingleTodayOffset(): void { const d = this.singleOffsetDays(); this.insertDateExpr(d === 0 ? 'TODAY' : `(TODAY ${this.singleOffsetSign()} ${d})`); }
  applyCustomRange(): void { const cfg = this.datePickerConfig(); const useStartCal = !cfg.showTodayOffset || (cfg.showCalendar && this.rangeStartMode() === 'calendar'); const useEndCal = !cfg.showTodayOffset || (cfg.showCalendar && this.rangeEndMode() === 'calendar'); const s = useStartCal ? `"${this.rangeStartDate()}"` : (this.rangeStartDays() === 0 ? 'TODAY' : `(TODAY ${this.rangeStartSign()} ${this.rangeStartDays()})`); const e = useEndCal ? `"${this.rangeEndDate()}"` : (this.rangeEndDays() === 0 ? 'TODAY' : `(TODAY ${this.rangeEndSign()} ${this.rangeEndDays()})`); this.insertDateExpr(`${s} AND ${e}`); }
  private insertText(ins: string): void { const q = this.query(); const after = q.slice(this.replaceEnd); const updated = q.slice(0, this.replaceStart) + ins + after; const pos = this.replaceStart + ins.length; this.query.set(updated); this.emitChange('input'); setTimeout(() => { const el = this.queryInputRef?.nativeElement; if (el) { el.focus(); el.setSelectionRange(pos, pos); this.syncScroll(); if (!after.trim()) this.updateSuggestions(); else this.closePopovers(); } }); }
  applyPreset(q: string): void { this.query.set(q); this.closePopovers(); this.ensureMandatoryClausesPresent(); this.emitChange("preset"); setTimeout(() => this.syncScroll()); }
  resetToDefaults(): void {
    const q = this.query();
    const mandatoryParts = this.clauses().filter(c => !c.removable).map(c => q.slice(c.clauseStart, c.clauseEnd).trim());
    const next = mandatoryParts.length ? mandatoryParts.join(' AND ') : this.buildMandatoryDefaults();
    this.query.set(next); this.closePopovers(); this.emitChange('reset'); setTimeout(() => this.syncScroll());
  }
  submitQuery(): void { if (!this.isValid()) return; this.closePopovers(); this.querySubmit.emit(this.buildEvent('api')); }
  toggleHelp(e: MouseEvent): void { e.preventDefault(); const hook = this.helpConfig().onHelpClick; if (hook && hook() === false) return; const n = !this.showHelp(); this.closePopovers(); this.showHelp.set(n); }
  togglePresetsDropdown(e: MouseEvent): void { e.preventDefault(); const n = !this.showPresetsDropdown(); this.closePopovers(); this.showPresetsDropdown.set(n); }
  toggleSavePreset(e: MouseEvent): void { e.preventDefault(); const n = !this.showSavePreset(); this.closePopovers(); if (n) { this.editingPresetId.set(null); this.newPresetLabel.set(''); this.newPresetDescription.set(''); this.newPresetIsDefault.set(false); this.newPresetIsShared.set(false); this.showSavePreset.set(true); } }
  startEditPreset(p: PrismQlPresetConfig, e: MouseEvent): void { e.stopPropagation(); e.preventDefault(); this.closePopovers(); this.editingPresetId.set(p.id); this.newPresetLabel.set(p.label); this.newPresetDescription.set(p.description || ''); this.newPresetIsDefault.set(!!p.isDefault); this.newPresetIsShared.set(!!p.isShared); this.showSavePreset.set(true); }
  cancelSavePreset(): void { this.showSavePreset.set(false); this.editingPresetId.set(null); }
  async saveCurrentAsPreset(): Promise<void> { const label = this.newPresetLabel().trim(); if (!label) return; const id = this.editingPresetId(); const existing = id ? this.presetsState().find(p => p.id === id) : undefined; const payload: PrismQlPresetConfig = { id: id || `preset-${Date.now()}`, label, description: this.newPresetDescription().trim() || undefined, query: existing?.query || this.query().trim(), removable: existing?.removable ?? true, isDefault: this.newPresetIsDefault(), isShared: this.newPresetIsShared() }; await this.savePresetInternal(payload, !!id); this.cancelSavePreset(); }
  async setAsDefault(id: string, e: MouseEvent): Promise<void> { e.stopPropagation(); const cb = this.setDefaultPresetCallback(); if (cb) await Promise.resolve(cb(id)); this.presetsState.update(list => list.map(p => ({ ...p, isDefault: p.id === id }))); }
  async removePreset(id: string, e: MouseEvent): Promise<void> { e.stopPropagation(); const cb = this.deletePresetCallback(); if (cb) await Promise.resolve(cb(id)); this.presetsState.update(list => list.filter(p => p.id !== id)); }
  keepPopoverOpen(e: MouseEvent): void { const tag = (e.target as HTMLElement)?.tagName; if (tag !== 'INPUT' && tag !== 'SELECT' && tag !== 'OPTION') e.preventDefault(); else this.suppressBlur = true; }
  onPopoverFocusIn(): void { this.suppressBlur = true; }
  closePopovers(): void { this.suppressBlur = false; this.showDropdown.set(false); this.datePickerCtx.set(null); this.showHelp.set(false); this.showPresetsDropdown.set(false); this.showSavePreset.set(false); }
  onBlur(): void { setTimeout(() => { if (!this.suppressBlur) this.closePopovers(); }, 160); }
  syncScroll(): void { const i = this.queryInputRef?.nativeElement; const b = this.backdropRef?.nativeElement; if (i && b) b.scrollLeft = i.scrollLeft; }
  onEditorMouseMove(e: MouseEvent): void {
    if ((e.target as HTMLElement)?.classList.contains('prismql-remove-btn')) return;
    const b = this.backdropRef?.nativeElement; const s = this.editorStackRef?.nativeElement; if (!b || !s) return;
    const sr = s.getBoundingClientRect(); const spans = b.querySelectorAll<HTMLElement>("[data-clause-idx]"); const cls = this.clauses();
    for (const sp of Array.from(spans)) { const r = sp.getBoundingClientRect(); if (e.clientX >= r.left - 2 && e.clientX <= r.right + 14) { const cl = cls[Number(sp.dataset["clauseIdx"])]; if (cl?.removable) { this.hoveredClause.set({ clause: cl, left: Math.min(Math.max(0, r.right - sr.left - 4), sr.width - 18) }); return; } } }
    this.hoveredClause.set(null);
  }
  removeClause(cl: PrismQlClauseRange, e: MouseEvent): void { e.preventDefault(); e.stopPropagation(); const q = this.query(); const upd = (q.slice(0, cl.removeStart) + q.slice(cl.removeEnd)).replace(/\(\s*\)/g, "").replace(/\s{2,}/g, " ").trim(); this.query.set(upd); this.hoveredClause.set(null); this.emitChange("remove"); }
  private buildEvent(source: PrismQlQueryChangeSource): PrismQlQueryChangeEvent { const v = this.validationResult(); return { rawQuery: this.query(), mappedQuery: v.mappedQuery, isValid: v.isValid, errors: v.errors, source }; }
  private emitChange(source: PrismQlQueryChangeSource): void { const ev = this.buildEvent(source); this.queryChange.emit(ev); for (const l of this.listeners) l(ev); }
  private esc(s: string): string { return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
}