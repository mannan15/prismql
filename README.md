# PrismQL (`@prismql/angular`)

**PrismQL** is a reusable, Jira JQL-inspired query editor library for Angular with real-time syntax highlighting, inline error diagnostics, pluggable autocomplete suggestion providers, a customizable Calendar / `TODAY ± N` date picker, customizable Preset management with validation, customizable Help documentation, and full CSS variable theming.

---

## Table of Contents

1. [Key Features](#key-features)
2. [Installation & Quick Start](#installation--quick-start)
3. [PrismQL Query Syntax](#prismql-query-syntax)
4. [Component Inputs & Outputs (`<prismql-editor>`)](#component-inputs--outputs-prismql-editor)
5. [Imperative Editor API (`PrismQlEditorApi`)](#imperative-editor-api-prismqleditorapi)
   - [Field Metadata (`loadFields`, `getFields`)](#1-field-metadata-loadfields-getfields)
   - [Async Suggestion Providers (`registerSuggestionProvider`)](#2-async-suggestion-providers-registersuggestionprovider)
   - [Query Read, Write, Map, Validate & Reset](#3-query-read-write-map-validate--reset)
   - [Date Picker Customization (`configureDatePicker`)](#4-date-picker-customization-configuredatepicker)
   - [Help Documentation Customization (`configureHelp`)](#5-help-documentation-customization-configurehelp)
   - [Preset UI, Placement & Validation (`configurePresets`)](#6-preset-ui-placement--validation-configurepresets)
   - [Preset Service & Default Override (`setPresetService`, `loadPresets`, `setDefaultPresetOverride`, `getPresets`)](#7-preset-service--default-override)
6. [Headless Engine & Utility Functions](#headless-engine--utility-functions)
7. [CSS Custom Property Theming](#css-custom-property-theming)
8. [Core TypeScript Interfaces](#core-typescript-interfaces)
9. [Building, Packaging & Running Automated API Tests (UTC)](#building-packaging--running-automated-api-tests-utc)
10. [License](#license)

---

## Key Features

- **Syntax Highlighting & Inline Diagnostics:** Color-coded fields, operators, strings, numbers, keywords, and wavy red underlines for syntax, regex, date, and mandatory-field errors.
- **Entity/Column Mapping & `TODAY ± N` Resolution:** Translates user-friendly display names (e.g., `"Created Date"`) into backend identifiers (`ticket.created_date`) and resolves relative date expressions (`TODAY - 7`) into ISO `YYYY-MM-DD` strings.
- **Mandatory Field Protection & Smart Reset:** Mandatory fields cannot be removed via the hover `×` button. The **Reset** button is automatically disabled when the editor is empty or only contains mandatory filters, and clicking **Reset** strips optional clauses and `ORDER BY` while preserving mandatory filters.
- **Pluggable Autocomplete:** Supports static `suggestList`, inline async functions, or Angular service instances + method names (`registerSuggestionProvider`).
- **Customizable Date & Range Picker:** Built-in Calendar picker, `TODAY ± N` builder, and quick presets for `=` and `BETWEEN`, plus `minDate`/`maxDate` bounds and an `onDatePickerOpen` interceptor.
- **Customizable Preset UI & Service Integration:** Control placement (`right`, `left`, `top`, `bottom`), alignment, labels, input/edit/delete validation hooks, backend persistence via `PrismQlPresetService`, and default preset overrides.
- **Customizable Help Documentation:** Keep the built-in 4-card default help, replace it, or append your own Markdown, HTML, structured sections, Angular `<ng-template>`, external docs link, or custom click handler.
- **CSS Variable Theming:** Theme the entire editor, syntax tokens, buttons, and popovers using `--prismql-*` CSS custom properties.

---

## Installation & Quick Start

### Install from npm or local `.tgz`

```bash
# From a registry
npm install @prismql/angular

# Or from a locally packed tarball
npm install ./dist/prismql/prismql-angular-1.0.0.tgz
```

### Basic Usage

```ts
import { Component, signal } from '@angular/core';
import {
  PrismQlEditorApi,
  PrismQlEditorComponent,
  PrismQlFieldConfig,
  PrismQlPresetConfig
} from '@prismql/angular';

@Component({
  selector: 'app-tickets',
  standalone: true,
  imports: [PrismQlEditorComponent],
  template: `
    <prismql-editor
      [fields]="fields"
      [presets]="presets"
      (ready)="onEditorReady($event)"
      (queryChange)="onQueryChange($event)"
      (search)="onSearch($event)"
    ></prismql-editor>
  `
})
export class TicketsComponent {
  private editorApi?: PrismQlEditorApi;

  readonly fields: PrismQlFieldConfig[] = [
    {
      entityName: 'ticket',
      columnId: 'tenant_id',
      displayName: 'Project',
      type: 'string',
      mandatory: true,
      defaultOperator: '=',
      defaultValue: 'CORE',
      suggestList: ['CORE', 'BILLING', 'INFRA']
    },
    {
      entityName: 'ticket',
      columnId: 'status',
      displayName: 'Status',
      type: 'string',
      suggestList: ['Open', 'In Progress', 'Resolved', 'Closed']
    },
    {
      entityName: 'billing',
      columnId: 'amount',
      displayName: 'Amount',
      type: 'number'
    },
    {
      entityName: 'ticket',
      columnId: 'created_date',
      displayName: 'Created Date',
      type: 'date'
    }
  ];

  readonly presets: PrismQlPresetConfig[] = [
    {
      id: 'active-core',
      label: 'Active CORE Tickets',
      description: 'Open & In Progress tickets sorted by amount',
      query: 'Project = "CORE" AND Status IN ("Open", "In Progress") ORDER BY Amount DESC',
      isDefault: true,
      isShared: true
    }
  ];

  onEditorReady(api: PrismQlEditorApi): void {
    this.editorApi = api;
  }

  onQueryChange(rawQuery: string): void {
    console.log('Raw query:', rawQuery);
  }

  onSearch(mappedQuery: string): void {
    console.log('Send to backend API:', mappedQuery);
  }
}
```

---

## PrismQL Query Syntax

### Operators by Field Type

| Field Type | Supported Operators | Example |
| :--- | :--- | :--- |
| `string` | `=`, `!=`, `~`, `!~`, `IN`, `NOT IN` | `Status IN ("Open", "In Progress") AND Summary ~ "OAuth"` |
| `number` | `=`, `!=`, `>`, `>=`, `<`, `<=`, `IN`, `NOT IN` | `Amount >= 500 AND Amount < 5000` |
| `date` | `=`, `BETWEEN` | `"Created Date" BETWEEN (TODAY - 7) AND TODAY` |

### Relative Date Expressions (`TODAY ± N`)

All of the following date forms are valid and automatically resolved to `"YYYY-MM-DD"` in `getMappedQuery()`:

- `TODAY`
- `(TODAY - 7)`, `(TODAY + 14)`
- `(TODAY-7)`, `(TODAY+7)`
- `TODAY - 30`, `TODAY + 1`
- Literal ISO dates: `"2026-12-03"` or `2026-12-03`

### Logical Grouping & Sorting

```text
Project = "CORE" AND (Status = "Open" OR Amount >= 1000) ORDER BY Amount DESC, "Created Date" ASC
```

### Example Mapped Output (`getMappedQuery()`)

- **Raw Query:** `Project = "CORE" AND "Created Date" BETWEEN (TODAY - 7) AND TODAY ORDER BY Amount DESC`
- **Mapped Query:** `ticket.tenant_id = "CORE" AND ticket.created_date BETWEEN "2026-11-26" AND "2026-12-03" ORDER BY billing.amount DESC`

---

## Component Inputs & Outputs (`<prismql-editor>`)

### Inputs

| Input | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `[fields]` | `PrismQlFieldConfig[]` | `[]` | Initial field metadata schema. |
| `[presets]` | `PrismQlPresetConfig[]` | `[]` | Initial list of saved query presets. |
| `[defaultPresetId]` | `string \| null` | `null` | Overrides which preset ID or label loads by default. |
| `[customHelp]` | `Partial<PrismQlHelpConfig>` | Default 4-card guide | Configures Help visibility, title, mode, sections, Markdown, HTML, or URL. |
| `[customHelpTemplate]` | `TemplateRef<unknown>` | `undefined` | Custom Angular `<ng-template>` rendered inside the Help popover. |
| `[datePickerConfig]` | `Partial<PrismQlDatePickerConfig>` | Calendar + `TODAY ± N` | Configures date picker panels, quick presets, date bounds, and open hook. |
| `[presetConfig]` | `Partial<PrismQlPresetControlsConfig>` | Right placement | Configures preset placement, labels, permissions, and validation hooks. |
| `[placeholder]` | `string` | Default JQL hint | Placeholder text displayed when the query input is empty. |

### Outputs

| Output | Payload Type | Description |
| :--- | :--- | :--- |
| `(ready)` | `PrismQlEditorApi` | Emits the imperative API handle once the editor initializes. |
| `(queryChange)` | `string` | Emits whenever the raw query text changes. |
| `(search)` | `string` | Emits the validated `mappedQuery` when the user clicks **Search** or presses `Enter`. |
| `(presetApplied)` | `PrismQlPresetConfig` | Emits when the user selects a preset from the dropdown. |

---

## Imperative Editor API (`PrismQlEditorApi`)

Capture the `PrismQlEditorApi` instance from `(ready)="onEditorReady($event)"` to control every aspect of the editor programmatically.

### 1. Field Metadata (`loadFields`, `getFields`)

Load or refresh fields from a static array or an async backend service call.

```ts
// Load asynchronously from a metadata service
await editorApi.loadFields(
  () => firstValueFrom(this.metadataHttp.getFields()),
  {
    preserveExistingQuery: false,
    resetQueryToDefaults: true // Auto-populates mandatory field defaults
  }
);

// Inspect currently loaded fields
const activeFields = editorApi.getFields();
```

### 2. Async Suggestion Providers (`registerSuggestionProvider`)

Attach dynamic autocomplete suggestions to any field by `columnId`, `displayName`, or `entityName.columnId`. You can pass either a callback function or an Angular service instance + method name.

```ts
// Option A: Pass an Angular service instance + method name
editorApi.registerSuggestionProvider(
  'status',
  this.ticketMetadataService,
  'getStatusSuggestions'
);

// Option B: Pass an async arrow function directly
editorApi.registerSuggestionProvider('tag', async ctx => {
  const results = await this.api.searchTags(ctx.searchText);
  return results.map(t => ({
    value: t.code,
    label: t.code,
    detail: t.category
  }));
});
```

> **Tip:** You can also attach `loadSuggestions` or `suggestionProvider` + `suggestionMethod` directly on individual `PrismQlFieldConfig` objects.

### 3. Query Read, Write, Map, Validate & Reset

```ts
// Programmatically set a query
editorApi.setQuery('Project = "CORE" AND Status = "Open"');

// Read raw user-facing query
const raw = editorApi.getQuery();

// Read backend-ready query (entity.column + resolved TODAY offsets)
const mapped = editorApi.getMappedQuery();

// Validate syntax, regex rules, date ranges, and mandatory fields
const result = editorApi.validate();
if (!result.isValid) {
  console.warn('Validation errors:', result.errors);
}

// Reset query: keeps mandatory filters and removes optional clauses & ORDER BY
editorApi.reset();
```

### 4. Date Picker Customization (`configureDatePicker`)

Customize quick options, toggle the calendar or `TODAY ± N` builder, restrict calendar min/max bounds, or intercept the popover to open your own date picker component.

```ts
// 1. Custom quick presets + date bounds
editorApi.configureDatePicker({
  showCalendar: true,
  showTodayOffset: true,
  showQuickPresets: true,
  minDate: '2024-01-01',
  maxDate: '2026-12-31',
  singlePresets: [
    { label: 'TODAY', expr: 'TODAY' },
    { label: '14 Days Ago', expr: '(TODAY - 14)' },
    { label: '90 Days Ago', expr: '(TODAY - 90)' }
  ],
  rangePresets: [
    { label: 'Last 14 Days', expr: '(TODAY - 14) AND TODAY' },
    { label: 'Last 90 Days', expr: '(TODAY - 90) AND TODAY' },
    { label: 'Last 1 Year', expr: '(TODAY - 365) AND TODAY' }
  ]
});

// 2. Calendar-only mode (hides TODAY +/- N builder and quick chips)
editorApi.configureDatePicker({
  showCalendar: true,
  showTodayOffset: false,
  showQuickPresets: false
});

// 3. Intercept to open a custom third-party date picker
editorApi.configureDatePicker({
  onDatePickerOpen: ctx => {
    this.openCustomDateModal(ctx.field, ctx.mode);
    return false; // Suppresses the built-in date picker popover
  }
});
```

### 5. Help Documentation Customization (`configureHelp`)

PrismQL keeps its built-in 4-card default help out of the box. You can hide `?`, replace the default help, append your own document below the default help, link to an external wiki, pass an Angular `<ng-template>`, or intercept clicks.

```ts
// 1. Hide the ? help button
editorApi.configureHelp({ visible: false });

// 2. Replace default help with custom Markdown + external docs link
editorApi.configureHelp({
  visible: true,
  title: 'Support Desk Query Guide',
  mode: 'replace',
  customMarkdown: `
## Support Ticket Filtering
- Always keep \`Project\` set to **CORE**, **BILLING**, or **INFRA**.
- Active queue: \`Status IN ("Open", "In Progress")\`
  `,
  documentUrl: 'https://wiki.company.com/prismql-guide',
  documentLinkLabel: 'Open Full Wiki Guide ↗'
});

// 3. Keep default help AND append custom team rules below it
editorApi.configureHelp({
  visible: true,
  title: 'PrismQL + Team Cheat Sheet',
  mode: 'append',
  sections: [
    {
      title: '5. Escalation Policy',
      description: 'Billing tickets over $2,000 require daily triage.',
      bullets: ['Filter Project = "BILLING"', 'Sort by Amount DESC'],
      example: 'Project = "BILLING" AND Amount >= 2000 ORDER BY Amount DESC'
    }
  ]
});

// 4. Intercept ? click to open your own dialog/drawer
editorApi.configureHelp({
  visible: true,
  onHelpClick: () => {
    this.openHelpDialog();
    return false; // Suppresses the built-in popover
  }
});
```

#### Using an Angular `<ng-template>` for Custom Help

```html
<prismql-editor
  [customHelp]="{ title: 'Custom Help Doc', mode: 'replace' }"
  [customHelpTemplate]="myHelpDoc"
></prismql-editor>

<ng-template #myHelpDoc>
  <app-custom-query-help></app-custom-query-help>
</ng-template>
```

### 6. Preset UI, Placement & Validation (`configurePresets`)

Control where preset buttons appear, customize labels/CSS classes, and enforce built-in + custom async validation rules on save, edit, and delete.

```ts
editorApi.configurePresets({
  visible: true,
  placement: 'top',          // 'right' | 'left' | 'top' | 'bottom'
  align: 'between',          // 'start' | 'end' | 'between' (for top/bottom)
  dropdownLabel: 'Presets',
  saveButtonLabel: 'Save Filter',
  allowSave: true,
  allowEdit: true,
  allowDelete: true,
  allowSetDefault: true,
  allowShare: true,
  minNameLength: 3,
  maxNameLength: 60,
  maxDescriptionLength: 160,
  allowDuplicateNames: false,

  // Custom validation when saving/updating a preset
  validatePresetInput: async (input, ctx) => {
    if (/^(admin|system)/i.test(input.label)) {
      return { valid: false, message: 'Preset names cannot start with "Admin" or "System".' };
    }
    return { valid: true };
  },

  // Guard before opening Edit mode
  validatePresetEdit: preset =>
    preset.isShared && !this.currentUser.isAdmin
      ? { valid: false, message: `Only admins can edit shared preset "${preset.label}".` }
      : { valid: true },

  // Guard before deleting a preset
  validatePresetDelete: preset =>
    preset.isShared && !this.currentUser.isAdmin
      ? { valid: false, message: `Only admins can delete shared preset "${preset.label}".` }
      : { valid: true }
});
```

### 7. Preset Service & Default Override

Connect PrismQL to your backend API by implementing `PrismQlPresetService`, and optionally override which preset loads by default.

```ts
import { Injectable } from '@angular/core';
import {
  PrismQlNewPresetInput,
  PrismQlPresetConfig,
  PrismQlPresetService
} from '@prismql/angular';

@Injectable({ providedIn: 'root' })
export class MyPresetService implements PrismQlPresetService {
  async getPresets(): Promise<PrismQlPresetConfig[]> {
    return firstValueFrom(this.http.get<PrismQlPresetConfig[]>('/api/presets'));
  }

  async savePreset(input: PrismQlNewPresetInput): Promise<PrismQlPresetConfig[]> {
    return firstValueFrom(this.http.post<PrismQlPresetConfig[]>('/api/presets', input));
  }

  async deletePreset(id: string): Promise<void> {
    await firstValueFrom(this.http.delete(`/api/presets/${id}`));
  }

  async setDefaultPreset(id: string): Promise<void> {
    await firstValueFrom(this.http.patch(`/api/presets/${id}/default`, {}));
  }
}
```

Register the service and override the default preset:

```ts
// Register preset service and override default preset on load
await editorApi.setPresetService(this.myPresetService, {
  defaultPresetId: 'last-7-days', // ID or label
  applyDefault: true
});

// Or load from an array / async function
await editorApi.loadPresets(() => this.fetchPresets(), { applyDefault: true });

// Dynamically switch or clear the default preset override later
editorApi.setDefaultPresetOverride('active-core', true);
editorApi.setDefaultPresetOverride(null, false); // Fall back to preset.isDefault

// Read current presets
const allPresets = editorApi.getPresets();
```

---

## Headless Engine & Utility Functions

You can use `PrismQlEngine`, `PrismQlSyntaxValidator`, and date utilities directly in services or unit tests without mounting the UI component:

```ts
import {
  PrismQlEngine,
  resolveTodayOffset,
  formatDateIso,
  isValidIsoDate
} from '@prismql/angular';

const engine = new PrismQlEngine(fields);

// 1. Tokenize
const tokens = engine.tokenize('Project = "CORE" AND Amount > 100');

// 2. Validate & map entity.column + TODAY offsets
const { isValid, errors, mappedQuery } = engine.validateAndMap(
  'Project = "CORE" AND "Created Date" = (TODAY - 7)'
);

// 3. Get contextual autocomplete suggestions at cursor position
const sug = engine.getSuggestions('Status ', 7);
// sug.suggestions -> ['=', '!=', '~', '!~', 'IN', 'NOT IN']

// 4. Inspect clause ranges & mandatory lock status
const clauses = engine.getClauseRanges('Project = "CORE" AND Status = "Open"');
// clauses[0].removable === false (mandatory), clauses[1].removable === true

// 5. Date helpers
const sevenDaysAgo = resolveTodayOffset(-7); // e.g. "2026-11-26"
const today = formatDateIso(new Date());
const valid = isValidIsoDate('2026-12-03');  // true
```

---

## CSS Custom Property Theming

Style `<prismql-editor>` without `::ng-deep` overrides by setting `--prismql-*` CSS custom properties on the host element or a wrapper class.

### Available CSS Variables

| Variable | Purpose | Default |
| :--- | :--- | :--- |
| `--prismql-bg` | Editor input background | `#ffffff` |
| `--prismql-text` | Base query text & caret color | `#0f172a` |
| `--prismql-border` | Editor border color | `#cbd5e1` |
| `--prismql-focus-border` | Focused border color | `#3b82f6` |
| `--prismql-focus-ring` | Focused box-shadow ring | `rgba(59, 130, 246, 0.16)` |
| `--prismql-radius` | Border radius for shell & popovers | `12px` |
| `--prismql-popover-bg` | Dropdown / date picker / help background | `#ffffff` |
| `--prismql-popover-text` | Popover text color | `#0f172a` |
| `--prismql-popover-border` | Popover border color | `#e2e8f0` |
| `--prismql-btn-bg` | Reset & Help button background | `#f8fafc` |
| `--prismql-btn-text` | Reset & Help button text color | `#334155` |
| `--prismql-btn-border` | Reset & Help button border color | `#e2e8f0` |
| `--prismql-primary-bg` | Search & primary action background | `#2563eb` |
| `--prismql-primary-text` | Search & primary action text | `#ffffff` |
| `--prismql-preset-bg` | Preset buttons background | `#ffffff` |
| `--prismql-preset-text` | Preset buttons text | `#334155` |
| `--prismql-preset-border` | Preset buttons border | `#cbd5e1` |
| `--prismql-tok-field` | Syntax color for field names | `#1d4ed8` |
| `--prismql-tok-operator` | Syntax color for operators | `#b45309` |
| `--prismql-tok-string` | Syntax color for quoted strings | `#15803d` |
| `--prismql-tok-value` | Syntax color for numbers & dates | `#0f766e` |
| `--prismql-tok-keyword` | Syntax color for `AND`, `OR`, `TODAY`, `ORDER BY` | `#7e22ce` |
| `--prismql-tok-paren` | Syntax color for `(`, `)`, `,` | `#64748b` |

### Dark Theme Example

```css
prismql-editor.dark-theme {
  --prismql-bg: #0f172a;
  --prismql-text: #f8fafc;
  --prismql-border: #334155;
  --prismql-focus-border: #38bdf8;
  --prismql-focus-ring: rgba(56, 189, 248, 0.25);
  --prismql-popover-bg: #1e293b;
  --prismql-popover-text: #f1f5f9;
  --prismql-popover-border: #334155;
  --prismql-primary-bg: #0284c7;
  --prismql-tok-field: #60a5fa;
  --prismql-tok-operator: #fbbf24;
  --prismql-tok-string: #4ade80;
  --prismql-tok-value: #2dd4bf;
  --prismql-tok-keyword: #c084fc;
}
```

---

## Core TypeScript Interfaces

```ts
export type PrismQlFieldType = 'string' | 'number' | 'date';
export type PrismQlPresetPlacement = 'right' | 'left' | 'top' | 'bottom';

export interface PrismQlFieldConfig {
  entityName?: string;
  columnId: string;
  displayName: string;
  type: PrismQlFieldType;
  regex?: string;
  regexErrorMessage?: string;
  suggestList?: string[];
  loadSuggestions?: PrismQlLoadSuggestionsFn;
  suggestionProvider?: PrismQlLoadSuggestionsFn | object;
  suggestionMethod?: string;
  mandatory?: boolean;
  required?: boolean;
  defaultOperator?: string;
  defaultValue?: string;
}

export interface PrismQlSyntaxResult {
  isValid: boolean;
  errors: Array<{ message: string; start: number; end: number }>;
  mappedQuery: string;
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
```

---

## Building, Packaging & Running Automated API Tests (UTC)

### 1. Build & Pack the Library

From the library workspace root (`prismql-workspace/`):

```bash
ng build prismql --configuration production
cd dist/prismql && npm pack
```

This generates `dist/prismql/prismql-angular-1.0.0.tgz`.

### 2. Run Automated API Unit Tests in the Demo App

From `prismql-demo/`:

```bash
ng test
```

The included `src/app/prismql-api.spec.ts` suite (`UTC-01` through `UTC-10`) automatically verifies:
- `PrismQlEditorApi` initialization & default preset loading
- Async `loadFields()` and `getFields()`
- `setQuery()` and `getMappedQuery()` (`entity.column` + `TODAY ± N` resolution)
- `validate()` (unknown fields, regex rules, invalid numbers, inverted `BETWEEN` ranges, mandatory field enforcement)
- Smart `reset()` (mandatory preservation + disabled state)
- `registerSuggestionProvider()` with service instances + `methodName`
- `PrismQlEngine` (`getSuggestions`, `getClauseRanges`)
- `configureDatePicker()` (custom presets & `onDatePickerOpen` interceptor)
- `configureHelp()` (default, `replace`, `append`, and `visible: false`)
- `setPresetService()`, `setDefaultPresetOverride()`, and `validatePresetEdit` / `validatePresetDelete` guards

---

## License

Licensed under the [Apache License, Version 2.0](./LICENSE).