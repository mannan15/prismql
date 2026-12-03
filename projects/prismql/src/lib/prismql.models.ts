export type PrismQlFieldType = 'string' | 'number' | 'date';

export interface PrismQlSuggestionLoadContext {
  field: PrismQlFieldConfig;
  searchText: string;
  currentQuery: string;
}

export type PrismQlLoadSuggestionsFn = (
  ctx: PrismQlSuggestionLoadContext
) => Promise<string[]> | string[];

export interface PrismQlFieldService {
  getFields(): Promise<PrismQlFieldConfig[]> | PrismQlFieldConfig[];
}

export type PrismQlFieldSource =
  | PrismQlFieldConfig[]
  | (() => Promise<PrismQlFieldConfig[]> | PrismQlFieldConfig[])
  | PrismQlFieldService;

export type PrismQlSuggestionProvider =
  | PrismQlLoadSuggestionsFn
  | Record<string, unknown>;

export interface PrismQlSuggestionBinding {
  fieldId: string;
  provider: PrismQlSuggestionProvider;
  methodName?: string;
}

export interface PrismQlLoadFieldsOptions {
  suggestionBindings?: PrismQlSuggestionBinding[];
  fieldId?: string;
  suggestionProvider?: PrismQlSuggestionProvider;
  suggestionMethodName?: string;
  applyMandatoryDefaults?: boolean;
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
  description?: string;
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
  field: PrismQlFieldConfig;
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

export interface PrismQlValueSlotContext {
  field: PrismQlFieldConfig;
  filterText: string;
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

export type PrismQlNewPresetInput = Omit<PrismQlPresetConfig, 'id'> & { id?: string };
export type PrismQlQueryChangeSource = 'init' | 'input' | 'preset' | 'remove' | 'reset' | 'api';

export interface PrismQlQueryChangeEvent {
  rawQuery: string;
  mappedQuery: string;
  isValid: boolean;
  errors: PrismQlValidationError[];
  source: PrismQlQueryChangeSource;
}

export type PrismQlLoadPresetsFn = () => Promise<PrismQlPresetConfig[]> | PrismQlPresetConfig[];
export type PrismQlSavePresetFn = (
  preset: PrismQlPresetConfig,
  isEdit: boolean
) => Promise<PrismQlPresetConfig | void> | PrismQlPresetConfig | void;
export type PrismQlDeletePresetFn = (presetId: string) => Promise<void> | void;
export type PrismQlSetDefaultPresetFn = (presetId: string) => Promise<void> | void;

export interface PrismQlHelpSection {
  title: string;
  description?: string;
  example?: string;
  bullets?: string[];
}

export interface PrismQlHelpConfig {
  visible: boolean;
  title: string;
  buttonTooltip: string;
  sections?: PrismQlHelpSection[];
  customHtml?: string;
  onHelpClick?: () => boolean | void;
}

export interface PrismQlPresetControlsConfig {
  visible: boolean;
  showDropdownButton: boolean;
  showSaveButton: boolean;
  dropdownLabel: string;
  dropdownTooltip: string;
  saveLabel: string;
  saveTooltip: string;
  allowEdit: boolean;
  allowDelete: boolean;
  allowSetDefault: boolean;
  allowShare: boolean;
}

export interface PrismQlDateQuickOption {
  label: string;
  expr: string;
}

export interface PrismQlDatePickerConfig {
  showCalendar: boolean;
  showTodayOffset: boolean;
  showQuickPresets: boolean;
  singlePresets?: PrismQlDateQuickOption[];
  rangePresets?: PrismQlDateQuickOption[];
  minDate?: string;
  maxDate?: string;
  onDatePickerOpen?: (ctx: PrismQlDatePickerContext) => boolean | void;
}

export interface PrismQlEditorApi {
  loadFields(source: PrismQlFieldSource, options?: PrismQlLoadFieldsOptions): Promise<PrismQlFieldConfig[]>;
  attachSuggestionProvider(binding: PrismQlSuggestionBinding): void;
  getFields(): PrismQlFieldConfig[];
  addPreset(preset: PrismQlNewPresetInput): Promise<PrismQlPresetConfig>;
  listPresets(): PrismQlPresetConfig[];
  loadPresets(): Promise<PrismQlPresetConfig[]>;
  savePreset(preset: PrismQlPresetConfig, isEdit?: boolean): Promise<PrismQlPresetConfig>;
  onQueryChange(callback: (event: PrismQlQueryChangeEvent) => void): () => void;
  setFieldMandatory(fieldKey: string, mandatory: boolean, defaultValue?: string, defaultOperator?: string): void;
  getQuery(): PrismQlQueryChangeEvent;
  setQuery(query: string): void;
  resetToDefaults(): void;
  configureHelp(config: Partial<PrismQlHelpConfig>): void;
  configurePresets(config: Partial<PrismQlPresetControlsConfig>): void;
  configureDatePicker(config: Partial<PrismQlDatePickerConfig>): void;
}

export const OPERATORS_BY_TYPE: Record<PrismQlFieldType, string[]> = {
  string: ['=', '!=', '~', '!~', 'IN', 'NOT IN'],
  number: ['=', '!=', '>', '>=', '<', '<=', 'IN', 'NOT IN'],
  date: ['=', 'BETWEEN']
};

export const OPERATOR_DESCRIPTIONS: Record<string, string> = {
  '=': 'Equals',
  '!=': 'Not equals',
  '~': 'Contains',
  '!~': 'Does not contain',
  '>': 'Greater than',
  '>=': 'Greater or equal',
  '<': 'Less than',
  '<=': 'Less or equal',
  IN: 'Matches any in list',
  'NOT IN': 'Excludes list',
  BETWEEN: 'Date range'
};

export const DEFAULT_SINGLE_DATE_PRESETS: PrismQlDateQuickOption[] = [
  { label: 'TODAY', expr: 'TODAY' },
  { label: 'Yesterday (TODAY - 1)', expr: '(TODAY - 1)' },
  { label: 'TODAY - 7', expr: '(TODAY - 7)' },
  { label: 'TODAY + 7', expr: '(TODAY + 7)' }
];

export const DEFAULT_RANGE_DATE_PRESETS: PrismQlDateQuickOption[] = [
  { label: 'Last 7 Days', expr: '(TODAY - 7) AND TODAY' },
  { label: 'Last 30 Days', expr: '(TODAY - 30) AND TODAY' },
  { label: 'Next 7 Days', expr: 'TODAY AND (TODAY + 7)' }
];

export const DEFAULT_PRISMQL_HELP_SECTIONS: PrismQlHelpSection[] = [
  { title: '1. Basic Structure', description: 'Combine clauses with AND, OR, and parentheses ( ... ).', example: 'Status IN ("Open", "Closed") AND Amount >= 500' },
  { title: '2. Date & TODAY Filters', description: 'Use = or BETWEEN with YYYY-MM-DD dates or TODAY ± N offsets.', example: '"Created Date" BETWEEN (TODAY - 7) AND TODAY' },
  { title: '3. Sorting (ORDER BY)', description: 'Append ORDER BY followed by column name and ASC / DESC.', example: 'ORDER BY Amount DESC, "Created Date" ASC' },
  { title: '4. Mandatory Fields & Shortcuts', bullets: ['Press Ctrl+Space to open suggestions or the date picker.', 'Hover a non-mandatory field to click × and remove it.', 'Mandatory fields are locked against keyboard & mouse removal.'] }
];

export function isFieldMandatory(f: PrismQlFieldConfig): boolean {
  return !!(f.mandatory ?? f.required);
}

export function matchesFieldKey(f: PrismQlFieldConfig, k: string): boolean {
  const key = k.trim().toLowerCase();
  return (
    f.columnId.trim().toLowerCase() === key ||
    f.displayName.trim().toLowerCase() === key ||
    (!!f.entityName && `${f.entityName.trim()}.${f.columnId.trim()}`.toLowerCase() === key)
  );
}

export function resolveSuggestionBinding(b: PrismQlSuggestionBinding): PrismQlLoadSuggestionsFn | null {
  if (typeof b.provider === 'function') {
    return b.provider as PrismQlLoadSuggestionsFn;
  }
  if (b.provider && typeof b.provider === 'object') {
    const obj = b.provider as Record<string, unknown>;
    const methodName =
      b.methodName ||
      (typeof obj['getSuggestions'] === 'function' ? 'getSuggestions' : 'loadSuggestions');
    const fn = obj[methodName];
    if (typeof fn === 'function') {
      return (ctx: PrismQlSuggestionLoadContext) =>
        (fn as (c: PrismQlSuggestionLoadContext) => Promise<string[]> | string[]).call(obj, ctx);
    }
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

export function describeRegex(pattern: string): string {
  const src = pattern.replace(/^\^/, '').replace(/\$$/, '');
  const parts: string[] = [];
  let i = 0;
  const describeAtom = (atom: string): string => {
    if (atom === '\\d' || atom === '[0-9]') return 'digit';
    if (atom === '\\w') return 'word character';
    if (atom === '\\s') return 'space';
    if (atom === '[A-Z]') return 'uppercase letter';
    if (atom === '[a-z]') return 'lowercase letter';
    if (atom === '[A-Za-z]' || atom === '[a-zA-Z]') return 'letter';
    if (atom === '[A-Za-z0-9]' || atom === '[a-zA-Z0-9]') return 'alphanumeric character';
    if (atom === '[A-Z0-9]') return 'uppercase letter or digit';
    if (atom === '[a-z0-9]') return 'lowercase letter or digit';
    if (atom.startsWith('(') && atom.endsWith(')') && atom.includes('|')) return `one of (${atom.slice(1, -1).split('|').join(', ')})`;
    if (atom.startsWith('[') && atom.endsWith(']')) return `character matching ${atom}`;
    return `"${atom.replace(/^\\/, '')}"`;
  };
  const plural = (noun: string, many: boolean): string => {
    if (!many || noun.startsWith('"') || noun.startsWith('one of')) return noun;
    return noun.endsWith('s') ? noun : `${noun}s`;
  };
  while (i < src.length) {
    let atom = '';
    if (src[i] === '[') { const close = src.indexOf(']', i + 1); atom = close > i ? src.slice(i, close + 1) : src[i]; i = close > i ? close + 1 : i + 1; }
    else if (src[i] === '(') { const close = src.indexOf(')', i + 1); atom = close > i ? src.slice(i, close + 1) : src[i]; i = close > i ? close + 1 : i + 1; }
    else if (src[i] === '\\' && i + 1 < src.length) { atom = src.slice(i, i + 2); i += 2; }
    else { atom = src[i++]; }
    let quant = '';
    if (src[i] === '{') { const close = src.indexOf('}', i + 1); if (close > i) { quant = src.slice(i, close + 1); i = close + 1; } }
    else if (src[i] === '+' || src[i] === '*' || src[i] === '?') { quant = src[i++]; }
    const base = describeAtom(atom);
    const rangeMatch = /^\{(\d+),(\d+)\}$/.exec(quant);
    const minMatch = /^\{(\d+),\}$/.exec(quant);
    const exactMatch = /^\{(\d+)\}$/.exec(quant);
    if (rangeMatch) parts.push(`${rangeMatch[1]} to ${rangeMatch[2]} ${plural(base, true)}`);
    else if (minMatch) parts.push(`at least ${minMatch[1]} ${plural(base, true)}`);
    else if (exactMatch) { const n = Number(exactMatch[1]); parts.push(`${n} ${plural(base, n !== 1)}`); }
    else if (quant === '+') parts.push(`1 or more ${plural(base, true)}`);
    else if (quant === '*') parts.push(`0 or more ${plural(base, true)}`);
    else if (quant === '?') parts.push(`optional ${base}`);
    else parts.push(base);
  }
  return parts.length > 0 ? parts.join(', followed by ') : `pattern /${pattern}/`;
}