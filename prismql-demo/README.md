# PrismQL Demo App

## Run Locally

1. Build & pack the library in your workspace (`ng build prismql --configuration production && cd dist/prismql && npm pack`).
2. Place `prismql-demo/` inside your workspace root (or update `@prismql/angular` in `package.json` to point to `prismql-angular-1.0.0.tgz`).
3. Run:
   - `npm install`
   - `ng test` (runs `UTC-01` through `UTC-10` in `src/app/prismql-api.spec.ts`)
   - `ng serve` (launches the full interactive showcase at http://localhost:4200)
