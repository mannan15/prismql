# PrismQL — Reusable Angular Query Editor Library

A Jira JQL-like query editor for Angular featuring:
- Recursive-descent syntax validator with wavy red inline error underlines
- Dynamic field loading from any service, function, or array (`loadFields`)
- Field-specific suggestion providers (`attachSuggestionProvider`)
- Regex validation with automatic human-readable error extraction (`describeRegex`)
- Date picker with `=` and `BETWEEN` operators plus `TODAY +/- N` resolution
- `ORDER BY` column & `ASC`/`DESC` autocomplete
- Mandatory field locking (prevents keyboard & mouse removal + auto-populates defaults)
- Configurable & hideable Help (`?`) popover and Preset dropdown/save controls

## Package Structure
```
prismql/
├── LICENSE
├── ng-package.json
├── package.json
├── README.md
├── tsconfig.lib.json
├── tsconfig.lib.prod.json
└── src/
    ├── public-api.ts
    └── lib/
        ├── prismql.models.ts
        ├── prismql-syntax-validator.ts
        ├── prismql-engine.ts
        └── prismql-editor.component.tscd
```

## Building & Packing (Angular Package Format)
```bash
# Inside an Angular workspace with projects/prismql/
ng build prismql --configuration production
cd dist/prismql
npm pack   # produces prismql-angular-1.0.0.tgz
```

## Quick Start
```ts
import { PrismQlEditorComponent, PrismQlEditorApi } from './prismql/src/public-api';

// 1. Load fields from your Angular service & bind suggestion methods:
await editorApi.loadFields(this.metadataService, {
  suggestionBindings: [
    { fieldId: 'status', provider: this.metadataService, methodName: 'getStatusSuggestions' },
    { fieldId: 'tag', provider: this.metadataService, methodName: 'getTagSuggestions' }
  ]
});

// 2. Subscribe to query changes:
editorApi.onQueryChange(evt => console.log(evt.mappedQuery));

// 3. Make a field mandatory at runtime:
editorApi.setFieldMandatory('status', true, 'Open', '=');

// 4. Customize or hide Help & Preset buttons:
editorApi.configureHelp({ visible: true, title: 'Custom Query Guide' });
editorApi.configurePresets({ visible: true, dropdownLabel: 'Views', saveLabel: 'Save View' });
```