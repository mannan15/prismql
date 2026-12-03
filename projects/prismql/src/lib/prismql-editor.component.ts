import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnInit,
  Output,
  TemplateRef,
  ViewChild,
  computed,
  inject,
  signal
} from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import {
  DEFAULT_PRISMQL_HELP_SECTIONS,
  DEFAULT_RANGE_DATE_PRESETS,
  DEFAULT_SINGLE_DATE_PRESETS,
  PrismQlClauseRange,
  PrismQlDatePickerConfig,
  PrismQlDatePickerContext,
  PrismQlEditorApi,
  PrismQlFieldConfig,
  PrismQlFieldSource,
  PrismQlHelpConfig,
  PrismQlLoadFieldsOptions,
  PrismQlLoadSuggestionsFn,
  PrismQlNewPresetInput,
  PrismQlPresetConfig,
  PrismQlPresetControlsConfig,
  PrismQlPresetLoadOptions,
  PrismQlPresetService,
  PrismQlPresetSource,
  PrismQlSuggestion,
  PrismQlSuggestionBinding,
  PrismQlSuggestionProvider,
  isFieldMandatory,
  matchesFieldKey,
  renderPrismQlMarkdown,
  resolveSuggestionBinding,
  resolveTodayOffset
} from './prismql.models';
import { PrismQlEngine } from './prismql-engine';

@Component({
  selector: 'prismql-editor',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="prismql-host relative">
      <div [class]="layoutWrapperClass()">
        <!-- Editor Input Shell -->
        <div
          [class]="
            !isValid() && query().trim().length > 0
              ? 'prismql-input-shell prismql-input-shell--error flex min-w-0 flex-1 items-center gap-2 px-3 py-2 transition'
              : 'prismql-input-shell flex min-w-0 flex-1 items-center gap-2 px-3 py-2 transition'
          "
        >
          <span
            [class]="
              !query().trim()
                ? 'flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-400'
                : isValid()
                  ? 'flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-700'
                  : 'flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-red-100 text-xs font-bold text-red-700'
            "
            [title]="isValid() ? 'Valid PrismQL syntax' : 'Syntax or validation error'"
          >
            {{ !query().trim() ? '○' : isValid() ? '✓' : '✕' }}
          </span>

          <div
            #editorStack
            class="prismql-stack"
            (mousemove)="onEditorMouseMove($event)"
            (mouseleave)="hoveredClause.set(null)"
          >
            <div #backdrop class="prismql-backdrop" [innerHTML]="highlightedHtml()" aria-hidden="true"></div>
            <input
              #queryInput
              type="text"
              class="prismql-input"
              [placeholder]="placeholder"
              [value]="query()"
              (input)="onRawInput($event)"
              (scroll)="syncScroll(); hoveredClause.set(null)"
              (keyup)="syncScroll()"
              (click)="updateSuggestions(); syncScroll()"
              (keydown)="onKeyDown($event)"
              (blur)="onBlur()"
              autocomplete="off"
              spellcheck="false"
            />
            @if (hoveredClause(); as hc) {
              <button
                type="button"
                class="prismql-remove-btn"
                [style.left.px]="hc.left"
                [title]="'Remove ' + hc.clause.fieldDisplayName + ' filter'"
                (mousedown)="removeClause(hc.clause, $event)"
              >
                ×
              </button>
            }
          </div>

          @if (effectiveHelpConfig().visible !== false) {
            <button
              type="button"
              (click)="toggleHelp($event)"
              [title]="effectiveHelpConfig().buttonTooltip || 'PrismQL syntax help'"
              [class]="
                showHelp()
                  ? 'prismql-help-btn prismql-help-btn--active flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold transition'
                  : 'prismql-help-btn flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold transition'
              "
            >
              ?
            </button>
          }

          <button
            type="button"
            [disabled]="isResetDisabled()"
            (click)="resetToMandatory()"
            class="prismql-reset-btn shrink-0 px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-45"
            [title]="isResetDisabled() ? 'Only mandatory filters are present' : 'Remove non-mandatory filters'"
          >
            Reset
          </button>

          <button
            type="button"
            [disabled]="!isValid()"
            (click)="submitQuery()"
            class="prismql-search-btn shrink-0 px-4 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-45"
          >
            Search
          </button>
        </div>

        <!-- Preset Controls -->
        @if (effectivePresetConfig().visible !== false) {
          <div [class]="presetContainerClass()">
            <div class="relative">
              <button
                type="button"
                (click)="togglePresetsDropdown($event)"
                [class]="presetDropdownBtnClass()"
                [title]="activePreset() ? 'Active preset: ' + activePreset()!.label : 'Saved query presets'"
              >
                <svg class="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path>
                </svg>
                @if (effectivePresetConfig().dropdownLabel) {
                  <span class="text-xs font-semibold">{{ effectivePresetConfig().dropdownLabel }}</span>
                }
                <svg class="h-3.5 w-3.5 shrink-0 opacity-60" viewBox="0 0 20 20" fill="currentColor">
                  <path fill-rule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clip-rule="evenodd" />
                </svg>
                @if (activePreset()) {
                  <span class="h-1.5 w-1.5 rounded-full bg-indigo-500"></span>
                }
              </button>

              @if (showPresetsDropdown()) {
                <div
                  [class]="
                    'prismql-popover absolute top-full z-40 mt-1.5 w-80 overflow-hidden ' +
                    (effectivePresetConfig().placement === 'left' ? 'left-0 ' : 'right-0 ') +
                    (effectivePresetConfig().popoverClass || '')
                  "
                  (mousedown)="keepPopoverOpen($event)"
                >
                  <div class="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-3.5 py-2">
                    <span class="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      Saved Presets ({{ presetList().length }})
                    </span>
                    <span class="text-[10px] text-slate-400">★ = Default</span>
                  </div>

                  @if (presetActionError()) {
                    <div class="border-b border-red-200 bg-red-50 px-3.5 py-2 text-[11px] font-medium text-red-700">
                      {{ presetActionError() }}
                    </div>
                  }

                  <ul class="max-h-72 divide-y divide-slate-100 overflow-y-auto py-1">
                    @for (preset of presetList(); track preset.id) {
                      <li
                        [class]="
                          activePreset()?.id === preset.id
                            ? 'flex items-start justify-between gap-2 bg-blue-50/80 px-3.5 py-2.5'
                            : 'flex items-start justify-between gap-2 px-3.5 py-2.5 hover:bg-slate-50/80'
                        "
                      >
                        <button type="button" (click)="applyPreset(preset)" class="min-w-0 flex-1 text-left">
                          <div class="flex flex-wrap items-center gap-1.5">
                            <span [class]="preset.isErrorDemo ? 'text-xs font-semibold text-red-600' : 'text-xs font-semibold'">
                              {{ preset.label }}
                            </span>
                            @if (isEffectiveDefaultPreset(preset)) {
                              <span class="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">Default</span>
                            }
                            @if (preset.isShared) {
                              <span class="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">Shared</span>
                            } @else {
                              <span class="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">Private</span>
                            }
                          </div>
                          @if (preset.description) {
                            <p class="mt-0.5 text-[11px] opacity-75">{{ preset.description }}</p>
                          }
                          <p class="mt-0.5 truncate font-mono text-[11px] opacity-55">{{ preset.query }}</p>
                        </button>

                        <div class="flex shrink-0 items-center gap-0.5 pt-0.5">
                          @if (effectivePresetConfig().allowSetDefault !== false && !preset.isErrorDemo) {
                            <button
                              type="button"
                              (click)="setAsDefault(preset.id, $event)"
                              [class]="
                                isEffectiveDefaultPreset(preset)
                                  ? 'rounded p-1 text-xs text-amber-500'
                                  : 'rounded p-1 text-xs text-slate-300 hover:text-amber-500'
                              "
                              title="Set as default preset"
                            >
                              ★
                            </button>
                          }
                          @if (effectivePresetConfig().allowEdit !== false) {
                            <button
                              type="button"
                              (click)="startEditPreset(preset, $event)"
                              class="rounded p-1 text-xs text-slate-400 hover:bg-blue-50 hover:text-blue-600"
                              title="Edit preset"
                            >
                              ✎
                            </button>
                          }
                          @if (effectivePresetConfig().allowDelete !== false && preset.removable !== false) {
                            <button
                              type="button"
                              (click)="removePreset(preset, $event)"
                              class="rounded p-1 text-xs font-bold text-slate-400 hover:bg-red-50 hover:text-red-600"
                              title="Delete preset"
                            >
                              ×
                            </button>
                          }
                        </div>
                      </li>
                    } @empty {
                      <li class="px-3.5 py-4 text-center text-xs text-slate-400">No presets saved yet.</li>
                    }
                  </ul>
                </div>
              }
            </div>

            @if (effectivePresetConfig().allowSave !== false) {
              <div class="relative">
                <button
                  type="button"
                  (click)="toggleSavePreset($event)"
                  [disabled]="!editingPresetId() && (!isValid() || !query().trim())"
                  [class]="presetSaveBtnClass()"
                  title="Save current query as preset"
                >
                  <svg class="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path>
                    <line x1="12" y1="7" x2="12" y2="13"></line>
                    <line x1="9" y1="10" x2="15" y2="10"></line>
                  </svg>
                  @if (effectivePresetConfig().saveButtonLabel) {
                    <span class="text-xs font-semibold">{{ effectivePresetConfig().saveButtonLabel }}</span>
                  }
                </button>

                @if (showSavePreset()) {
                  <div
                    [class]="
                      'prismql-popover absolute top-full z-40 mt-1.5 w-80 p-4 ' +
                      (effectivePresetConfig().placement === 'left' ? 'left-0 ' : 'right-0 ') +
                      (effectivePresetConfig().popoverClass || '')
                    "
                    (mousedown)="keepPopoverOpen($event)"
                  >
                    <div class="mb-3 flex items-center justify-between border-b border-slate-100 pb-2">
                      <h3 class="text-sm font-semibold">{{ editingPresetId() ? 'Edit Preset' : 'Save Query Preset' }}</h3>
                      <button type="button" (click)="cancelSavePreset()" class="text-xs opacity-60 hover:opacity-100">✕</button>
                    </div>

                    @if (presetFormError()) {
                      <div class="mb-3 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs text-red-700">
                        {{ presetFormError() }}
                      </div>
                    }

                    <div class="space-y-3">
                      <div>
                        <label class="mb-1 block text-xs font-semibold">Preset Name</label>
                        <input
                          type="text"
                          [value]="newPresetLabel()"
                          (input)="onPresetLabelInput($event)"
                          (keydown.enter)="saveCurrentAsPreset()"
                          (keydown.escape)="cancelSavePreset()"
                          placeholder="e.g. High-Priority CORE Tickets"
                          class="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:border-blue-500"
                        />
                      </div>

                      <div>
                        <label class="mb-1 block text-xs font-semibold">Description</label>
                        <input
                          type="text"
                          [value]="newPresetDescription()"
                          (input)="onPresetDescriptionInput($event)"
                          (keydown.enter)="saveCurrentAsPreset()"
                          (keydown.escape)="cancelSavePreset()"
                          placeholder="Short description of this filter..."
                          class="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:border-blue-500"
                        />
                      </div>

                      <div class="rounded-lg bg-slate-50 p-2 font-mono text-[11px] text-slate-600">
                        <div class="mb-0.5 font-sans text-[10px] font-semibold uppercase tracking-wider text-slate-400">Query</div>
                        <div class="break-all">{{ editingPresetQuery() || query() }}</div>
                      </div>

                      <div class="space-y-2 pt-0.5">
                        @if (effectivePresetConfig().allowSetDefault !== false) {
                          <label class="flex cursor-pointer items-start gap-2 text-xs">
                            <input
                              type="checkbox"
                              [checked]="newPresetIsDefault()"
                              (change)="onPresetDefaultChange($event)"
                              class="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
                            />
                            <span>
                              <span class="font-semibold">Set as default</span>
                              <span class="block text-[11px] opacity-65">Auto-load this query on startup.</span>
                            </span>
                          </label>
                        }
                        @if (effectivePresetConfig().allowShare !== false) {
                          <label class="flex cursor-pointer items-start gap-2 text-xs">
                            <input
                              type="checkbox"
                              [checked]="newPresetIsShared()"
                              (change)="onPresetSharedChange($event)"
                              class="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
                            />
                            <span>
                              <span class="font-semibold">Make shareable ({{ newPresetIsShared() ? 'Shared' : 'Private' }})</span>
                              <span class="block text-[11px] opacity-65">Checked = visible to team; unchecked = private.</span>
                            </span>
                          </label>
                        }
                      </div>

                      <div class="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
                        <button type="button" (click)="cancelSavePreset()" class="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50">
                          Cancel
                        </button>
                        <button
                          type="button"
                          (click)="saveCurrentAsPreset()"
                          class="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                        >
                          {{ editingPresetId() ? 'Update Preset' : 'Save Preset' }}
                        </button>
                      </div>
                    </div>
                  </div>
                }
              </div>
            }
          </div>
        }
      </div>

      <!-- Autocomplete Dropdown -->
      @if (showDropdown() && !datePickerCtx() && (suggestions().length > 0 || loadingSuggestions())) {
        <ul class="prismql-popover absolute left-0 right-0 top-full z-30 mt-1.5 max-h-60 overflow-y-auto py-1.5">
          @if (loadingSuggestions()) {
            <li class="px-3.5 py-2 text-xs text-slate-400">Loading suggestions...</li>
          }
          @for (item of suggestions(); track item.label + item.category; let i = $index) {
            <li
              [class]="
                i === activeIndex()
                  ? 'flex cursor-pointer items-center justify-between bg-blue-50 px-3.5 py-2 text-sm text-blue-700'
                  : 'flex cursor-pointer items-center justify-between px-3.5 py-2 text-sm hover:bg-slate-50'
              "
              (mousedown)="selectSuggestion(item, $event)"
            >
              <span class="font-mono font-medium">{{ item.label }}</span>
              <span class="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium uppercase text-slate-500">
                {{ item.detail || item.category }}
              </span>
            </li>
          }
        </ul>
      }

      <!-- Calendar & TODAY +/- N Date Picker -->
      @if (showDropdown() && datePickerCtx(); as dctx) {
        <div
          class="prismql-popover absolute left-0 top-full z-30 mt-1.5 w-full max-w-lg p-4"
          (mousedown)="keepPopoverOpen($event)"
        >
          <div class="mb-3 flex items-center justify-between border-b border-slate-100 pb-2">
            <div>
              <h3 class="text-sm font-semibold">
                {{ dctx.mode === 'range' ? 'Select Date Range (BETWEEN)' : 'Select Date Value' }}
              </h3>
              <p class="text-xs opacity-65">
                Field: <span class="font-mono font-medium text-blue-600">{{ dctx.field.displayName }}</span>
              </p>
            </div>
            <button type="button" (click)="closePopovers()" class="text-xs opacity-60 hover:opacity-100">Esc</button>
          </div>

          @if (dctx.mode === 'single') {
            <div class="space-y-4">
              @if (effectiveDatePickerConfig().showQuickPresets !== false) {
                <div>
                  <div class="mb-1.5 text-[11px] font-semibold uppercase tracking-wider opacity-60">Quick Options</div>
                  <div class="flex flex-wrap gap-1.5">
                    @for (opt of activeSingleDatePresets(); track opt.label) {
                      <button
                        type="button"
                        (click)="insertDateExpr(opt.expr)"
                        class="rounded-lg border border-purple-200 bg-purple-50 px-2.5 py-1 font-mono text-xs font-medium text-purple-700 hover:bg-purple-100"
                      >
                        {{ opt.label }}
                      </button>
                    }
                  </div>
                </div>
              }

              <div class="grid gap-3 sm:grid-cols-2">
                @if (effectiveDatePickerConfig().showCalendar !== false) {
                  <div class="rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <label class="mb-1.5 block text-xs font-semibold text-slate-700">Calendar Date</label>
                    <div class="flex gap-2">
                      <input
                        type="date"
                        [attr.min]="effectiveDatePickerConfig().minDate || null"
                        [attr.max]="effectiveDatePickerConfig().maxDate || null"
                        [value]="singleCalendarDate()"
                        (input)="onSingleCalendarDateInput($event)"
                        class="w-full rounded-md border border-slate-300 bg-white px-2 py-1 font-mono text-xs text-slate-800"
                      />
                      <button
                        type="button"
                        (click)="applySingleCalendarDate()"
                        class="shrink-0 rounded-md bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-700"
                      >
                        Use
                      </button>
                    </div>
                  </div>
                }

                @if (effectiveDatePickerConfig().showTodayOffset !== false) {
                  <div class="rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <label class="mb-1.5 block text-xs font-semibold text-slate-700">TODAY ± Days</label>
                    <div class="flex items-center gap-1.5">
                      <span class="font-mono text-xs font-bold text-purple-700">TODAY</span>
                      <select
                        [value]="singleOffsetSign()"
                        (change)="onSingleOffsetSignChange($event)"
                        class="rounded-md border border-slate-300 bg-white px-1.5 py-1 font-mono text-xs text-slate-800"
                      >
                        <option value="-">-</option>
                        <option value="+">+</option>
                      </select>
                      <input
                        type="number"
                        min="0"
                        [value]="'' + singleOffsetDays()"
                        (input)="onSingleOffsetDaysInput($event)"
                        class="w-16 rounded-md border border-slate-300 bg-white px-2 py-1 font-mono text-xs text-slate-800"
                      />
                      <button
                        type="button"
                        (click)="applySingleTodayOffset()"
                        class="shrink-0 rounded-md bg-purple-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-purple-700"
                      >
                        Use
                      </button>
                    </div>
                    <p class="mt-1.5 text-[11px] text-slate-500">
                      Resolves to <span class="font-mono font-semibold text-slate-700">{{ singleOffsetPreview() }}</span>
                    </p>
                  </div>
                }
              </div>
            </div>
          } @else {
            <div class="space-y-4">
              @if (effectiveDatePickerConfig().showQuickPresets !== false) {
                <div>
                  <div class="mb-1.5 text-[11px] font-semibold uppercase tracking-wider opacity-60">Quick Ranges</div>
                  <div class="flex flex-wrap gap-1.5">
                    @for (opt of activeRangeDatePresets(); track opt.label) {
                      <button
                        type="button"
                        (click)="insertDateExpr(opt.expr)"
                        class="rounded-lg border border-purple-200 bg-purple-50 px-2.5 py-1 font-mono text-xs font-medium text-purple-700 hover:bg-purple-100"
                      >
                        {{ opt.label }}
                      </button>
                    }
                  </div>
                </div>
              }

              <div class="grid gap-3 sm:grid-cols-2">
                <div class="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div class="flex items-center justify-between">
                    <span class="text-xs font-semibold text-slate-700">Start Date</span>
                    @if (effectiveDatePickerConfig().showCalendar !== false && effectiveDatePickerConfig().showTodayOffset !== false) {
                      <select
                        [value]="rangeStartMode()"
                        (change)="onRangeStartModeChange($event)"
                        class="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[11px] text-slate-800"
                      >
                        <option value="today">TODAY ± N</option>
                        <option value="calendar">Calendar</option>
                      </select>
                    }
                  </div>
                  @if (rangeStartMode() === 'calendar' || effectiveDatePickerConfig().showTodayOffset === false) {
                    <input
                      type="date"
                      [attr.min]="effectiveDatePickerConfig().minDate || null"
                      [attr.max]="effectiveDatePickerConfig().maxDate || null"
                      [value]="rangeStartDate()"
                      (input)="onRangeStartDateInput($event)"
                      class="w-full rounded-md border border-slate-300 bg-white px-2 py-1 font-mono text-xs text-slate-800"
                    />
                  } @else {
                    <div class="flex items-center gap-1">
                      <span class="font-mono text-xs font-bold text-purple-700">TODAY</span>
                      <select
                        [value]="rangeStartSign()"
                        (change)="onRangeStartSignChange($event)"
                        class="rounded border border-slate-300 bg-white px-1 py-1 font-mono text-xs text-slate-800"
                      >
                        <option value="-">-</option>
                        <option value="+">+</option>
                      </select>
                      <input
                        type="number"
                        min="0"
                        [value]="'' + rangeStartDays()"
                        (input)="onRangeStartDaysInput($event)"
                        class="w-16 rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs text-slate-800"
                      />
                    </div>
                  }
                </div>

                <div class="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div class="flex items-center justify-between">
                    <span class="text-xs font-semibold text-slate-700">End Date</span>
                    @if (effectiveDatePickerConfig().showCalendar !== false && effectiveDatePickerConfig().showTodayOffset !== false) {
                      <select
                        [value]="rangeEndMode()"
                        (change)="onRangeEndModeChange($event)"
                        class="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[11px] text-slate-800"
                      >
                        <option value="today">TODAY ± N</option>
                        <option value="calendar">Calendar</option>
                      </select>
                    }
                  </div>
                  @if (rangeEndMode() === 'calendar' || effectiveDatePickerConfig().showTodayOffset === false) {
                    <input
                      type="date"
                      [attr.min]="effectiveDatePickerConfig().minDate || null"
                      [attr.max]="effectiveDatePickerConfig().maxDate || null"
                      [value]="rangeEndDate()"
                      (input)="onRangeEndDateInput($event)"
                      class="w-full rounded-md border border-slate-300 bg-white px-2 py-1 font-mono text-xs text-slate-800"
                    />
                  } @else {
                    <div class="flex items-center gap-1">
                      <span class="font-mono text-xs font-bold text-purple-700">TODAY</span>
                      <select
                        [value]="rangeEndSign()"
                        (change)="onRangeEndSignChange($event)"
                        class="rounded border border-slate-300 bg-white px-1 py-1 font-mono text-xs text-slate-800"
                      >
                        <option value="-">-</option>
                        <option value="+">+</option>
                      </select>
                      <input
                        type="number"
                        min="0"
                        [value]="'' + rangeEndDays()"
                        (input)="onRangeEndDaysInput($event)"
                        class="w-16 rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs text-slate-800"
                      />
                    </div>
                  }
                </div>
              </div>

              <div class="flex justify-end">
                <button
                  type="button"
                  (click)="applyCustomRange()"
                  class="rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  Insert Range
                </button>
              </div>
            </div>
          }
        </div>
      }

      <!-- Customizable Help Popover -->
      @if (showHelp()) {
        <div
          class="prismql-popover absolute right-0 top-full z-40 mt-1.5 max-h-[28rem] w-full max-w-xl overflow-y-auto p-4"
          (mousedown)="keepPopoverOpen($event)"
        >
          <div class="mb-3 flex items-center justify-between border-b border-slate-100 pb-2">
            <h3 class="text-sm font-semibold">{{ effectiveHelpConfig().title || 'How to Use PrismQL' }}</h3>
            <button type="button" (click)="showHelp.set(false)" class="text-xs opacity-60 hover:opacity-100">Close</button>
          </div>

          @if (showDefaultHelpSections()) {
            <div class="grid gap-3 text-xs sm:grid-cols-2">
              @for (sec of defaultHelpSections; track sec.title) {
                <div class="space-y-1 rounded-lg bg-slate-50 p-2.5 text-slate-700">
                  <div class="font-semibold text-slate-800">{{ sec.title }}</div>
                  @if (sec.description) {
                    <p>{{ sec.description }}</p>
                  }
                  @if (sec.bullets; as bullets) {
                    @if (bullets.length > 0) {
                      <ul class="list-disc space-y-0.5 pl-4">
                        @for (b of bullets; track b) {
                          <li>{{ b }}</li>
                        }
                      </ul>
                    }
                  }
                  @if (sec.example) {
                    <code class="block rounded bg-white px-2 py-1 font-mono text-[11px] text-slate-700">{{ sec.example }}</code>
                  }
                </div>
              }
            </div>
          }

          @if (customHelpTemplate) {
            <div [class]="showDefaultHelpSections() ? 'mt-3 border-t border-slate-200 pt-3' : ''">
              <ng-container [ngTemplateOutlet]="customHelpTemplate"></ng-container>
            </div>
          }

          @if (customHelpHtml(); as helpHtml) {
            <div
              [class]="showDefaultHelpSections() ? 'mt-3 space-y-2 border-t border-slate-200 pt-3 text-xs' : 'space-y-2 text-xs'"
              [innerHTML]="helpHtml"
            ></div>
          }

          @if (customHelpSections().length > 0) {
            <div
              [class]="
                showDefaultHelpSections()
                  ? 'mt-3 grid gap-3 border-t border-slate-200 pt-3 text-xs sm:grid-cols-2'
                  : 'grid gap-3 text-xs sm:grid-cols-2'
              "
            >
              @for (sec of customHelpSections(); track sec.title) {
                <div class="space-y-1 rounded-lg bg-slate-50 p-2.5 text-slate-700">
                  <div class="font-semibold text-slate-800">{{ sec.title }}</div>
                  @if (sec.description) {
                    <p>{{ sec.description }}</p>
                  }
                  @if (sec.bullets; as bullets) {
                    @if (bullets.length > 0) {
                      <ul class="list-disc space-y-0.5 pl-4">
                        @for (b of bullets; track b) {
                          <li>{{ b }}</li>
                        }
                      </ul>
                    }
                  }
                  @if (sec.example) {
                    <code class="block rounded bg-white px-2 py-1 font-mono text-[11px] text-slate-700">{{ sec.example }}</code>
                  }
                </div>
              }
            </div>
          }

          @if (effectiveHelpConfig().documentUrl; as docUrl) {
            <div class="mt-3 flex justify-end border-t border-slate-100 pt-2">
              <a [href]="docUrl" target="_blank" rel="noopener noreferrer" class="text-xs font-semibold text-blue-600 hover:underline">
                {{ effectiveHelpConfig().documentLinkLabel || 'Open full documentation ↗' }}
              </a>
            </div>
          }
        </div>
      }

      @if (errors().length > 0) {
        <div class="mt-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700">
          @for (err of errors(); track err.message + err.start) {
            <div class="flex items-start gap-1.5">
              <span class="font-bold">•</span>
              <span>{{ err.message }}</span>
            </div>
          }
        </div>
      }
    </div>
  `,
  styles: [`
    :host {
      display: block;
      --prismql-bg: #ffffff;
      --prismql-text: #0f172a;
      --prismql-border: #cbd5e1;
      --prismql-focus-border: #3b82f6;
      --prismql-focus-ring: rgba(59, 130, 246, 0.16);
      --prismql-radius: 12px;
      --prismql-popover-bg: #ffffff;
      --prismql-popover-text: #0f172a;
      --prismql-popover-border: #e2e8f0;
      --prismql-btn-bg: #f8fafc;
      --prismql-btn-text: #334155;
      --prismql-btn-border: #e2e8f0;
      --prismql-primary-bg: #2563eb;
      --prismql-primary-text: #ffffff;
      --prismql-preset-bg: #ffffff;
      --prismql-preset-text: #334155;
      --prismql-preset-border: #cbd5e1;
      --prismql-tok-field: #1d4ed8;
      --prismql-tok-operator: #b45309;
      --prismql-tok-string: #15803d;
      --prismql-tok-value: #0f766e;
      --prismql-tok-keyword: #7e22ce;
      --prismql-tok-paren: #64748b;
    }

    .prismql-input-shell {
      background: var(--prismql-bg);
      color: var(--prismql-text);
      border: 1px solid var(--prismql-border);
      border-radius: var(--prismql-radius);
      box-shadow: 0 1px 2px rgba(15, 23, 42, 0.05);
    }

    .prismql-input-shell:focus-within {
      border-color: var(--prismql-focus-border);
      box-shadow: 0 0 0 4px var(--prismql-focus-ring);
    }

    .prismql-input-shell--error {
      border: 2px solid #f87171;
      box-shadow: 0 0 0 4px rgba(248, 113, 113, 0.18);
    }

    .prismql-popover {
      background: var(--prismql-popover-bg);
      color: var(--prismql-popover-text);
      border: 1px solid var(--prismql-popover-border);
      border-radius: var(--prismql-radius);
      box-shadow: 0 18px 36px -10px rgba(15, 23, 42, 0.2);
    }

    .prismql-help-btn {
      background: var(--prismql-btn-bg);
      color: var(--prismql-btn-text);
      border: 1px solid var(--prismql-btn-border);
    }

    .prismql-help-btn--active {
      background: var(--prismql-primary-bg);
      color: var(--prismql-primary-text);
      border-color: var(--prismql-primary-bg);
    }

    .prismql-reset-btn {
      background: var(--prismql-btn-bg);
      color: var(--prismql-btn-text);
      border: 1px solid var(--prismql-btn-border);
      border-radius: calc(var(--prismql-radius) - 4px);
    }

    .prismql-search-btn {
      background: var(--prismql-primary-bg);
      color: var(--prismql-primary-text);
      border-radius: calc(var(--prismql-radius) - 4px);
    }

    .prismql-preset-btn {
      background: var(--prismql-preset-bg);
      color: var(--prismql-preset-text);
      border: 1px solid var(--prismql-preset-border);
      border-radius: var(--prismql-radius);
    }

    .prismql-stack {
      position: relative;
      flex: 1;
      min-width: 0;
      overflow: visible;
    }

    .prismql-backdrop,
    .prismql-input {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 14px;
      line-height: 24px;
      padding: 4px 0;
      width: 100%;
      box-sizing: border-box;
      white-space: pre;
    }

    .prismql-backdrop {
      position: absolute;
      inset: 0;
      color: var(--prismql-text);
      pointer-events: none;
      overflow: hidden;
    }

    .prismql-input {
      position: relative;
      background: transparent;
      border: none;
      outline: none;
      color: transparent;
      caret-color: var(--prismql-text);
    }

    .prismql-input::placeholder { color: #94a3b8; }
    .prismql-input::selection { background: rgba(37, 99, 235, 0.22); }

    :host ::ng-deep .jql-tok-field { color: var(--prismql-tok-field); }
    :host ::ng-deep .jql-tok-operator { color: var(--prismql-tok-operator); }
    :host ::ng-deep .jql-tok-string { color: var(--prismql-tok-string); }
    :host ::ng-deep .jql-tok-value { color: var(--prismql-tok-value); }
    :host ::ng-deep .jql-tok-keyword { color: var(--prismql-tok-keyword); }
    :host ::ng-deep .jql-tok-paren { color: var(--prismql-tok-paren); }
    :host ::ng-deep .jql-tok-plain { color: var(--prismql-text); }

    :host ::ng-deep .jql-err-mark {
      text-decoration: wavy underline #dc2626;
      text-underline-offset: 3px;
      background: rgba(220, 38, 38, 0.1);
      border-radius: 2px;
    }

    .prismql-remove-btn {
      position: absolute;
      top: -8px;
      z-index: 25;
      width: 17px;
      height: 17px;
      padding: 0;
      border: none;
      border-radius: 50%;
      background: #64748b;
      color: #fff;
      font-size: 12px;
      line-height: 17px;
      text-align: center;
      cursor: pointer;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
    }

    .prismql-remove-btn:hover { background: #dc2626; }
  `]
})
export class PrismQlEditorComponent implements OnInit {
  private readonly sanitizer = inject(DomSanitizer);

  @ViewChild('queryInput') queryInputRef!: ElementRef<HTMLInputElement>;
  @ViewChild('backdrop') backdropRef!: ElementRef<HTMLDivElement>;
  @ViewChild('editorStack') editorStackRef!: ElementRef<HTMLDivElement>;

  @Input() set fields(val: PrismQlFieldConfig[]) {
    this.fieldList.set(Array.isArray(val) ? [...val] : []);
  }

  @Input() set presets(val: PrismQlPresetConfig[]) {
    this.presetList.set(Array.isArray(val) ? [...val] : []);
  }

  @Input() set defaultPresetId(val: string | null | undefined) {
    this.defaultPresetOverride.set(val ?? null);
  }

  @Input() set customHelp(val: Partial<PrismQlHelpConfig> | undefined) {
    if (val) this.helpConfig.update(prev => ({ ...prev, ...val }));
  }

  @Input() customHelpTemplate?: TemplateRef<unknown>;

  @Input() set datePickerConfig(val: Partial<PrismQlDatePickerConfig> | undefined) {
    if (val) this.datePickerState.update(prev => ({ ...prev, ...val }));
  }

  @Input() set presetConfig(val: Partial<PrismQlPresetControlsConfig> | undefined) {
    if (val) this.presetState.update(prev => ({ ...prev, ...val }));
  }

  @Input() placeholder = 'e.g. Project = "CORE" AND "Created Date" BETWEEN (TODAY - 7) AND TODAY';

  @Output() readonly ready = new EventEmitter<PrismQlEditorApi>();
  @Output() readonly queryChange = new EventEmitter<string>();
  @Output() readonly search = new EventEmitter<string>();
  @Output() readonly presetApplied = new EventEmitter<PrismQlPresetConfig>();

  readonly fieldList = signal<PrismQlFieldConfig[]>([]);
  readonly presetList = signal<PrismQlPresetConfig[]>([]);
  readonly defaultPresetOverride = signal<string | null>(null);
  readonly query = signal<string>('');

  readonly defaultHelpSections = DEFAULT_PRISMQL_HELP_SECTIONS;
  private readonly helpConfig = signal<PrismQlHelpConfig>({
    visible: true,
    title: 'How to Use PrismQL',
    buttonTooltip: 'PrismQL syntax help'
  });

  private readonly datePickerState = signal<PrismQlDatePickerConfig>({
    showCalendar: true,
    showTodayOffset: true,
    showQuickPresets: true
  });

  private readonly presetState = signal<PrismQlPresetControlsConfig>({
    visible: true,
    allowSave: true,
    allowEdit: true,
    allowDelete: true,
    allowSetDefault: true,
    allowShare: true,
    placement: 'right',
    align: 'end',
    minNameLength: 2,
    maxNameLength: 60,
    maxDescriptionLength: 160,
    allowDuplicateNames: false
  });

  readonly effectiveHelpConfig = computed(() => this.helpConfig());
  readonly effectiveDatePickerConfig = computed(() => this.datePickerState());
  readonly effectivePresetConfig = computed(() => this.presetState());

  readonly showDropdown = signal(false);
  readonly showHelp = signal(false);
  readonly showPresetsDropdown = signal(false);
  readonly showSavePreset = signal(false);
  readonly loadingSuggestions = signal(false);
  readonly suggestions = signal<PrismQlSuggestion[]>([]);
  readonly datePickerCtx = signal<PrismQlDatePickerContext | null>(null);
  readonly activeIndex = signal(0);
  readonly hoveredClause = signal<{ clause: PrismQlClauseRange; left: number } | null>(null);

  readonly editingPresetId = signal<string | null>(null);
  readonly editingPresetQuery = signal('');
  readonly newPresetLabel = signal('');
  readonly newPresetDescription = signal('');
  readonly newPresetIsDefault = signal(false);
  readonly newPresetIsShared = signal(false);
  readonly presetFormError = signal<string | null>(null);
  readonly presetActionError = signal<string | null>(null);

  readonly todayIso = resolveTodayOffset(0);
  readonly singleCalendarDate = signal(this.todayIso);
  readonly singleOffsetSign = signal<'+' | '-'>('-');
  readonly singleOffsetDays = signal(7);
  readonly rangeStartMode = signal<'today' | 'calendar'>('today');
  readonly rangeStartDate = signal(resolveTodayOffset(-7));
  readonly rangeStartSign = signal<'+' | '-'>('-');
  readonly rangeStartDays = signal(7);
  readonly rangeEndMode = signal<'today' | 'calendar'>('today');
  readonly rangeEndDate = signal(this.todayIso);
  readonly rangeEndSign = signal<'+' | '-'>('+');
  readonly rangeEndDays = signal(0);

  private suggestionBindings = new Map<string, PrismQlSuggestionBinding>();
  private presetService: PrismQlPresetService | null = null;
  private replaceStart = 0;
  private replaceEnd = 0;
  private suppressBlur = false;
  private suggestionReqId = 0;

  readonly engine = computed(() => new PrismQlEngine(this.fieldList()));
  readonly validationResult = computed(() => this.engine().validateAndMap(this.query()));
  readonly isValid = computed(() => this.validationResult().isValid);
  readonly errors = computed(() => this.validationResult().errors);
  readonly mappedQuery = computed(() => this.validationResult().mappedQuery);
  readonly clauses = computed(() => this.engine().getClauseRanges(this.query()));

  readonly activePreset = computed(() => {
    const q = this.query().trim();
    return this.presetList().find(p => p.query.trim() === q);
  });

  readonly isResetDisabled = computed(() => {
    const q = this.query().trim();
    if (!q) return true;
    const hasOrderBy = /\border\s+by\b/i.test(q);
    const hasNonMandatory = this.clauses().some(c => c.removable);
    return !hasOrderBy && !hasNonMandatory;
  });

  readonly customHelpSections = computed(() => this.effectiveHelpConfig().sections ?? []);
  readonly hasCustomHelpDoc = computed(() => {
    const cfg = this.effectiveHelpConfig();
    return Boolean(cfg.customHtml || cfg.customMarkdown || (cfg.sections && cfg.sections.length > 0) || this.customHelpTemplate);
  });
  readonly showDefaultHelpSections = computed(
    () => !this.hasCustomHelpDoc() || this.effectiveHelpConfig().mode === 'append'
  );
  readonly customHelpHtml = computed<SafeHtml | null>(() => {
    const cfg = this.effectiveHelpConfig();
    if (cfg.customHtml) return this.sanitizer.bypassSecurityTrustHtml(cfg.customHtml);
    if (cfg.customMarkdown) return this.sanitizer.bypassSecurityTrustHtml(renderPrismQlMarkdown(cfg.customMarkdown));
    return null;
  });

  readonly activeSingleDatePresets = computed(
    () => this.effectiveDatePickerConfig().singlePresets ?? DEFAULT_SINGLE_DATE_PRESETS
  );
  readonly activeRangeDatePresets = computed(
    () => this.effectiveDatePickerConfig().rangePresets ?? DEFAULT_RANGE_DATE_PRESETS
  );
  readonly singleOffsetPreview = computed(() =>
    resolveTodayOffset((this.singleOffsetSign() === '-' ? -1 : 1) * this.singleOffsetDays())
  );

  readonly layoutWrapperClass = computed(() => {
    const p = this.effectivePresetConfig().placement || 'right';
    if (p === 'left') return 'flex flex-row-reverse items-stretch gap-2';
    if (p === 'top') return 'flex flex-col-reverse gap-2';
    if (p === 'bottom') return 'flex flex-col gap-2';
    return 'flex flex-row items-stretch gap-2';
  });

  readonly presetContainerClass = computed(() => {
    const cfg = this.effectivePresetConfig();
    const isRow = cfg.placement === 'top' || cfg.placement === 'bottom';
    const align = cfg.align === 'start' ? 'justify-start' : cfg.align === 'between' ? 'justify-between' : 'justify-end';
    return `flex shrink-0 items-stretch gap-1.5 ${isRow ? `w-full ${align}` : ''} ${cfg.containerClass || ''}`;
  });

  readonly presetDropdownBtnClass = computed(
    () => `prismql-preset-btn flex h-full items-center justify-center gap-1.5 px-2.5 py-2 shadow-sm transition hover:opacity-90 ${this.effectivePresetConfig().dropdownButtonClass || ''}`
  );

  readonly presetSaveBtnClass = computed(
    () => `prismql-preset-btn flex h-full items-center justify-center gap-1.5 px-2.5 py-2 shadow-sm transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45 ${this.effectivePresetConfig().saveButtonClass || ''}`
  );

  readonly highlightedHtml = computed<SafeHtml>(() => {
    const q = this.query();
    if (!q) return this.sanitizer.bypassSecurityTrustHtml('');
    const tokens = this.engine().getHighlightTokens(q);
    const activeErrors = this.errors().filter(e => e.end > e.start);
    const currentClauses = this.clauses();

    let html = '';
    let cursor = 0;
    for (const tok of tokens) {
      if (tok.start > cursor) html += this.escapeHtml(q.slice(cursor, tok.start));
      const hasError = activeErrors.some(e => tok.start < e.end && tok.end > e.start);
      const clause = tok.category === 'field' ? currentClauses.find(c => c.removable && c.fieldStart === tok.start) : undefined;
      const cls = `jql-tok-${tok.category}${hasError ? ' jql-err-mark' : ''}`;
      const attr = clause ? ` data-clause-idx="${clause.index}"` : '';
      html += `<span class="${cls}"${attr}>${this.escapeHtml(q.slice(tok.start, tok.end))}</span>`;
      cursor = tok.end;
    }
    if (cursor < q.length) html += this.escapeHtml(q.slice(cursor));
    return this.sanitizer.bypassSecurityTrustHtml(html);
  });

  private readonly api: PrismQlEditorApi = {
    loadFields: async (source: PrismQlFieldSource, options?: PrismQlLoadFieldsOptions) => {
      const loaded = typeof source === 'function' ? await source() : source;
      this.fieldList.set([...loaded]);
      if (options?.resetQueryToDefaults || (!options?.preserveExistingQuery && !this.query().trim())) {
        const def = this.resolveDefaultPreset()?.query ?? this.buildMandatoryDefaultsQuery();
        this.setQueryInternal(def);
      }
    },
    getFields: () => this.fieldList(),
    registerSuggestionProvider: (fieldKey: string, provider: PrismQlSuggestionProvider, methodName?: string) => {
      this.suggestionBindings.set(fieldKey.trim().toLowerCase(), { provider, methodName });
    },
    setQuery: (q: string) => this.setQueryInternal(q),
    getQuery: () => this.query(),
    getMappedQuery: () => this.mappedQuery(),
    validate: () => this.validationResult(),
    reset: () => this.resetToMandatory(),
    configureHelp: (cfg: Partial<PrismQlHelpConfig>) => this.helpConfig.update(prev => ({ ...prev, ...cfg })),
    configureDatePicker: (cfg: Partial<PrismQlDatePickerConfig>) => this.datePickerState.update(prev => ({ ...prev, ...cfg })),
    configurePresets: (cfg: Partial<PrismQlPresetControlsConfig>) => this.presetState.update(prev => ({ ...prev, ...cfg })),
    setPresetService: async (service: PrismQlPresetService, options?: PrismQlPresetLoadOptions) => {
      this.presetService = service;
      await this.loadPresetsInternal(service, options);
    },
    loadPresets: async (source: PrismQlPresetSource, options?: PrismQlPresetLoadOptions) => {
      await this.loadPresetsInternal(source, options);
    },
    setDefaultPresetOverride: (presetIdOrLabel: string | null, applyImmediately = true) => {
      this.defaultPresetOverride.set(presetIdOrLabel);
      if (applyImmediately) {
        const target = this.resolveDefaultPreset();
        if (target) this.setQueryInternal(target.query);
      }
    },
    getPresets: () => this.presetList()
  };

  ngOnInit(): void {
    const initial = this.resolveDefaultPreset()?.query ?? this.buildMandatoryDefaultsQuery();
    if (initial) this.query.set(initial);
    queueMicrotask(() => {
      this.ready.emit(this.api);
      if (initial) this.queryChange.emit(initial);
    });
  }

  private setQueryInternal(q: string): void {
    this.query.set(q);
    this.queryChange.emit(q);
    setTimeout(() => this.syncScroll());
  }

  private async loadPresetsInternal(source: PrismQlPresetSource, options?: PrismQlPresetLoadOptions): Promise<void> {
    let loaded: PrismQlPresetConfig[] = [];
    if (Array.isArray(source)) loaded = [...source];
    else if (typeof source === 'function') loaded = [...(await source())];
    else {
      this.presetService = source;
      loaded = [...(await source.getPresets())];
    }
    this.presetList.set(loaded);
    if (options?.defaultPresetId !== undefined) this.defaultPresetOverride.set(options.defaultPresetId);
    if (options?.applyDefault !== false) {
      const def = this.resolveDefaultPreset();
      if (def) this.setQueryInternal(def.query);
    }
  }

  private resolveDefaultPreset(): PrismQlPresetConfig | undefined {
    const list = this.presetList();
    const overrideKey = (this.defaultPresetOverride() || '').trim().toLowerCase();
    if (overrideKey) {
      const matched = list.find(p => p.id.toLowerCase() === overrideKey || p.label.toLowerCase() === overrideKey);
      if (matched) return matched;
    }
    return list.find(p => p.isDefault);
  }

  isEffectiveDefaultPreset(preset: PrismQlPresetConfig): boolean {
    return this.resolveDefaultPreset()?.id === preset.id;
  }

  onRawInput(event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    this.query.set(val);
    this.queryChange.emit(val);
    this.updateSuggestions();
    this.syncScroll();
  }

  onPresetLabelInput(event: Event): void { this.newPresetLabel.set((event.target as HTMLInputElement).value); this.presetFormError.set(null); }
  onPresetDescriptionInput(event: Event): void { this.newPresetDescription.set((event.target as HTMLInputElement).value); this.presetFormError.set(null); }
  onPresetDefaultChange(event: Event): void { this.newPresetIsDefault.set((event.target as HTMLInputElement).checked); }
  onPresetSharedChange(event: Event): void { this.newPresetIsShared.set((event.target as HTMLInputElement).checked); }
  onSingleCalendarDateInput(event: Event): void { this.singleCalendarDate.set((event.target as HTMLInputElement).value); }
  onSingleOffsetSignChange(event: Event): void { this.singleOffsetSign.set((event.target as HTMLSelectElement).value as '+' | '-'); }
  onSingleOffsetDaysInput(event: Event): void { this.singleOffsetDays.set(Number((event.target as HTMLInputElement).value) || 0); }
  onRangeStartModeChange(event: Event): void { this.rangeStartMode.set((event.target as HTMLSelectElement).value as 'today' | 'calendar'); }
  onRangeStartDateInput(event: Event): void { this.rangeStartDate.set((event.target as HTMLInputElement).value); }
  onRangeStartSignChange(event: Event): void { this.rangeStartSign.set((event.target as HTMLSelectElement).value as '+' | '-'); }
  onRangeStartDaysInput(event: Event): void { this.rangeStartDays.set(Number((event.target as HTMLInputElement).value) || 0); }
  onRangeEndModeChange(event: Event): void { this.rangeEndMode.set((event.target as HTMLSelectElement).value as 'today' | 'calendar'); }
  onRangeEndDateInput(event: Event): void { this.rangeEndDate.set((event.target as HTMLInputElement).value); }
  onRangeEndSignChange(event: Event): void { this.rangeEndSign.set((event.target as HTMLSelectElement).value as '+' | '-'); }
  onRangeEndDaysInput(event: Event): void { this.rangeEndDays.set(Number((event.target as HTMLInputElement).value) || 0); }

  resetToMandatory(): void {
    if (this.isResetDisabled()) return;
    const q = this.query();
    const mandatoryClauses = this.clauses()
      .filter(c => !c.removable)
      .map(c => q.slice(c.clauseStart, c.clauseEnd).trim());
    const nextQuery = mandatoryClauses.length > 0 ? mandatoryClauses.join(' AND ') : this.buildMandatoryDefaultsQuery();
    this.closePopovers();
    this.setQueryInternal(nextQuery);
  }

  submitQuery(): void {
    if (!this.isValid()) return;
    this.closePopovers();
    this.search.emit(this.mappedQuery());
  }

  toggleHelp(event: MouseEvent): void {
    event.preventDefault();
    const hook = this.effectiveHelpConfig().onHelpClick;
    if (hook && hook() === false) return;
    const next = !this.showHelp();
    this.closePopovers();
    this.showHelp.set(next);
  }

  togglePresetsDropdown(event: MouseEvent): void {
    event.preventDefault();
    const next = !this.showPresetsDropdown();
    this.closePopovers();
    this.presetActionError.set(null);
    this.showPresetsDropdown.set(next);
  }

  toggleSavePreset(event: MouseEvent): void {
    event.preventDefault();
    if (!this.isValid() || !this.query().trim()) return;
    const next = !(this.showSavePreset() && !this.editingPresetId());
    this.closePopovers();
    if (next) {
      this.editingPresetId.set(null);
      this.editingPresetQuery.set('');
      this.newPresetLabel.set('');
      this.newPresetDescription.set('');
      this.newPresetIsDefault.set(false);
      this.newPresetIsShared.set(false);
      this.presetFormError.set(null);
      this.showSavePreset.set(true);
    }
  }

  async startEditPreset(preset: PrismQlPresetConfig, event: MouseEvent): Promise<void> {
    event.stopPropagation();
    event.preventDefault();
    const validator = this.effectivePresetConfig().validatePresetEdit;
    if (validator) {
      const res = await validator(preset);
      if (!res.valid) {
        this.presetActionError.set(res.message || `Preset "${preset.label}" cannot be edited.`);
        return;
      }
    }
    this.closePopovers();
    this.editingPresetId.set(preset.id);
    this.editingPresetQuery.set(preset.query);
    this.newPresetLabel.set(preset.label);
    this.newPresetDescription.set(preset.description || '');
    this.newPresetIsDefault.set(!!preset.isDefault);
    this.newPresetIsShared.set(!!preset.isShared);
    this.presetFormError.set(null);
    this.showSavePreset.set(true);
  }

  cancelSavePreset(): void {
    this.showSavePreset.set(false);
    this.editingPresetId.set(null);
    this.editingPresetQuery.set('');
    this.presetFormError.set(null);
  }

  async saveCurrentAsPreset(): Promise<void> {
    const cfg = this.effectivePresetConfig();
    const label = this.newPresetLabel().trim();
    const description = this.newPresetDescription().trim();
    const editId = this.editingPresetId();
    const queryStr = editId ? this.editingPresetQuery() : this.query().trim();

    if (!label) { this.presetFormError.set('Preset name is required.'); return; }
    if (cfg.minNameLength && label.length < cfg.minNameLength) {
      this.presetFormError.set(`Preset name must be at least ${cfg.minNameLength} characters.`);
      return;
    }
    if (cfg.maxNameLength && label.length > cfg.maxNameLength) {
      this.presetFormError.set(`Preset name cannot exceed ${cfg.maxNameLength} characters.`);
      return;
    }
    if (cfg.maxDescriptionLength && description.length > cfg.maxDescriptionLength) {
      this.presetFormError.set(`Description cannot exceed ${cfg.maxDescriptionLength} characters.`);
      return;
    }
    if (!cfg.allowDuplicateNames) {
      const dup = this.presetList().some(p => p.id !== editId && p.label.trim().toLowerCase() === label.toLowerCase());
      if (dup) { this.presetFormError.set(`A preset named "${label}" already exists.`); return; }
    }

    const payload: PrismQlNewPresetInput = {
      id: editId || undefined,
      label,
      description: description || undefined,
      query: queryStr,
      isDefault: this.newPresetIsDefault(),
      isShared: this.newPresetIsShared()
    };

    if (cfg.validatePresetInput) {
      const customRes = await cfg.validatePresetInput(payload, { existingPresets: this.presetList(), isEdit: Boolean(editId) });
      if (!customRes.valid) { this.presetFormError.set(customRes.message || 'Invalid preset details.'); return; }
    }

    if (this.presetService?.savePreset) {
      const saved = await this.presetService.savePreset(payload);
      if (Array.isArray(saved)) {
        this.presetList.set(saved);
        this.cancelSavePreset();
        return;
      }
    }

    if (editId) {
      this.presetList.update(list =>
        list.map(p => {
          if (p.id === editId) return { ...p, label, description: description || undefined, isDefault: payload.isDefault, isShared: payload.isShared };
          return payload.isDefault ? { ...p, isDefault: false } : p;
        })
      );
    } else {
      const created: PrismQlPresetConfig = {
        id: `preset-${Date.now()}`,
        label,
        description: description || undefined,
        query: queryStr,
        removable: true,
        isDefault: payload.isDefault,
        isShared: payload.isShared
      };
      this.presetList.update(list => {
        const base = payload.isDefault ? list.map(p => ({ ...p, isDefault: false })) : list;
        return [...base, created];
      });
    }

    if (payload.isDefault) this.defaultPresetOverride.set(null);
    this.cancelSavePreset();
  }

  applyPreset(preset: PrismQlPresetConfig): void {
    this.closePopovers();
    this.setQueryInternal(preset.query);
    this.presetApplied.emit(preset);
  }

  async setAsDefault(id: string, event: MouseEvent): Promise<void> {
    event.stopPropagation();
    this.defaultPresetOverride.set(null);
    if (this.presetService?.setDefaultPreset) await this.presetService.setDefaultPreset(id);
    this.presetList.update(list => list.map(p => ({ ...p, isDefault: p.id === id })));
  }

  async removePreset(preset: PrismQlPresetConfig, event: MouseEvent): Promise<void> {
    event.stopPropagation();
    const validator = this.effectivePresetConfig().validatePresetDelete;
    if (validator) {
      const res = await validator(preset);
      if (!res.valid) {
        this.presetActionError.set(res.message || `Preset "${preset.label}" cannot be deleted.`);
        return;
      }
    }
    if (this.presetService?.deletePreset) await this.presetService.deletePreset(preset.id);
    this.presetList.update(list => list.filter(p => p.id !== preset.id));
    this.presetActionError.set(null);
  }

  updateSuggestions(): void {
    const inputEl = this.queryInputRef?.nativeElement;
    const q = this.query();
    const cursor = inputEl ? (inputEl.selectionStart ?? q.length) : q.length;
    const res = this.engine().getSuggestions(q, cursor);

    this.replaceStart = res.replaceStart;
    this.replaceEnd = res.replaceEnd;
    this.activeIndex.set(0);
    this.showHelp.set(false);
    this.showPresetsDropdown.set(false);
    this.showSavePreset.set(false);

    if (res.dateContext) {
      const hook = this.effectiveDatePickerConfig().onDatePickerOpen;
      if (hook && hook(res.dateContext) === false) {
        this.datePickerCtx.set(null);
        this.showDropdown.set(false);
        return;
      }
      this.datePickerCtx.set(res.dateContext);
      this.suggestions.set([]);
      this.showDropdown.set(true);
      return;
    }

    this.datePickerCtx.set(null);
    this.suggestions.set(res.suggestions);
    this.showDropdown.set(res.suggestions.length > 0);

    if (res.asyncField) {
      const loader = this.resolveFieldLoader(res.asyncField);
      if (loader) {
        const reqId = ++this.suggestionReqId;
        this.loadingSuggestions.set(true);
        this.showDropdown.set(true);
        Promise.resolve(loader({ field: res.asyncField, searchText: res.searchText, query: q, cursorPos: cursor }))
          .then(items => {
            if (reqId !== this.suggestionReqId) return;
            const formatted = this.engine().formatValueSuggestions(res.asyncField!, items);
            this.suggestions.set(formatted);
            this.loadingSuggestions.set(false);
            this.showDropdown.set(formatted.length > 0);
          })
          .catch(() => {
            if (reqId === this.suggestionReqId) this.loadingSuggestions.set(false);
          });
      }
    }
  }

  private resolveFieldLoader(field: PrismQlFieldConfig): PrismQlLoadSuggestionsFn | null {
    if (field.loadSuggestions) return field.loadSuggestions;
    if (field.suggestionProvider) {
      return resolveSuggestionBinding({ provider: field.suggestionProvider, methodName: field.suggestionMethod });
    }
    for (const [key, binding] of this.suggestionBindings.entries()) {
      if (matchesFieldKey(field, key)) return resolveSuggestionBinding(binding);
    }
    return null;
  }

  onKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey && event.code === 'Space') { event.preventDefault(); this.updateSuggestions(); return; }
    if (event.key === 'Escape') { this.closePopovers(); return; }
    const list = this.suggestions();
    if (this.showDropdown() && !this.datePickerCtx() && list.length > 0) {
      if (event.key === 'ArrowDown') { event.preventDefault(); this.activeIndex.set((this.activeIndex() + 1) % list.length); return; }
      if (event.key === 'ArrowUp') { event.preventDefault(); this.activeIndex.set((this.activeIndex() - 1 + list.length) % list.length); return; }
      if (event.key === 'Tab' || event.key === 'Enter') { event.preventDefault(); this.selectSuggestion(list[this.activeIndex()]); return; }
    }
    if (event.key === 'Enter' && this.isValid()) this.submitQuery();
  }

  selectSuggestion(item: PrismQlSuggestion, event?: MouseEvent): void {
    event?.preventDefault();
    this.insertTextAtSelection(item.insertValue + (item.insertValue.endsWith('(') ? '' : ' '));
  }

  insertDateExpr(expr: string): void { this.insertTextAtSelection(expr + ' '); }
  applySingleCalendarDate(): void { this.insertDateExpr(`"${this.singleCalendarDate()}"`); }

  applySingleTodayOffset(): void {
    const days = this.singleOffsetDays();
    this.insertDateExpr(days === 0 ? 'TODAY' : `(TODAY ${this.singleOffsetSign()} ${days})`);
  }

  applyCustomRange(): void {
    const cfg = this.effectiveDatePickerConfig();
    const startExpr =
      this.rangeStartMode() === 'calendar' || cfg.showTodayOffset === false
        ? `"${this.rangeStartDate()}"`
        : this.rangeStartDays() === 0 ? 'TODAY' : `(TODAY ${this.rangeStartSign()} ${this.rangeStartDays()})`;
    const endExpr =
      this.rangeEndMode() === 'calendar' || cfg.showTodayOffset === false
        ? `"${this.rangeEndDate()}"`
        : this.rangeEndDays() === 0 ? 'TODAY' : `(TODAY ${this.rangeEndSign()} ${this.rangeEndDays()})`;
    this.insertDateExpr(`${startExpr} AND ${endExpr}`);
  }

  keepPopoverOpen(event: MouseEvent): void {
    const tag = (event.target as HTMLElement)?.tagName;
    if (tag !== 'INPUT' && tag !== 'SELECT' && tag !== 'OPTION') event.preventDefault();
    else { this.suppressBlur = true; setTimeout(() => (this.suppressBlur = false), 220); }
  }

  closePopovers(): void {
    this.showDropdown.set(false);
    this.datePickerCtx.set(null);
    this.showHelp.set(false);
    this.showPresetsDropdown.set(false);
    this.showSavePreset.set(false);
    this.editingPresetId.set(null);
    this.editingPresetQuery.set('');
  }

  onBlur(): void {
    setTimeout(() => { if (!this.suppressBlur) this.closePopovers(); }, 170);
  }

  syncScroll(): void {
    const input = this.queryInputRef?.nativeElement;
    const backdrop = this.backdropRef?.nativeElement;
    if (input && backdrop) backdrop.scrollLeft = input.scrollLeft;
  }

  onEditorMouseMove(event: MouseEvent): void {
    if ((event.target as HTMLElement)?.classList.contains('prismql-remove-btn')) return;
    const backdrop = this.backdropRef?.nativeElement;
    const stack = this.editorStackRef?.nativeElement;
    if (!backdrop || !stack) return;

    const stackRect = stack.getBoundingClientRect();
    const spans = backdrop.querySelectorAll<HTMLElement>('[data-clause-idx]');
    const currentClauses = this.clauses();

    for (const span of Array.from(spans)) {
      const rect = span.getBoundingClientRect();
      if (event.clientX >= rect.left - 2 && event.clientX <= rect.right + 14) {
        const clause = currentClauses[Number(span.dataset['clauseIdx'])];
        if (clause?.removable) {
          const left = Math.min(Math.max(0, rect.right - stackRect.left - 4), stackRect.width - 18);
          this.hoveredClause.set({ clause, left });
          return;
        }
      }
    }
    this.hoveredClause.set(null);
  }

  removeClause(clause: PrismQlClauseRange, event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    if (!clause.removable) return;
    const q = this.query();
    const updated = (q.slice(0, clause.removeStart) + q.slice(clause.removeEnd))
      .replace(/\(\s*\)/g, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
    this.hoveredClause.set(null);
    this.setQueryInternal(updated);
  }

  private insertTextAtSelection(inserted: string): void {
    const q = this.query();
    const after = q.slice(this.replaceEnd);
    const hasTrailing = after.startsWith(' ') || after.startsWith(')') || after.startsWith(',');
    const trimmed = inserted.endsWith(' ') && hasTrailing ? inserted.slice(0, -1) : inserted;
    const updated = q.slice(0, this.replaceStart) + trimmed + after;
    const newCursor = this.replaceStart + trimmed.length + (inserted.endsWith(' ') && after.startsWith(' ') ? 1 : 0);

    this.query.set(updated);
    this.queryChange.emit(updated);

    setTimeout(() => {
      const el = this.queryInputRef?.nativeElement;
      if (el) {
        el.focus();
        el.setSelectionRange(newCursor, newCursor);
        this.syncScroll();
        if (after.trim().length === 0) this.updateSuggestions();
        else this.closePopovers();
      }
    });
  }

  private buildMandatoryDefaultsQuery(): string {
    const parts: string[] = [];
    for (const f of this.fieldList()) {
      if (isFieldMandatory(f) && f.defaultValue !== undefined && f.defaultValue !== '') {
        const name = /\s/.test(f.displayName) ? `"${f.displayName}"` : f.displayName;
        const op = (f.defaultOperator || '=').toUpperCase();
        const val = f.type === 'number' ? f.defaultValue : `"${f.defaultValue}"`;
        parts.push(`${name} ${op} ${op === 'IN' || op === 'NOT IN' ? `(${val})` : val}`);
      }
    }
    return parts.join(' AND ');
  }

  private escapeHtml(str: string): string {
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
}
