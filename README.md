# Lighthouse Vue Audit Kit (v7)
Готово для SPA/SSR (Nuxt 3), поддерживает внешний сервер (без dist), группировку отчётов по проекту/пресету.

## Запуск (коротко)
```bash
cp .env.example .env   # отредактируй PROJECT_NAME/PRESET_NAME и базовые URL
npm i
npm run audit
```

### Режимы
- **External (SSR/dev/staging/prod)**: `SKIP_SERVER=1`, укажи `CRAWL_BASE` и `LHCI_BASE`.
- **Local SPA build**: `SKIP_SERVER=0`, укажи `BUILD_DIR` (обычно dist), при необходимости `LHCI_PORT/CRAWL_PORT`.

### Nuxt 3 из набора
Можно дать команду старта:
```
LHCI_START_COMMAND="npx nuxi preview -p 4173"
LHCI_READY_PATTERN=Listening
CRAWL_START_COMMAND="npx nuxi dev -p 5173"
CRAWL_READY_PATTERN=Local
```
Краулер ждёт SSR/гидратацию через `SSR_WAIT`, `READY_SELECTOR|READY_FUNC`, `SETTLE_MS`.

### Результаты
`reports/<PROJECT_NAME>/<PRESET_NAME>/<timestamp>/`
— `index.html`, `summary.md`, `summary.csv` и `.lighthouseci/*.json`
