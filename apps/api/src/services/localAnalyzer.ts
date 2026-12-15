import type { SandboxExecutionResult, WorkspaceFile } from './sandbox.js';

export type Track = 'SQL' | 'PYTHON' | 'JAVA';
export type DiagnosticSeverity = 'high' | 'medium' | 'low';
export type RubricCategory = 'correctness' | 'readability' | 'robustness' | 'efficiency';

export interface StaticDiagnostic {
  id: string;
  severity: DiagnosticSeverity;
  category: RubricCategory;
  file: string;
  message: string;
  suggestion: string;
}

export interface RubricBreakdown {
  correctness: number;
  readability: number;
  robustness: number;
  efficiency: number;
  overall: number;
}

export interface LocalAnalysisReport {
  diagnostics: StaticDiagnostic[];
  strengths: string[];
  editableFileCount: number;
  totalLines: number;
  hasPlaceholders: boolean;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(value)));
}

function getEditableFiles(files: WorkspaceFile[]): WorkspaceFile[] {
  const editable = files.filter((f) => !f.readOnly);
  return editable.length > 0 ? editable : files;
}

function stripSqlComments(sql: string): string {
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/--[^\n]*/g, ' ');
}

function stripPythonComments(code: string): string {
  return code
    .replace(/'''[\s\S]*?'''/g, '""')
    .replace(/"""[\s\S]*?"""/g, '""')
    .replace(/#[^\n]*/g, '');
}

function stripJavaComments(code: string): string {
  return code
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/[^\n]*/g, '');
}

function analyzeSql(
  files: WorkspaceFile[],
  stageContext: string
): { diagnostics: StaticDiagnostic[]; strengths: string[]; hasPlaceholders: boolean } {
  const diagnostics: StaticDiagnostic[] = [];
  const strengths: string[] = [];
  let hasPlaceholders = false;
  const ctxLower = stageContext.toLowerCase();

  for (const file of files) {
    const raw = file.content;
    const clean = stripSqlComments(raw);
    const upper = clean.toUpperCase();

    if (/--\s*(TODO|FIXME)/i.test(raw) || /\/\*\s*(TODO|FIXME)/i.test(raw)) {
      hasPlaceholders = true;
      diagnostics.push({
        id: 'sql-todo',
        severity: 'high',
        category: 'correctness',
        file: file.path,
        message: `Quedan marcadores TODO/FIXME pendientes en ${file.path}.`,
        suggestion: 'Completa las cláusulas pendientes y elimina los comentarios de borrador.',
      });
    }

    if (/\bSELECT\s+\*\b/i.test(clean)) {
      diagnostics.push({
        id: 'sql-select-star',
        severity: 'medium',
        category: 'efficiency',
        file: file.path,
        message: `Uso de \`SELECT *\` en ${file.path}.`,
        suggestion:
          'Proyecta únicamente las columnas requeridas con alias explícitos para evitar acoplamiento al esquema y lecturas innecesarias.',
      });
    }

    // Implicit comma join in FROM clause (e.g. FROM orders o, customers c)
    const fromClauseMatch = clean.match(/\bFROM\s+([^;]+?)(?:\bWHERE\b|\bGROUP\s+BY\b|\bORDER\s+BY\b|\bLIMIT\b|\bHAVING\b|$)/i);
    if (fromClauseMatch) {
      const fromPart = fromClauseMatch[1].replace(/\([^()]*\)/g, '');
      if (!/\bJOIN\b/i.test(fromPart) && /,/.test(fromPart)) {
        diagnostics.push({
          id: 'sql-implicit-join',
          severity: 'medium',
          category: 'readability',
          file: file.path,
          message: `Join implícito con comas en cláusula \`FROM\` de ${file.path}.`,
          suggestion:
            'Usa `INNER JOIN` / `LEFT JOIN` explícitos con su condición `ON` para prevenir productos cartesianos accidentales.',
        });
      }
    }

    // Explicit JOIN without ON or USING (excluding CROSS JOIN / NATURAL JOIN)
    const joinMatches = clean.match(/\b(?:INNER|LEFT|RIGHT|FULL)?\s*JOIN\b(?![\s\S]{0,120}\b(?:ON|USING)\b)/gi);
    if (joinMatches && !/\b(?:CROSS|NATURAL)\s+JOIN\b/i.test(clean)) {
      diagnostics.push({
        id: 'sql-join-no-on',
        severity: 'high',
        category: 'robustness',
        file: file.path,
        message: `Se detectó un \`JOIN\` sin cláusula \`ON\` o \`USING\` cercana en ${file.path}.`,
        suggestion: 'Especifica explícitamente las claves de enlace en `ON` para garantizar la cardinalidad correcta.',
      });
    }

    // Aggregate function + non-aggregated column without GROUP BY
    const selectClauseMatch = clean.match(/\bSELECT\s+(?:DISTINCT\s+)?([\s\S]+?)\bFROM\b/i);
    if (selectClauseMatch) {
      const projection = selectClauseMatch[1];
      const hasAgg = /\b(SUM|COUNT|AVG|MIN|MAX)\s*\(/i.test(projection);
      const hasWindow = /\bOVER\s*\(/i.test(projection);
      if (hasAgg && !hasWindow) {
        const items = projection.split(',').map((s) => s.trim()).filter(Boolean);
        const nonAggItems = items.filter((item) => !/\b(SUM|COUNT|AVG|MIN|MAX)\s*\(/i.test(item));
        const groupByMatch = clean.match(/\bGROUP\s+BY\s+([\s\S]+?)(?:\bHAVING\b|\bORDER\s+BY\b|\bLIMIT\b|;|$)/i);
        if (nonAggItems.length > 0 && !groupByMatch) {
          diagnostics.push({
            id: 'sql-missing-group-by',
            severity: 'high',
            category: 'correctness',
            file: file.path,
            message: `La consulta mezcla columnas no agregadas con funciones de agregación sin \`GROUP BY\` en ${file.path}.`,
            suggestion:
              'Agrupa explícitamente por todas las columnas no agregadas proyectadas en `SELECT` para evitar resultados no deterministas.',
          });
        } else if (nonAggItems.length > 0 && groupByMatch) {
          const groupByText = groupByMatch[1];
          const groupCols = groupByText.split(',').map((s) => s.trim()).filter(Boolean);
          if (groupCols.length < nonAggItems.length) {
            diagnostics.push({
              id: 'sql-incomplete-group-by',
              severity: 'medium',
              category: 'robustness',
              file: file.path,
              message: `\`GROUP BY\` en ${file.path} parece incluir menos columnas (${groupCols.length}) que las columnas no agregadas en \`SELECT\` (${nonAggItems.length}).`,
              suggestion:
                'Verifica que cada columna no agregada de `SELECT` aparezca en `GROUP BY` (SQLite lo tolera, pero PostgreSQL/estándar SQL lo rechaza).',
            });
          }
        }
      }
    }

    // ORDER BY expected by stage brief/objectives
    const expectsOrder = /\b(order by|ordenad|orden\b|descendente|ascendente|ranking|top\s+\d)\b/i.test(ctxLower);
    if (expectsOrder && !/\bORDER\s+BY\b/i.test(clean)) {
      diagnostics.push({
        id: 'sql-missing-order-by',
        severity: 'medium',
        category: 'correctness',
        file: file.path,
        message: `El enunciado pide un orden determinista, pero ${file.path} no incluye \`ORDER BY\`.`,
        suggestion: 'Añade `ORDER BY` (y criterio de desempate si aplica) para garantizar orden estable.',
      });
    }

    // Correlated subquery heuristic
    if (/\(\s*SELECT\b[\s\S]{1,350}\bWHERE\b[\s\S]{1,180}[a-z_]\w*\.[a-z_]\w*\s*=\s*[a-z_]\w*\.[a-z_]\w*/i.test(clean)) {
      diagnostics.push({
        id: 'sql-correlated-subquery',
        severity: 'medium',
        category: 'efficiency',
        file: file.path,
        message: `Posible subconsulta correlacionada en ${file.path}.`,
        suggestion:
          'Evalúa reemplazar la subconsulta correlacionada por una CTE (`WITH`), un `JOIN` preagregado o una función de ventana (`OVER (...)`).',
      });
    }

    // HAVING without aggregate function
    const havingMatch = clean.match(/\bHAVING\s+([\s\S]+?)(?:\bORDER\s+BY\b|\bLIMIT\b|;|$)/i);
    if (havingMatch) {
      const havingBody = havingMatch[1];
      const hasAggInHaving = /\b(SUM|COUNT|AVG|MIN|MAX)\s*\(/i.test(havingBody);
      const hasAliasRef = /\b(total|count|cnt|avg|promedio|saldo|monto|ventas|neto|ingresos|ratio|tasa)\b/i.test(havingBody);
      if (!hasAggInHaving && !hasAliasRef) {
        diagnostics.push({
          id: 'sql-having-vs-where',
          severity: 'medium',
          category: 'efficiency',
          file: file.path,
          message: `La cláusula \`HAVING\` en ${file.path} filtra una condición que podría ir en \`WHERE\`.`,
          suggestion:
            'Mueve filtros sobre filas individuales a `WHERE` para reducir el volumen de datos antes de agrupar.',
        });
      }
    }

    // Integer division risk in SQLite
    if (/\b(?:COUNT|SUM)\s*\([^)]*\)\s*\/\s*(?:COUNT|SUM)\s*\(/i.test(clean) && !/1\.0|CAST\s*\([^)]+AS\s+(?:REAL|FLOAT|NUMERIC|DECIMAL)/i.test(clean)) {
      diagnostics.push({
        id: 'sql-int-division',
        severity: 'medium',
        category: 'robustness',
        file: file.path,
        message: `División entre agregaciones enteras sin conversión flotante en ${file.path}.`,
        suggestion:
          'Multiplica por `1.0` o usa `CAST(... AS REAL)` (y `NULLIF(denominador, 0)`) para evitar truncamiento entero y división por cero.',
      });
    }

    // NULL handling when LEFT JOIN or brief mentions nulls/zero
    const mentionsNull = /\b(null|coalesce|sin\s+\w+|cero|0\.0|faltant)\b/i.test(ctxLower);
    if ((/\bLEFT\s+(?:OUTER\s+)?JOIN\b/i.test(clean) || mentionsNull) && !/\b(COALESCE|IFNULL|NULLIF|IS\s+NULL|IS\s+NOT\s+NULL)\b/i.test(clean)) {
      diagnostics.push({
        id: 'sql-null-handling',
        severity: 'low',
        category: 'robustness',
        file: file.path,
        message: `No se observa manejo explícito de \`NULL\` (\`COALESCE\` / \`IFNULL\` / \`NULLIF\`) en ${file.path}.`,
        suggestion:
          'Asegura valores por defecto con `COALESCE(..., 0)` en agregaciones tras `LEFT JOIN` y protege divisores con `NULLIF`.',
      });
    }

    // Strengths
    if (/\bWITH\s+[a-z_]\w*\s+AS\s*\(/i.test(clean)) {
      strengths.push(`Uso de CTE (\`WITH\`) en ${file.path} que descompone la consulta en pasos legibles.`);
    }
    if (/\bOVER\s*\(/i.test(clean)) {
      strengths.push(`Uso de funciones de ventana (\`OVER (...)\`) en ${file.path} para cálculos analíticos en una pasada.`);
    }
    if (/\b(COALESCE|NULLIF)\s*\(/i.test(clean)) {
      strengths.push(`Manejo defensivo de valores nulos/divisores con \`COALESCE\`/\`NULLIF\` en ${file.path}.`);
    }
    if (/\bJOIN\b[\s\S]{1,80}\bON\b/i.test(upper)) {
      strengths.push(`Uniones explícitas \`JOIN ... ON\` con relaciones claras en ${file.path}.`);
    }
  }

  return { diagnostics, strengths, hasPlaceholders };
}

function analyzePython(
  files: WorkspaceFile[],
  stageContext: string
): { diagnostics: StaticDiagnostic[]; strengths: string[]; hasPlaceholders: boolean } {
  const diagnostics: StaticDiagnostic[] = [];
  const strengths: string[] = [];
  let hasPlaceholders = false;
  const ctxLower = stageContext.toLowerCase();

  for (const file of files) {
    const raw = file.content;
    const clean = stripPythonComments(raw);
    const lines = raw.split('\n');

    // Placeholders
    if (/\bNotImplementedError\b/.test(clean) || /^\s*pass\s*(#.*)?$/m.test(raw) || /#\s*(TODO|FIXME)/i.test(raw)) {
      hasPlaceholders = true;
      diagnostics.push({
        id: 'py-placeholder',
        severity: 'high',
        category: 'correctness',
        file: file.path,
        message: `Quedan placeholders sin implementar (\`NotImplementedError\`, \`pass\` o \`TODO\`) en ${file.path}.`,
        suggestion: 'Reemplaza todos los bloques pendientes con la implementación completa del contrato.',
      });
    }

    // Bare except
    if (/^\s*except\s*:/m.test(clean)) {
      diagnostics.push({
        id: 'py-bare-except',
        severity: 'high',
        category: 'robustness',
        file: file.path,
        message: `Bloque \`except:\` desnudo en ${file.path}.`,
        suggestion:
          'Captura excepciones específicas (por ejemplo `ValueError`, `KeyError`, `json.JSONDecodeError`) para no ocultar errores inesperados.',
      });
    }

    // Mutable default arguments
    if (/def\s+\w+\s*\([^)]*=\s*(\[\s*\]|\{\s*\})/.test(clean)) {
      diagnostics.push({
        id: 'py-mutable-default',
        severity: 'high',
        category: 'robustness',
        file: file.path,
        message: `Argumento por defecto mutable (\`=[]\` o \`={}\`) en ${file.path}.`,
        suggestion: 'Usa `None` como valor por defecto e inicializa la colección dentro de la función.',
      });
    }

    // Direct input mutation heuristic: param.sort() / param.append() / param.pop()
    const defMatches = [...clean.matchAll(/def\s+(\w+)\s*\(([^)]*)\)/g)];
    let mutatesParam = false;
    let missingTypeHints = 0;
    for (const m of defMatches) {
      const fnName = m[1];
      const paramsRaw = m[2];
      const paramNames = paramsRaw
        .split(',')
        .map((p) => p.trim().split(/[:=]/)[0].replace(/^\*+/, '').trim())
        .filter((p) => p && p !== 'self' && p !== 'cls');

      const lineStart = clean.slice(0, m.index).split('\n').length - 1;
      const defLine = clean.split('\n')[lineStart] || '';
      if (!fnName.startsWith('_') && paramNames.length > 0 && !defLine.includes('->') && !paramsRaw.includes(':')) {
        missingTypeHints += 1;
      }

      for (const p of paramNames) {
        const mutRe = new RegExp(`\\b${p}\\.(sort|reverse|clear|pop)\\s*\\(`);
        if (mutRe.test(clean)) {
          mutatesParam = true;
        }
      }
    }

    if (mutatesParam) {
      diagnostics.push({
        id: 'py-input-mutation',
        severity: 'medium',
        category: 'robustness',
        file: file.path,
        message: `Posible mutación directa de una colección de entrada (\`.sort()\`/\`.pop()\`/\`.clear()\`) en ${file.path}.`,
        suggestion: 'Usa `sorted(...)` o trabaja sobre una copia para preservar la inmutabilidad de los argumentos del llamador.',
      });
    }

    if (missingTypeHints > 0) {
      diagnostics.push({
        id: 'py-missing-type-hints',
        severity: 'low',
        category: 'readability',
        file: file.path,
        message: `Se detectaron ${missingTypeHints} función(es) pública(s) sin anotaciones de tipo en ${file.path}.`,
        suggestion: 'Añade type hints en parámetros y tipo de retorno (`-> ...`) para documentar el contrato de datos.',
      });
    }

    // Nested loops O(n^2) heuristic using indentation
    const cleanLines = clean.split('\n');
    let nestedLoopDetected = false;
    const forIndentStack: number[] = [];
    for (const line of cleanLines) {
      if (!line.trim()) continue;
      const indent = line.search(/\S/);
      while (forIndentStack.length > 0 && indent <= forIndentStack[forIndentStack.length - 1]) {
        forIndentStack.pop();
      }
      if (/^\s*for\s+.+\s+in\s+/.test(line)) {
        if (forIndentStack.length >= 1) {
          nestedLoopDetected = true;
          break;
        }
        forIndentStack.push(indent);
      }
    }
    if (nestedLoopDetected) {
      diagnostics.push({
        id: 'py-nested-loop',
        severity: 'medium',
        category: 'efficiency',
        file: file.path,
        message: `Bucles \`for\` anidados detectados en ${file.path} (posible complejidad O(n²)).`,
        suggestion:
          'Verifica si puedes indexar o agrupar con un `dict`/`defaultdict` o `deque` (ventana deslizante) para acercarte a O(n) o O(n log n).',
      });
    }

    // Debug print in non-main modules
    const isMainFile = /(^|\/)main\.py$/i.test(file.path);
    if (!isMainFile && /\bprint\s*\(/.test(clean)) {
      diagnostics.push({
        id: 'py-debug-print',
        severity: 'low',
        category: 'readability',
        file: file.path,
        message: `Llamadas \`print()\` detectadas en módulo de lógica ${file.path}.`,
        suggestion: 'Retorna estructuras de datos o lanza excepciones específicas; deja la salida estándar para el punto de entrada.',
      });
    }

    // Naive datetime usage
    const mentionsTz = /\b(utc|zona\s+horaria|timezone|timestamp|iso|aware)\b/i.test(ctxLower);
    if (
      /\bdatetime\.(now\s*\(\s*\)|utcnow\s*\(\s*\))/.test(clean) ||
      (mentionsTz && /\bdatetime\b/.test(clean) && !/\b(timezone|tzinfo|fromisoformat|UTC)\b/.test(clean))
    ) {
      diagnostics.push({
        id: 'py-naive-datetime',
        severity: 'high',
        category: 'robustness',
        file: file.path,
        message: `Manejo de fechas potencialmente sin zona horaria (naive \`datetime\`) en ${file.path}.`,
        suggestion:
          'Usa `datetime.now(timezone.utc)` y valida explícitamente `dt.tzinfo is not None and dt.utcoffset() is not None`.',
      });
    }

    // Strengths
    if (/@dataclass\s*\([^)]*frozen\s*=\s*True/.test(raw)) {
      strengths.push(`Modelado inmutable con \`@dataclass(frozen=True)\` en ${file.path}.`);
    }
    if (defMatches.length > 0 && missingTypeHints === 0) {
      strengths.push(`Contratos tipados con type hints consistentes en ${file.path}.`);
    }
    if (/\braise\s+ValueError\s*\(/.test(clean)) {
      strengths.push(`Validación defensiva con \`ValueError\` explícito en ${file.path}.`);
    }
    if (/\b(defaultdict|deque|sorted\()/.test(clean) && !nestedLoopDetected) {
      strengths.push(`Uso de estructuras eficientes (\`dict\`/\`deque\`/\`sorted\`) sin mutar la entrada en ${file.path}.`);
    }
    if (lines.length > 0 && /"""[\s\S]+?"""/.test(raw)) {
      strengths.push(`Documentación clara mediante docstrings en ${file.path}.`);
    }
  }

  return { diagnostics, strengths, hasPlaceholders };
}

function analyzeJava(files: WorkspaceFile[]): {
  diagnostics: StaticDiagnostic[];
  strengths: string[];
  hasPlaceholders: boolean;
} {
  const diagnostics: StaticDiagnostic[] = [];
  const strengths: string[] = [];
  let hasPlaceholders = false;

  for (const file of files) {
    const raw = file.content;
    const clean = stripJavaComments(raw);

    // Placeholders
    if (/\bUnsupportedOperationException\b/.test(clean) || /\/\/\s*(TODO|FIXME)/i.test(raw) || /\/\*\s*(TODO|FIXME)/i.test(raw)) {
      hasPlaceholders = true;
      diagnostics.push({
        id: 'java-placeholder',
        severity: 'high',
        category: 'correctness',
        file: file.path,
        message: `Quedan bloques sin implementar (\`UnsupportedOperationException\` o \`TODO\`) en ${file.path}.`,
        suggestion: 'Completa todos los métodos pendientes respetando las firmas e invariantes del contrato.',
      });
    }

    // Empty catch block
    if (/\bcatch\s*\([^)]*\)\s*\{\s*\}/.test(clean)) {
      diagnostics.push({
        id: 'java-empty-catch',
        severity: 'high',
        category: 'robustness',
        file: file.path,
        message: `Bloque \`catch\` vacío detectado en ${file.path}.`,
        suggestion:
          'No silencies excepciones; propaga una excepción de dominio descriptiva o maneja el error de forma explícita.',
      });
    }

    // String comparison with == or !=
    if (/("[^"]*"\s*(==|!=)\s*[a-zA-Z_]\w*|[a-zA-Z_]\w*\s*(==|!=)\s*"[^"]*")/.test(clean)) {
      diagnostics.push({
        id: 'java-string-equality',
        severity: 'high',
        category: 'correctness',
        file: file.path,
        message: `Comparación de \`String\` usando \`==\` o \`!=\` en ${file.path}.`,
        suggestion: 'Usa `Objects.equals(a, b)` o `"literal".equals(variable)` para comparar contenido en lugar de referencias.',
      });
    }

    // Public mutable fields (excluding static final constants and methods/classes)
    const fieldLines = clean.split('\n');
    const hasPublicMutableField = fieldLines.some((line) => {
      const trimmed = line.trim();
      if (!/^public\s+/.test(trimmed)) return false;
      if (/\b(class|interface|enum|record|static|final)\b/.test(trimmed)) return false;
      if (trimmed.includes('(')) return false;
      return /;\s*$/.test(trimmed);
    });
    if (hasPublicMutableField) {
      diagnostics.push({
        id: 'java-public-mutable-field',
        severity: 'medium',
        category: 'robustness',
        file: file.path,
        message: `Se detectaron campos \`public\` mutables en ${file.path}.`,
        suggestion:
          'Encapsula el estado interno con `private` (y `final` cuando no deba reasignarse) exponiendo solo getters o métodos de dominio.',
      });
    }

    // Non-final fields / encapsulation check
    const hasPrivateFields = /\bprivate\s+(?:final\s+)?[\w<>[\]]+\s+\w+\s*(=|;)/.test(clean);
    const hasPrivateFinal = /\bprivate\s+final\s+/.test(clean);
    if (hasPrivateFields && !hasPrivateFinal && !/\brecord\s+\w+/.test(clean)) {
      diagnostics.push({
        id: 'java-missing-final',
        severity: 'low',
        category: 'readability',
        file: file.path,
        message: `Los campos privados de ${file.path} no usan \`final\` para proteger invariantes inmutables.`,
        suggestion: 'Marca como `private final` los atributos que no cambian después de la construcción (como IDs o repositorios).',
      });
    }

    // System.out in domain logic
    const isMain = /(^|\/)Main\.java$/i.test(file.path);
    if (!isMain && /\bSystem\.out\.print/.test(clean)) {
      diagnostics.push({
        id: 'java-sysout',
        severity: 'low',
        category: 'readability',
        file: file.path,
        message: `Uso de \`System.out.print\` dentro de la lógica de dominio en ${file.path}.`,
        suggestion: 'Evita efectos secundarios en consola dentro de servicios/modelos; retorna resultados estructurados.',
      });
    }

    // Strengths
    if (hasPrivateFinal || /\brecord\s+\w+/.test(clean)) {
      strengths.push(`Buena encapsulación e inmutabilidad (\`private final\` / \`record\`) en ${file.path}.`);
    }
    if (/\b(IllegalArgumentException|IllegalStateException|Objects\.requireNonNull)\b/.test(clean)) {
      strengths.push(`Validación defensiva de precondiciones con excepciones explícitas en ${file.path}.`);
    }
    if (/\b(Map|HashMap|LinkedHashMap|Set|HashSet|PriorityQueue|Deque|ArrayDeque)\b/.test(clean)) {
      strengths.push(`Uso adecuado de colecciones estándar para acceso eficiente en ${file.path}.`);
    }
  }

  return { diagnostics, strengths, hasPlaceholders };
}

export function analyzeWorkspace(params: {
  track: Track;
  files: WorkspaceFile[];
  stageBrief?: string;
  objectives?: string[];
}): LocalAnalysisReport {
  const editableFiles = getEditableFiles(params.files);
  const totalLines = editableFiles.reduce((sum, f) => sum + f.content.split('\n').length, 0);
  const stageContext = [params.stageBrief || '', ...(params.objectives || [])].join('\n');

  let result: { diagnostics: StaticDiagnostic[]; strengths: string[]; hasPlaceholders: boolean };
  if (params.track === 'SQL') {
    result = analyzeSql(editableFiles, stageContext);
  } else if (params.track === 'PYTHON') {
    result = analyzePython(editableFiles, stageContext);
  } else {
    result = analyzeJava(editableFiles);
  }

  return {
    diagnostics: result.diagnostics,
    strengths: Array.from(new Set(result.strengths)),
    editableFileCount: editableFiles.length,
    totalLines,
    hasPlaceholders: result.hasPlaceholders,
  };
}

export function computeDeterministicRubric(params: {
  execution: SandboxExecutionResult;
  analysis: LocalAnalysisReport;
}): RubricBreakdown {
  const { execution, analysis } = params;
  const allPassed = execution.status === 'PASSED';
  const ratio = execution.testsTotal > 0 ? execution.testsPassed / execution.testsTotal : 0;

  let correctness = allPassed
    ? 100
    : execution.status === 'ERROR'
    ? 12
    : clamp(ratio * 68, 15, 65);
  let readability = allPassed ? 96 : 82;
  let robustness = allPassed ? 96 : 78;
  let efficiency = allPassed ? 96 : 84;

  const penaltyBySeverity: Record<DiagnosticSeverity, number> = {
    high: 14,
    medium: 8,
    low: 4,
  };

  for (const diag of analysis.diagnostics) {
    const penalty = penaltyBySeverity[diag.severity];
    if (diag.category === 'correctness') {
      correctness -= allPassed ? Math.round(penalty * 0.4) : Math.round(penalty * 0.5);
    } else if (diag.category === 'readability') {
      readability -= penalty;
    } else if (diag.category === 'robustness') {
      robustness -= penalty;
    } else if (diag.category === 'efficiency') {
      efficiency -= penalty;
    }
  }

  if (execution.executionMs > 2500) {
    efficiency -= 10;
  } else if (execution.executionMs > 1200) {
    efficiency -= 5;
  }

  if (analysis.strengths.length >= 2) {
    readability += 3;
    robustness += 2;
  }

  correctness = clamp(correctness, 0, 100);
  readability = clamp(readability, 20, 100);
  robustness = clamp(robustness, 20, 100);
  efficiency = clamp(efficiency, 20, 100);

  const weighted = allPassed
    ? correctness * 0.45 + robustness * 0.2 + readability * 0.2 + efficiency * 0.15
    : correctness * 0.55 + robustness * 0.2 + readability * 0.15 + efficiency * 0.1;

  const overall = allPassed ? clamp(weighted, 75, 100) : clamp(weighted, 10, 69);

  return {
    correctness,
    readability,
    robustness,
    efficiency,
    overall,
  };
}
