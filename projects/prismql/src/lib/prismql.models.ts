export type PrismQlFieldType = 'string' | 'number' | 'date';
export type PrismQlPresetPlacement = 'right' | 'left' | 'top' | 'bottom';

export interface PrismQlSuggestionContext {
  field: PrismQlFieldConfig;
  searchText: string;
  query: string;
  cursorPos: number;
}

export interface PrismQlSuggestionOption {
  value: string;
  label?: string;
  detail?: string;
}

export type PrismQlSuggestionResult = Array<string | PrismQlSuggestionOption>;

export type PrismQlLoadSuggestionsFn = (
  ctx: PrismQlSuggestionContext
) => PrismQlSuggestionResult | Promise<PrismQlSuggestionResult>;

export type PrismQlSuggestionProvider = PrismQlLoadSuggestionsFn | object;

export interface PrismQlSuggestionBinding {
  provider: PrismQlSuggestionProvider;
  methodName?: string;
}

export interface PrismQlFieldConfig {
  entityName?: string;
  columnId: string;
  displayName: string;
  type: PrismQlFieldType;
  regex?: string;
  regexErrorMessage?: string;
  suggestList?: string[];
  loadSuggestions?: PrismQlLoadSuggestionsFn;
  suggestionProvider?: PrismQlSuggestionProvider;
  suggestionMethod?: string;
  mandatory?: boolean;
  required?: boolean;
  defaultOperator?: string;
  defaultValue?: string;
}

export interface PrismQlValidationError {
  message: string;
  start: number;
  end: number;
}

export interface PrismQlSuggestion {
  label: string;
  insertValue: string;
  category: 'FIELD' | 'OPERATOR' | 'VALUE' | 'LOGIC' | 'SORT';
  detail?: string;
}

export interface PrismQlToken {
  type: 'WORD' | 'QUOTED' | 'OPERATOR' | 'LPAREN' | 'RPAREN' | 'COMMA';
  value: string;
  raw: string;
  start: number;
  end: number;
  unclosed?: boolean;
}

export type PrismQlHighlightCategory =
  | 'field'
  | 'operator'
  | 'string'
  | 'value'
  | 'keyword'
  | 'paren'
  | 'plain';

export interface PrismQlHighlightToken {
  start: number;
  end: number;
  category: PrismQlHighlightCategory;
}

export interface PrismQlClauseRange {
  index: number;
  fieldDisplayName: string;
  fieldStart: number;
  fieldEnd: number;
  clauseStart: number;
  clauseEnd: number;
  removeStart: number;
  removeEnd: number;
  removable: boolean;
}

export interface PrismQlSyntaxResult {
  isValid: boolean;
  errors: PrismQlValidationError[];
  mappedQuery: string;
}

export interface PrismQlDatePickerContext {
  field: PrismQlFieldConfig;
  mode: 'single' | 'range';
  replaceStart: number;
  replaceEnd: number;
}

export interface PrismQlDateQuickOption {
  label: string;
  expr: string;
}

export interface PrismQlDatePickerConfig {
  showCalendar?: boolean;
  showTodayOffset?: boolean;
  showQuickPresets?: boolean;
  singlePresets?: PrismQlDateQuickOption[];
  rangePresets?: PrismQlDateQuickOption[];
  minDate?: string;
  maxDate?: string;
  onDatePickerOpen?: (ctx: PrismQlDatePickerContext) => boolean | void;
}

export interface PrismQlPresetConfig {
  id: string;
  label: string;
  description?: string;
  query: string;
  isErrorDemo?: boolean;
  removable?: boolean;
  isDefault?: boolean;
  isShared?: boolean;
}

export interface PrismQlNewPresetInput {
  id?: string;
  label: string;
  description?: string;
  query: string;
  isDefault: boolean;
  isShared: boolean;
}

export interface PrismQlPresetValidationResult {
  valid: boolean;
  message?: string;
}

export interface PrismQlPresetService {
  getPresets: () => PrismQlPresetConfig[] | Promise<PrismQlPresetConfig[]>;
  savePreset?: (
    preset: PrismQlNewPresetInput
  ) =>
    | PrismQlPresetConfig
    | PrismQlPresetConfig[]
    | void
    | Promise<PrismQlPresetConfig | PrismQlPresetConfig[] | void>;
  deletePreset?: (id: string) => void | Promise<void>;
  setDefaultPreset?: (id: string) => void | Promise<void>;
}

export type PrismQlLoadPresetsFn = () => PrismQlPresetConfig[] | Promise<PrismQlPresetConfig[]>;
export type PrismQlPresetSource = PrismQlPresetConfig[] | PrismQlLoadPresetsFn | PrismQlPresetService;

export interface PrismQlPresetLoadOptions {
  defaultPresetId?: string | null;
  applyDefault?: boolean;
}

export interface PrismQlPresetControlsConfig {
  visible?: boolean;
  allowSave?: boolean;
  allowEdit?: boolean;
  allowDelete?: boolean;
  allowSetDefault?: boolean;
  allowShare?: boolean;
  placement?: PrismQlPresetPlacement;
  align?: 'start' | 'end' | 'between';
  dropdownLabel?: string;
  saveButtonLabel?: string;
  containerClass?: string;
  dropdownButtonClass?: string;
  saveButtonClass?: string;
  popoverClass?: string;
  minNameLength?: number;
  maxNameLength?: number;
  maxDescriptionLength?: number;
  allowDuplicateNames?: boolean;
  validatePresetInput?: (
    input: PrismQlNewPresetInput,
    ctx: { existingPresets: PrismQlPresetConfig[]; isEdit: boolean }
  ) => PrismQlPresetValidationResult | Promise<PrismQlPresetValidationResult>;
  validatePresetEdit?: (
    preset: PrismQlPresetConfig
  ) => PrismQlPresetValidationResult | Promise<PrismQlPresetValidationResult>;
  validatePresetDelete?: (
    preset: PrismQlPresetConfig
  ) => PrismQlPresetValidationResult | Promise<PrismQlPresetValidationResult>;
}

export interface PrismQlHelpSection {
  title: string;
  description?: string;
  bullets?: string[];
  example?: string;
}

export interface PrismQlHelpConfig {
  visible?: boolean;
  title?: string;
  buttonTooltip?: string;
  mode?: 'replace' | 'append';
  sections?: PrismQlHelpSection[];
  customMarkdown?: string;
  customHtml?: string;
  documentUrl?: string;
  documentLinkLabel?: string;
  onHelpClick?: () => boolean | void;
}

export interface PrismQlLoadFieldsOptions {
  resetQueryToDefaults?: boolean;
  preserveExistingQuery?: boolean;
}

export type PrismQlFieldSource =
  | PrismQlFieldConfig[]
  | (() => PrismQlFieldConfig[] | Promise<PrismQlFieldConfig[]>);

export interface PrismQlEditorApi {
  loadFields: (source: PrismQlFieldSource, options?: PrismQlLoadFieldsOptions) => Promise<void>;
  getFields: () => PrismQlFieldConfig[];
  registerSuggestionProvider: (
    fieldKey: string,
    provider: PrismQlSuggestionProvider,
    methodName?: string
  ) => void;
  setQuery: (query: string) => void;
  getQuery: () => string;
  getMappedQuery: () => string;
  validate: () => PrismQlSyntaxResult;
  reset: () => void;
  configureHelp: (config: Partial<PrismQlHelpConfig>) => void;
  configureDatePicker: (config: Partial<PrismQlDatePickerConfig>) => void;
  configurePresets: (config: Partial<PrismQlPresetControlsConfig>) => void;
  setPresetService: (service: PrismQlPresetService, options?: PrismQlPresetLoadOptions) => Promise<void>;
  loadPresets: (source: PrismQlPresetSource, options?: PrismQlPresetLoadOptions) => Promise<void>;
  setDefaultPresetOverride: (presetIdOrLabel: string | null, applyImmediately?: boolean) => void;
  getPresets: () => PrismQlPresetConfig[];
}

export const OPERATORS_BY_TYPE: Record<PrismQlFieldType, string[]> = {
  string: ['=', '!=', '~', '!~', 'IN', 'NOT IN'],
  number: ['=', '!=', '>', '>=', '<', '<=', 'IN', 'NOT IN'],
  date: ['=', 'BETWEEN']
};

export const DEFAULT_SINGLE_DATE_PRESETS: PrismQlDateQuickOption[] = [
  { label: 'TODAY', expr: 'TODAY' },
  { label: 'Yesterday', expr: '(TODAY - 1)' },
  { label: 'TODAY - 7', expr: '(TODAY - 7)' },
  { label: 'TODAY + 7', expr: '(TODAY + 7)' }
];

export const DEFAULT_RANGE_DATE_PRESETS: PrismQlDateQuickOption[] = [
  { label: 'Last 7 Days', expr: '(TODAY - 7) AND TODAY' },
  { label: 'Last 30 Days', expr: '(TODAY - 30) AND TODAY' },
  { label: 'Next 7 Days', expr: 'TODAY AND (TODAY + 7)' }
];

export const DEFAULT_PRISMQL_HELP_SECTIONS: PrismQlHelpSection[] = [
  {
    title: '1. Basic Structure',
    description: 'Combine clauses with AND, OR, and parentheses ( ... ).',
    example: 'Status IN ("Open", "Closed") AND Amount >= 500'
  },
  {
    title: '2. Date & TODAY Filters',
    description: 'Use = or BETWEEN with YYYY-MM-DD dates or TODAY ± N offsets.',
    example: '"Created Date" BETWEEN (TODAY - 7) AND TODAY'
  },
  {
    title: '3. Sorting (ORDER BY)',
    description: 'Append ORDER BY followed by column names and ASC or DESC.',
    example: 'ORDER BY Amount DESC, "Created Date" ASC'
  },
  {
    title: '4. Shortcuts & Actions',
    bullets: [
      'Press Ctrl+Space to open autocomplete or the date picker.',
      'Hover any non-mandatory field to click × and remove its clause.',
      'Mandatory fields are protected and preserved on Reset.'
    ]
  }
];

export function isFieldMandatory(field: PrismQlFieldConfig): boolean {
  return Boolean(field.mandatory ?? field.required);
}

export function matchesFieldKey(field: PrismQlFieldConfig, key: string): boolean {
  const k = key.trim().toLowerCase();
  return (
    field.columnId.toLowerCase() === k ||
    field.displayName.toLowerCase() === k ||
    (field.entityName ? `${field.entityName}.${field.columnId}`.toLowerCase() === k : false)
  );
}

export function resolveSuggestionBinding(binding: PrismQlSuggestionBinding): PrismQlLoadSuggestionsFn | null {
  if (typeof binding.provider === 'function') {
    return binding.provider as PrismQlLoadSuggestionsFn;
  }
  const obj = binding.provider as Record<string, unknown>;
  const fn = binding.methodName ? obj[binding.methodName] : obj['getSuggestions'];
  if (typeof fn === 'function') {
    return (ctx: PrismQlSuggestionContext) => (fn as PrismQlLoadSuggestionsFn).call(binding.provider, ctx);
  }
  return null;
}

export function formatDateIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function resolveTodayOffset(offsetDays: number): string {
  const dt = new Date();
  dt.setHours(0, 0, 0, 0);
  dt.setDate(dt.getDate() + offsetDays);
  return formatDateIso(dt);
}

export function isValidIsoDate(val: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(val)) return false;
  const [y, m, d] = val.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export function renderPrismQlMarkdown(md: string): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const inline = (s: string) =>
    esc(s)
      .replace(/`([^`]+)`/g, '<code class="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px] text-slate-800">$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');

  const lines = md.split(/\r?\n/);
  const out: string[] = [];
  let inList = false;

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      if (inList) { out.push('</ul>'); inList = false; }
      continue;
    }
    if (/^###\s+/.test(line)) {
      if (inList) { out.push('</ul>'); inList = false; }
      out.push(`<h5 class="mt-2 font-semibold text-slate-800">${inline(line.slice(4))}</h5>`);
      continue;
    }
    if (/^##\s+/.test(line)) {
      if (inList) { out.push('</ul>'); inList = false; }
      out.push(`<h4 class="mt-2 text-xs font-bold text-slate-900">${inline(line.slice(3))}</h4>`);
      continue;
    }
    if (/^[-*]\s+/.test(line)) {
      if (!inList) { out.push('<ul class="list-disc space-y-1 pl-4">'); inList = true; }
      out.push(`<li>${inline(line.slice(2))}</li>`);
      continue;
    }
    if (inList) { out.push('</ul>'); inList = false; }
    out.push(`<p class="leading-relaxed">${inline(line)}</p>`);
  }
  if (inList) out.push('</ul>');
  return out.join('');
}
