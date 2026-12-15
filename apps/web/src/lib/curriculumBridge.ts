export interface AcademiaLessonRef {
  id: string;
  level: number;
  title: string;
}

export interface EnglishTerm {
  term: string;
  meaning: string;
}

export interface ProjectCurriculumBridge {
  slug: string;
  recommendedLevel: string;
  academiaLessons: AcademiaLessonRef[];
  mathLogicFocus: string[];
  englishGlossary: EnglishTerm[];
}

export interface AcademiaProgressSnapshot {
  initialized: boolean;
  xp: number;
  completedIds: Set<string>;
  completedByTrack: {
    SQL: number;
    PYTHON: number;
    JAVA: number;
    REALMS: number;
  };
  totalCompletedLessons: number;
}

const TOTAL_LESSONS_PER_TRACK = 30;
export const TOTAL_ACADEMIA_LESSONS = TOTAL_LESSONS_PER_TRACK * 3;

export function readAcademiaProgress(): AcademiaProgressSnapshot {
  const empty: AcademiaProgressSnapshot = {
    initialized: false,
    xp: 0,
    completedIds: new Set<string>(),
    completedByTrack: { SQL: 0, PYTHON: 0, JAVA: 0, REALMS: 0 },
    totalCompletedLessons: 0,
  };

  if (typeof window === 'undefined') return empty;
  try {
    const raw = window.localStorage.getItem('cq1');
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as {
      name?: string;
      xp?: number;
      wins?: Record<string, unknown>;
    };
    const wins = parsed.wins && typeof parsed.wins === 'object' ? Object.keys(parsed.wins) : [];
    const completedIds = new Set(wins);

    let sql = 0;
    let py = 0;
    let java = 0;
    let realms = 0;

    for (const id of completedIds) {
      if (/^sql(intro)?\d+$/.test(id)) sql += 1;
      else if (/^py(intro)?\d+$/.test(id)) py += 1;
      else if (/^java(intro)?\d+$/.test(id)) java += 1;
      else if (/^Realm/i.test(id)) realms += 1;
    }

    return {
      initialized: Boolean(parsed.name || wins.length > 0 || (parsed.xp ?? 0) > 0),
      xp: typeof parsed.xp === 'number' ? parsed.xp : 0,
      completedIds,
      completedByTrack: {
        SQL: Math.min(sql, TOTAL_LESSONS_PER_TRACK),
        PYTHON: Math.min(py, TOTAL_LESSONS_PER_TRACK),
        JAVA: Math.min(java, TOTAL_LESSONS_PER_TRACK),
        REALMS: realms,
      },
      totalCompletedLessons: Math.min(sql + py + java, TOTAL_ACADEMIA_LESSONS),
    };
  } catch {
    return empty;
  }
}

export const PROJECT_CURRICULUM_BRIDGE: Record<string, ProjectCurriculumBridge> = {
  'sql-retail-analytics': {
    slug: 'sql-retail-analytics',
    recommendedLevel: 'Academia SQL · Niveles 1 a 4',
    academiaLessons: [
      { id: 'sqlintro3', level: 1, title: 'Alias y significado' },
      { id: 'sqlintro6', level: 2, title: 'Orden y desempate' },
      { id: 'sql3', level: 3, title: 'Resumir con agregaciones' },
      { id: 'sql5', level: 4, title: 'Agrupar por una clave' },
      { id: 'sql7', level: 4, title: 'Relacionar tablas con JOIN' },
      { id: 'sql19', level: 6, title: 'Proyecto · Informe con CTE' },
    ],
    mathLogicFocus: [
      'Cálculo de ingresos netos: precio × cantidad × (1 − descuento) y redondeo decimal.',
      'Ordenamiento determinista con criterio principal y desempate secundario.',
      'Clasificación condicional por rangos numéricos usando CASE WHEN.',
    ],
    englishGlossary: [
      { term: 'revenue / net_revenue', meaning: 'Ingresos brutos / ingresos netos tras descuentos.' },
      { term: 'tier / rank', meaning: 'Nivel o posición dentro de un ranking.' },
      { term: 'discount / refund', meaning: 'Descuento aplicado o devolución/reembolso.' },
    ],
  },

  'sql-fintech-ledger': {
    slug: 'sql-fintech-ledger',
    recommendedLevel: 'Academia SQL · Niveles 4 a 6',
    academiaLessons: [
      { id: 'sql5', level: 4, title: 'Agrupar por una clave' },
      { id: 'sql7', level: 4, title: 'Relacionar tablas con JOIN' },
      { id: 'sql17', level: 6, title: 'Transacciones y reversión' },
      { id: 'sql18', level: 6, title: 'Ventanas y acumulados' },
      { id: 'sql19', level: 6, title: 'Proyecto · Informe con CTE' },
    ],
    mathLogicFocus: [
      'Sumas acumuladas (running balance) respetando signo positivo (crédito) y negativo (débito).',
      'Diferencias temporales entre filas consecutivas con LAG() para detectar cargos duplicados.',
      'Conciliación contable: saldo esperado vs saldo real con tolerancia cero.',
    ],
    englishGlossary: [
      { term: 'ledger / entry', meaning: 'Libro contable y cada asiento/movimiento registrado.' },
      { term: 'running balance', meaning: 'Saldo acumulado fila por fila en orden cronológico.' },
      { term: 'reconciliation', meaning: 'Conciliación entre movimientos y saldo reportado.' },
    ],
  },

  'sql-boss-audit': {
    slug: 'sql-boss-audit',
    recommendedLevel: 'Academia SQL · Niveles 4 a 5 (Debugging)',
    academiaLessons: [
      { id: 'sql5', level: 4, title: 'Agrupar por una clave' },
      { id: 'sql6', level: 4, title: 'Filtrar grupos con HAVING' },
      { id: 'sql7', level: 4, title: 'Relacionar tablas con JOIN' },
      { id: 'sql9', level: 4, title: 'Proyecto · Ausencias (LEFT JOIN)' },
    ],
    mathLogicFocus: [
      'Cardinalidad en uniones: por qué un JOIN mal planteado multiplica filas y duplica sumas.',
      'Aritmética con NULL: en SQL, cualquier suma con NULL requiere COALESCE(..., 0).',
    ],
    englishGlossary: [
      { term: 'audit / hotfix', meaning: 'Auditoría de integridad y corrección urgente en producción.' },
      { term: 'fan-out / duplicate', meaning: 'Multiplicación accidental de filas al unir tablas.' },
      { term: 'coalesce', meaning: 'Función que devuelve el primer valor no nulo.' },
    ],
  },

  'python-stockpulse': {
    slug: 'python-stockpulse',
    recommendedLevel: 'Academia Python · Niveles 3 a 6',
    academiaLessons: [
      { id: 'py5', level: 4, title: 'Funciones y parámetros' },
      { id: 'py7', level: 4, title: 'Diccionarios y claves' },
      { id: 'py11', level: 5, title: 'Excepciones concretas' },
      { id: 'py12', level: 5, title: 'Objetos con estado' },
      { id: 'py15', level: 6, title: 'Leer una respuesta JSON' },
      { id: 'py19', level: 6, title: 'Proyecto · Entregar JSON' },
    ],
    mathLogicFocus: [
      'Invariantes de dominio: stock ≥ 0 y precio > 0 validados antes de mutar estado.',
      'Búsqueda eficiente en O(1) indexando productos por SKU en diccionarios.',
      'Tolerancia a fallos en lotes: separar registros válidos de errores sin abortar el pipeline.',
    ],
    englishGlossary: [
      { term: 'SKU / stock', meaning: 'Código único de producto y cantidad disponible en inventario.' },
      { term: 'batch / payload', meaning: 'Lote de datos y contenido recibido en un mensaje/JSON.' },
      { term: 'raise / ValueError', meaning: 'Lanzar una excepción explícita por valor inválido.' },
    ],
  },

  'python-logwatch': {
    slug: 'python-logwatch',
    recommendedLevel: 'Academia Python · Niveles 4 a 6',
    academiaLessons: [
      { id: 'pyintro6', level: 2, title: 'Comparaciones y booleanos' },
      { id: 'py7', level: 4, title: 'Diccionarios y claves' },
      { id: 'py11', level: 5, title: 'Excepciones concretas' },
      { id: 'py13', level: 5, title: 'Módulos y funciones' },
      { id: 'py15', level: 6, title: 'Leer una respuesta JSON' },
      { id: 'py16', level: 6, title: 'Automatizar un reporte' },
    ],
    mathLogicFocus: [
      'Intervalos cerrados de tiempo: ventana inclusiva [t − window, t] (300 s entra, 301 s sale).',
      'Ordenamiento estable con clave compuesta (timestamp, índice de entrada) para desempates.',
      'Máquina de estados finita: disparar una alerta por episodio y rearmar tras éxito o caída bajo umbral.',
    ],
    englishGlossary: [
      { term: 'threshold / window', meaning: 'Umbral mínimo de fallos y ventana de tiempo en segundos.' },
      { term: 'timezone-aware (UTC)', meaning: 'Fecha/hora que incluye explícitamente su zona horaria.' },
      { term: 'immutable / frozen', meaning: 'Objeto que no puede modificarse después de crearse.' },
    ],
  },

  'python-boss-hotfix': {
    slug: 'python-boss-hotfix',
    recommendedLevel: 'Academia Python · Niveles 2 a 5 (Debugging)',
    academiaLessons: [
      { id: 'pyintro3', level: 1, title: 'Operaciones y prioridad' },
      { id: 'py5', level: 4, title: 'Funciones y parámetros' },
      { id: 'py6', level: 4, title: 'Listas e índices' },
      { id: 'py12', level: 5, title: 'Objetos con estado' },
    ],
    mathLogicFocus: [
      'Precisión decimal y redondeo monetario (evitar errores binarios de punto flotante).',
      'Estado compartido vs estado aislado: por qué un argumento por defecto mutable `=[]` contamina carritos.',
    ],
    englishGlossary: [
      { term: 'mutable default', meaning: 'Lista o diccionario usado como valor por defecto compartido entre llamadas.' },
      { term: 'rounding / subtotal', meaning: 'Redondeo numérico y suma parcial antes de impuestos/descuentos.' },
    ],
  },

  'java-vaultcore': {
    slug: 'java-vaultcore',
    recommendedLevel: 'Academia Java · Niveles 3 a 6',
    academiaLessons: [
      { id: 'javaintro3', level: 1, title: 'Decimales y división' },
      { id: 'java4', level: 3, title: 'Banco · Retiros' },
      { id: 'java8', level: 4, title: 'Encapsular un dato' },
      { id: 'java10', level: 5, title: 'Herencia y especialización' },
      { id: 'java11', level: 5, title: 'Interfaces y contratos' },
      { id: 'java14', level: 5, title: 'Banco · Validar antes de descontar' },
      { id: 'java19', level: 6, title: 'Banco · Precisión decimal' },
    ],
    mathLogicFocus: [
      'Aritmética financiera exacta con `BigDecimal` (o centavos) para evitar pérdida de precisión.',
      'Atomicidad en transferencias: validar fondos antes de debitar para que la suma total de saldos se conserve.',
    ],
    englishGlossary: [
      { term: 'withdraw / deposit', meaning: 'Retirar fondos / depositar fondos en una cuenta.' },
      { term: 'fee policy / overdraft', meaning: 'Política de comisiones y sobregiro permitido.' },
      { term: 'atomic transfer', meaning: 'Transferencia que se completa entera o no modifica ninguna cuenta.' },
    ],
  },

  'java-taskflow-engine': {
    slug: 'java-taskflow-engine',
    recommendedLevel: 'Academia Java · Niveles 4 a 6',
    academiaLessons: [
      { id: 'java7', level: 4, title: 'Clases, objetos y referencias' },
      { id: 'java11', level: 5, title: 'Interfaces y contratos' },
      { id: 'java12', level: 5, title: 'Colecciones dinámicas' },
      { id: 'java13', level: 5, title: 'Excepciones al convertir' },
      { id: 'java16', level: 6, title: 'Mapas por clave' },
      { id: 'java17', level: 6, title: 'Procesar colecciones' },
    ],
    mathLogicFocus: [
      'Orden total con `Comparable`: prioridad descendente y desempate FIFO por secuencia de llegada.',
      'Deduplicación en O(1) combinando una cola prioritaria (`PriorityQueue`) con un conjunto (`HashSet`).',
      'Límite acotado de reintentos (`maxRetries`) con transición determinista de estados.',
    ],
    englishGlossary: [
      { term: 'priority queue / poll', meaning: 'Cola ordenada por prioridad y extracción del siguiente elemento.' },
      { term: 'retry / backoff', meaning: 'Reintento automático ante fallo transitorio.' },
      { term: 'deduplication', meaning: 'Evitar encolar dos veces una tarea activa con el mismo ID.' },
    ],
  },

  'java-boss-refactor': {
    slug: 'java-boss-refactor',
    recommendedLevel: 'Academia Java · Niveles 2 a 5 (Debugging)',
    academiaLessons: [
      { id: 'javaintro5', level: 2, title: 'Comparaciones y boolean' },
      { id: 'java7', level: 4, title: 'Clases, objetos y referencias' },
      { id: 'java8', level: 4, title: 'Encapsular un dato' },
      { id: 'java9', level: 4, title: 'Banco · Sombreado de nombres' },
      { id: 'java12', level: 5, title: 'Colecciones dinámicas' },
    ],
    mathLogicFocus: [
      'Igualdad por valor (`.equals`) frente a igualdad por referencia de memoria (`==`).',
      'Copias defensivas (`List.copyOf` / `new ArrayList<>`) para proteger el estado interno contra mutaciones externas.',
    ],
    englishGlossary: [
      { term: 'NullPointerException (NPE)', meaning: 'Error al invocar un método sobre una referencia nula.' },
      { term: 'defensive copy', meaning: 'Copia independiente de una colección para evitar fugas de encapsulación.' },
    ],
  },
};

export function getProjectReadiness(
  slug: string,
  progress: AcademiaProgressSnapshot
): {
  bridge: ProjectCurriculumBridge | null;
  completedCount: number;
  totalCount: number;
  percent: number;
} {
  const bridge = PROJECT_CURRICULUM_BRIDGE[slug] || null;
  if (!bridge) {
    return { bridge: null, completedCount: 0, totalCount: 0, percent: 0 };
  }
  const totalCount = bridge.academiaLessons.length;
  const completedCount = bridge.academiaLessons.filter((l) =>
    progress.completedIds.has(l.id)
  ).length;
  const percent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
  return { bridge, completedCount, totalCount, percent };
}
