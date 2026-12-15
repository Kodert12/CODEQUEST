import type { SeedProject } from './logwatch.js';

const FINLEDGER_SCHEMA = {
  seedSql: `
CREATE TABLE accounts (
  id INTEGER PRIMARY KEY,
  account_code TEXT NOT NULL UNIQUE,
  holder_name TEXT NOT NULL,
  account_type TEXT NOT NULL,
  currency TEXT NOT NULL,
  status TEXT NOT NULL
);

CREATE TABLE ledger_entries (
  id INTEGER PRIMARY KEY,
  account_id INTEGER NOT NULL REFERENCES accounts(id),
  entry_type TEXT NOT NULL,
  amount REAL NOT NULL,
  merchant_ref TEXT NOT NULL,
  occurred_at TEXT NOT NULL
);

CREATE TABLE fraud_flags (
  id INTEGER PRIMARY KEY,
  account_id INTEGER NOT NULL REFERENCES accounts(id),
  severity TEXT NOT NULL,
  reason TEXT NOT NULL,
  flagged_at TEXT NOT NULL,
  resolved INTEGER NOT NULL
);

INSERT INTO accounts VALUES
  (1, 'ACC-101', 'Norte Distribuciones SAC', 'MERCHANT', 'USD', 'ACTIVE'),
  (2, 'ACC-102', 'Valeria Mendoza', 'CHECKING', 'USD', 'ACTIVE'),
  (3, 'ACC-103', 'Andes Tech EIRL', 'MERCHANT', 'USD', 'FROZEN'),
  (4, 'ACC-104', 'Fondo Reserva Alpha', 'TREASURY', 'USD', 'ACTIVE');

INSERT INTO ledger_entries VALUES
  (1,  1, 'CREDIT',   2000.0, 'DEP-INIT',    '2026-11-10T09:00:00Z'),
  (2,  1, 'DEBIT',     450.0, 'POS-CLOUD',   '2026-11-10T09:10:00Z'),
  (3,  1, 'DEBIT',     450.0, 'POS-CLOUD',   '2026-11-10T09:10:45Z'),
  (4,  1, 'REVERSAL',  450.0, 'POS-CLOUD',   '2026-11-10T09:15:00Z'),
  (5,  1, 'DEBIT',     300.0, 'PAY-VENDOR',  '2026-11-10T10:00:00Z'),
  (6,  2, 'CREDIT',   1200.0, 'PAYROLL-NOV', '2026-11-10T08:00:00Z'),
  (7,  2, 'DEBIT',     120.0, 'CAFE-LIMA',   '2026-11-10T08:30:00Z'),
  (8,  2, 'DEBIT',     120.0, 'CAFE-LIMA',   '2026-11-10T08:31:00Z'),
  (9,  2, 'DEBIT',     120.0, 'CAFE-LIMA',   '2026-11-10T08:32:01Z'),
  (10, 3, 'CREDIT',    500.0, 'SEED-TOPUP',  '2026-11-10T11:00:00Z'),
  (11, 3, 'DEBIT',     700.0, 'WIRE-EXT',    '2026-11-10T11:00:30Z'),
  (12, 3, 'DEBIT',     100.0, 'WIRE-FEE',    '2026-11-10T11:00:50Z');

INSERT INTO fraud_flags VALUES
  (1, 1, 'MEDIUM', 'Reintento rápido en POS-CLOUD',   '2026-11-10T09:11:00Z', 1),
  (2, 1, 'LOW',    'Cambio de terminal',              '2026-11-10T09:20:00Z', 0),
  (3, 3, 'HIGH',   'Sobregiro y cuenta congelada',    '2026-11-10T11:01:00Z', 0);
`,
  tables: [
    {
      name: 'accounts',
      columns: [
        { name: 'id', type: 'INTEGER', pk: true },
        { name: 'account_code', type: 'TEXT' },
        { name: 'holder_name', type: 'TEXT' },
        { name: 'account_type', type: 'TEXT' },
        { name: 'currency', type: 'TEXT' },
        { name: 'status', type: 'TEXT' },
      ],
    },
    {
      name: 'ledger_entries',
      columns: [
        { name: 'id', type: 'INTEGER', pk: true },
        { name: 'account_id', type: 'INTEGER', fk: 'accounts.id' },
        { name: 'entry_type', type: 'TEXT' },
        { name: 'amount', type: 'REAL' },
        { name: 'merchant_ref', type: 'TEXT' },
        { name: 'occurred_at', type: 'TEXT' },
      ],
    },
    {
      name: 'fraud_flags',
      columns: [
        { name: 'id', type: 'INTEGER', pk: true },
        { name: 'account_id', type: 'INTEGER', fk: 'accounts.id' },
        { name: 'severity', type: 'TEXT' },
        { name: 'reason', type: 'TEXT' },
        { name: 'flagged_at', type: 'TEXT' },
        { name: 'resolved', type: 'INTEGER' },
      ],
    },
  ],
};

export const sqlFintechProject: SeedProject = {
  slug: 'sql-fintech-ledger',
  track: 'SQL',
  title: 'Auditoría Transaccional y Saldos (FinLedger)',
  subtitle: 'Proyecto multi-etapa · Window Functions, LAG(), CTEs y Conciliación',
  description:
    'Construye el módulo de auditoría contable de una fintech sobre SQLite. Calcularás saldos corrientes cronológicos por cuenta, detectarás posibles cargos duplicados en ventanas de 60 segundos con LAG() y consolidarás un reporte de conciliación con clasificación de riesgo.',
  difficulty: 'ADVANCED',
  isBoss: false,
  skillTags: ['Window Functions', 'LAG & Time Windows', 'CTEs (WITH)', 'Financial Reconciliation'],
  estimatedMinutes: 60,
  orderIndex: 2,
  stages: [
    {
      stageIndex: 1,
      title: 'Saldos Corrientes por Cuenta (Window Functions)',
      briefMarkdown:
        'El equipo de tesorería de **FinLedger** necesita reconstruir el libro mayor cronológico con el saldo acumulado tras cada movimiento.\n\n**Reglas contables:**\n- En `ledger_entries`, `amount` siempre es positivo.\n- Los tipos `CREDIT` y `REVERSAL` suman (`+amount`); el tipo `DEBIT` resta (`-amount`).\n\nEscribe una consulta que devuelva exactamente las columnas:\n- `account_code`\n- `entry_id` (`le.id`)\n- `occurred_at`\n- `entry_type`\n- `signed_amount`\n- `running_balance` usando `SUM(...) OVER (PARTITION BY le.account_id ORDER BY le.occurred_at ASC, le.id ASC)`\n\nOrdena el resultado final por `account_code ASC, occurred_at ASC, entry_id ASC`.',
      objectives: [
        'Transformar entry_type en importes con signo mediante CASE WHEN.',
        'Calcular el saldo acumulado por cuenta con SUM(...) OVER (PARTITION BY ... ORDER BY ...).',
        'Mantener orden cronológico determinista usando id como desempate.',
      ],
      starterFiles: [
        {
          path: '01_running_balances.sql',
          language: 'sql',
          content: `-- Etapa 1: Saldos corrientes por cuenta con Window Functions
-- Columnas: account_code, entry_id, occurred_at, entry_type, signed_amount, running_balance

SELECT
  a.account_code,
  le.id AS entry_id,
  le.occurred_at,
  le.entry_type,
  0 AS signed_amount,
  0 AS running_balance
FROM ledger_entries le
JOIN accounts a ON a.id = le.account_id
ORDER BY a.account_code ASC, le.occurred_at ASC, le.id ASC;
`,
        },
      ],
      solutionFiles: [
        {
          path: '01_running_balances.sql',
          language: 'sql',
          content: `SELECT
  a.account_code,
  le.id AS entry_id,
  le.occurred_at,
  le.entry_type,
  CASE
    WHEN le.entry_type = 'DEBIT' THEN -le.amount
    ELSE le.amount
  END AS signed_amount,
  SUM(
    CASE
      WHEN le.entry_type = 'DEBIT' THEN -le.amount
      ELSE le.amount
    END
  ) OVER (
    PARTITION BY le.account_id
    ORDER BY le.occurred_at ASC, le.id ASC
  ) AS running_balance
FROM ledger_entries le
JOIN accounts a ON a.id = le.account_id
ORDER BY a.account_code ASC, le.occurred_at ASC, le.id ASC;`,
        },
      ],
      sqlSchema: FINLEDGER_SCHEMA,
      hints: [
        'Usa `CASE WHEN le.entry_type = \'DEBIT\' THEN -le.amount ELSE le.amount END` para obtener el monto con signo.',
        'Pasa esa misma expresión `CASE` dentro de `SUM(...) OVER (PARTITION BY le.account_id ORDER BY le.occurred_at ASC, le.id ASC)`.',
        'Incluye `le.id ASC` tanto en el `ORDER BY` de la ventana como en el `ORDER BY` final para garantizar determinismo.',
      ],
      testSuite: [
        {
          id: 'fin1_cols',
          name: 'Contrato de columnas de libro mayor',
          description: 'Devuelve account_code, entry_id, occurred_at, entry_type, signed_amount y running_balance.',
          visible: true,
          expectedColumns: [
            'account_code',
            'entry_id',
            'occurred_at',
            'entry_type',
            'signed_amount',
            'running_balance',
          ],
        },
        {
          id: 'fin1_rows',
          name: 'Cálculo de signos, extornos y saldos acumulados',
          description: 'Verifica CREDIT/REVERSAL positivos, DEBIT negativos y saldo negativo en ACC-103.',
          visible: true,
          orderSensitive: false,
          expectedRows: [
            ['ACC-101', 1, '2026-11-10T09:00:00Z', 'CREDIT', 2000, 2000],
            ['ACC-101', 2, '2026-11-10T09:10:00Z', 'DEBIT', -450, 1550],
            ['ACC-101', 3, '2026-11-10T09:10:45Z', 'DEBIT', -450, 1100],
            ['ACC-101', 4, '2026-11-10T09:15:00Z', 'REVERSAL', 450, 1550],
            ['ACC-101', 5, '2026-11-10T10:00:00Z', 'DEBIT', -300, 1250],
            ['ACC-102', 6, '2026-11-10T08:00:00Z', 'CREDIT', 1200, 1200],
            ['ACC-102', 7, '2026-11-10T08:30:00Z', 'DEBIT', -120, 1080],
            ['ACC-102', 8, '2026-11-10T08:31:00Z', 'DEBIT', -120, 960],
            ['ACC-102', 9, '2026-11-10T08:32:01Z', 'DEBIT', -120, 840],
            ['ACC-103', 10, '2026-11-10T11:00:00Z', 'CREDIT', 500, 500],
            ['ACC-103', 11, '2026-11-10T11:00:30Z', 'DEBIT', -700, -200],
            ['ACC-103', 12, '2026-11-10T11:00:50Z', 'DEBIT', -100, -300],
          ],
        },
        {
          id: 'fin1_hidden_order',
          name: 'Orden cronológico estricto por cuenta y fecha',
          description: 'Prueba oculta: valida el orden exacto de salida por account_code, occurred_at y entry_id.',
          visible: false,
          orderSensitive: true,
          minRows: 12,
          expectedRows: [
            ['ACC-101', 1, '2026-11-10T09:00:00Z', 'CREDIT', 2000, 2000],
            ['ACC-101', 2, '2026-11-10T09:10:00Z', 'DEBIT', -450, 1550],
            ['ACC-101', 3, '2026-11-10T09:10:45Z', 'DEBIT', -450, 1100],
            ['ACC-101', 4, '2026-11-10T09:15:00Z', 'REVERSAL', 450, 1550],
            ['ACC-101', 5, '2026-11-10T10:00:00Z', 'DEBIT', -300, 1250],
            ['ACC-102', 6, '2026-11-10T08:00:00Z', 'CREDIT', 1200, 1200],
            ['ACC-102', 7, '2026-11-10T08:30:00Z', 'DEBIT', -120, 1080],
            ['ACC-102', 8, '2026-11-10T08:31:00Z', 'DEBIT', -120, 960],
            ['ACC-102', 9, '2026-11-10T08:32:01Z', 'DEBIT', -120, 840],
            ['ACC-103', 10, '2026-11-10T11:00:00Z', 'CREDIT', 500, 500],
            ['ACC-103', 11, '2026-11-10T11:00:30Z', 'DEBIT', -700, -200],
            ['ACC-103', 12, '2026-11-10T11:00:50Z', 'DEBIT', -100, -300],
          ],
        },
      ],
    },
    {
      stageIndex: 2,
      title: 'Detección de Cargos Duplicados Consecutivos (LAG)',
      briefMarkdown:
        'Los reintentos de pasarela pueden generar cargos repetidos en pocos segundos.\n\nUsa una CTE (`WITH`) con `LAG(...) OVER (PARTITION BY le.account_id ORDER BY le.occurred_at ASC, le.id ASC)` para detectar **posibles cargos duplicados consecutivos**.\n\nUn movimiento `entry_id` se marca como posible duplicado cuando:\n1. Tanto el movimiento actual como el inmediatamente anterior en la misma cuenta tienen `entry_type = \'DEBIT\'`.\n2. Tienen exactamente el mismo `merchant_ref` y el mismo `amount`.\n3. La diferencia temporal es `<= 60` segundos (`0 <= seconds_diff <= 60`).\n\nDevuelve las columnas `account_code`, `entry_id`, `prev_entry_id`, `merchant_ref`, `amount`, `seconds_diff` ordenadas por `account_code ASC, entry_id ASC`.',
      objectives: [
        'Comparar filas consecutivas por cuenta usando LAG() sin self-joins costosos.',
        'Calcular diferencia exacta en segundos entre timestamps ISO-8601 en SQLite.',
        'Aplicar el umbral inclusivo <= 60 segundos excluyendo cargos a los 61 segundos o de distinto comercio/monto.',
      ],
      starterFiles: [
        {
          path: '02_duplicate_debits.sql',
          language: 'sql',
          content: `-- Etapa 2: Detección de débitos consecutivos duplicados en <= 60 segundos
-- Columnas: account_code, entry_id, prev_entry_id, merchant_ref, amount, seconds_diff

WITH ordered_entries AS (
  SELECT
    a.account_code,
    le.id AS entry_id,
    LAG(le.id) OVER (PARTITION BY le.account_id ORDER BY le.occurred_at ASC, le.id ASC) AS prev_entry_id,
    le.entry_type,
    le.merchant_ref,
    le.amount,
    le.occurred_at
  FROM ledger_entries le
  JOIN accounts a ON a.id = le.account_id
)
SELECT
  account_code,
  entry_id,
  prev_entry_id,
  merchant_ref,
  amount,
  0 AS seconds_diff
FROM ordered_entries
WHERE 1 = 0
ORDER BY account_code ASC, entry_id ASC;
`,
        },
      ],
      solutionFiles: [
        {
          path: '02_duplicate_debits.sql',
          language: 'sql',
          content: `WITH ordered_entries AS (
  SELECT
    a.account_code,
    le.id AS entry_id,
    LAG(le.id) OVER (PARTITION BY le.account_id ORDER BY le.occurred_at ASC, le.id ASC) AS prev_entry_id,
    le.entry_type,
    LAG(le.entry_type) OVER (PARTITION BY le.account_id ORDER BY le.occurred_at ASC, le.id ASC) AS prev_entry_type,
    le.merchant_ref,
    LAG(le.merchant_ref) OVER (PARTITION BY le.account_id ORDER BY le.occurred_at ASC, le.id ASC) AS prev_merchant_ref,
    le.amount,
    LAG(le.amount) OVER (PARTITION BY le.account_id ORDER BY le.occurred_at ASC, le.id ASC) AS prev_amount,
    CAST(strftime('%s', le.occurred_at) AS INTEGER)
      - CAST(
          strftime(
            '%s',
            LAG(le.occurred_at) OVER (PARTITION BY le.account_id ORDER BY le.occurred_at ASC, le.id ASC)
          ) AS INTEGER
        ) AS seconds_diff
  FROM ledger_entries le
  JOIN accounts a ON a.id = le.account_id
)
SELECT
  account_code,
  entry_id,
  prev_entry_id,
  merchant_ref,
  amount,
  seconds_diff
FROM ordered_entries
WHERE entry_type = 'DEBIT'
  AND prev_entry_type = 'DEBIT'
  AND merchant_ref = prev_merchant_ref
  AND amount = prev_amount
  AND seconds_diff >= 0
  AND seconds_diff <= 60
ORDER BY account_code ASC, entry_id ASC;`,
        },
      ],
      sqlSchema: FINLEDGER_SCHEMA,
      hints: [
        'Extrae con `LAG(...)` tanto `id`, `entry_type`, `merchant_ref`, `amount` como `occurred_at` particionando por `le.account_id`.',
        'En SQLite puedes calcular los segundos entre fechas ISO-8601 con `CAST(strftime(\'%s\', occurred_at) AS INTEGER) - CAST(strftime(\'%s\', prev_occurred_at) AS INTEGER)`.',
        'Verifica que `seconds_diff <= 60` sea inclusivo (60s entra, 61s no) y exige que `merchant_ref = prev_merchant_ref` y `amount = prev_amount`.',
      ],
      testSuite: [
        {
          id: 'fin2_cols',
          name: 'Columnas de reporte de duplicados',
          description: 'Devuelve account_code, entry_id, prev_entry_id, merchant_ref, amount y seconds_diff.',
          visible: true,
          expectedColumns: [
            'account_code',
            'entry_id',
            'prev_entry_id',
            'merchant_ref',
            'amount',
            'seconds_diff',
          ],
        },
        {
          id: 'fin2_rows',
          name: 'Detección exacta y frontera de 60s vs 61s',
          description: 'Detecta los cargos de 45s (ACC-101) y 60s exactos (ACC-102); ignora 61s y montos distintos.',
          visible: true,
          orderSensitive: false,
          expectedRows: [
            ['ACC-101', 3, 2, 'POS-CLOUD', 450, 45],
            ['ACC-102', 8, 7, 'CAFE-LIMA', 120, 60],
          ],
        },
        {
          id: 'fin2_hidden_order',
          name: 'Ordenamiento determinista y conteo exacto',
          description: 'Prueba oculta: valida exactamente 2 coincidencias ordenadas por account_code y entry_id.',
          visible: false,
          orderSensitive: true,
          minRows: 2,
          expectedRows: [
            ['ACC-101', 3, 2, 'POS-CLOUD', 450, 45],
            ['ACC-102', 8, 7, 'CAFE-LIMA', 120, 60],
          ],
        },
      ],
    },
    {
      stageIndex: 3,
      title: 'Conciliación por Cuenta con CTEs y Clasificación de Riesgo',
      briefMarkdown:
        'Para el cierre diario de cumplimiento, crea la vista `vw_account_reconciliation` usando CTEs (`WITH`) y `CASE` para evaluar **todas** las cuentas (incluidas las que no tienen movimientos).\n\n**Columnas requeridas en la vista:**\n- `account_code`, `holder_name`, `status`\n- `tx_count`: cantidad total de movimientos en `ledger_entries` (`0` si no tiene).\n- `net_balance`: saldo neto (`CREDIT` y `REVERSAL` positivos, `DEBIT` negativos; `0` si no tiene movimientos).\n- `open_flags`: cantidad de alertas en `fraud_flags` con `resolved = 0` (`0` si no tiene).\n- `risk_level`:\n  - `\'CRITICAL\'` si `status = \'FROZEN\'`, o `net_balance < 0`, o tiene al menos una alerta abierta con `severity = \'HIGH\'`.\n  - `\'REVIEW\'` si no es `CRITICAL` pero tiene `open_flags > 0`.\n  - `\'NORMAL\'` en cualquier otro caso.\n\nAl final del script ejecuta: `SELECT * FROM vw_account_reconciliation ORDER BY account_code ASC;`',
      objectives: [
        'Encapsular agregaciones independientes de ledger_entries y fraud_flags en CTEs separadas.',
        'Preservar cuentas sin actividad mediante LEFT JOIN y COALESCE.',
        'Clasificar riesgo operativo con CASE evaluando prioridad CRITICAL -> REVIEW -> NORMAL.',
      ],
      starterFiles: [
        {
          path: '03_reconciliation_report.sql',
          language: 'sql',
          content: `-- Etapa 3: Vista vw_account_reconciliation con CTEs y clasificación CASE

CREATE VIEW vw_account_reconciliation AS
WITH ledger_summary AS (
  SELECT
    account_id,
    COUNT(id) AS tx_count,
    0 AS net_balance
  FROM ledger_entries
  GROUP BY account_id
)
SELECT
  a.account_code,
  a.holder_name,
  a.status,
  COALESCE(ls.tx_count, 0) AS tx_count,
  COALESCE(ls.net_balance, 0) AS net_balance,
  0 AS open_flags,
  'NORMAL' AS risk_level
FROM accounts a
LEFT JOIN ledger_summary ls ON ls.account_id = a.id;

SELECT * FROM vw_account_reconciliation ORDER BY account_code ASC;
`,
        },
      ],
      solutionFiles: [
        {
          path: '03_reconciliation_report.sql',
          language: 'sql',
          content: `CREATE VIEW vw_account_reconciliation AS
WITH ledger_summary AS (
  SELECT
    account_id,
    COUNT(id) AS tx_count,
    COALESCE(
      SUM(CASE WHEN entry_type = 'DEBIT' THEN -amount ELSE amount END),
      0
    ) AS net_balance
  FROM ledger_entries
  GROUP BY account_id
),
flag_summary AS (
  SELECT
    account_id,
    COUNT(id) AS open_flags,
    SUM(CASE WHEN severity = 'HIGH' THEN 1 ELSE 0 END) AS high_open_flags
  FROM fraud_flags
  WHERE resolved = 0
  GROUP BY account_id
)
SELECT
  a.account_code,
  a.holder_name,
  a.status,
  COALESCE(ls.tx_count, 0) AS tx_count,
  COALESCE(ls.net_balance, 0) AS net_balance,
  COALESCE(fs.open_flags, 0) AS open_flags,
  CASE
    WHEN a.status = 'FROZEN'
      OR COALESCE(ls.net_balance, 0) < 0
      OR COALESCE(fs.high_open_flags, 0) > 0 THEN 'CRITICAL'
    WHEN COALESCE(fs.open_flags, 0) > 0 THEN 'REVIEW'
    ELSE 'NORMAL'
  END AS risk_level
FROM accounts a
LEFT JOIN ledger_summary ls ON ls.account_id = a.id
LEFT JOIN flag_summary fs ON fs.account_id = a.id;

SELECT * FROM vw_account_reconciliation ORDER BY account_code ASC;`,
        },
      ],
      sqlSchema: FINLEDGER_SCHEMA,
      hints: [
        'Agrega `ledger_entries` y `fraud_flags` en CTEs distintas antes de unirlas a `accounts`, para evitar multiplicar filas al hacer JOIN.',
        'En la CTE de `fraud_flags`, filtra `WHERE resolved = 0` para no contar alertas ya resueltas.',
        'En el `CASE` final, evalúa primero la condición `CRITICAL` (`FROZEN`, saldo negativo o flag `HIGH` abierto) y luego `REVIEW` (`open_flags > 0`).',
      ],
      testSuite: [
        {
          id: 'fin3_cols',
          name: 'Esquema de vista vw_account_reconciliation',
          description: 'Devuelve las 7 columnas esperadas del reporte ejecutivo.',
          visible: true,
          expectedColumns: [
            'account_code',
            'holder_name',
            'status',
            'tx_count',
            'net_balance',
            'open_flags',
            'risk_level',
          ],
        },
        {
          id: 'fin3_rows',
          name: 'Conciliación completa y niveles de riesgo',
          description: 'Incluye ACC-104 sin movimientos y clasifica REVIEW, NORMAL y CRITICAL correctamente.',
          visible: true,
          orderSensitive: true,
          expectedRows: [
            ['ACC-101', 'Norte Distribuciones SAC', 'ACTIVE', 5, 1250, 1, 'REVIEW'],
            ['ACC-102', 'Valeria Mendoza', 'ACTIVE', 4, 840, 0, 'NORMAL'],
            ['ACC-103', 'Andes Tech EIRL', 'FROZEN', 3, -300, 1, 'CRITICAL'],
            ['ACC-104', 'Fondo Reserva Alpha', 'ACTIVE', 0, 0, 0, 'NORMAL'],
          ],
        },
        {
          id: 'fin3_hidden_view',
          name: 'Consulta directa sobre la vista persistida',
          description: 'Prueba oculta: consulta vw_account_reconciliation validando cuentas críticas y sin actividad.',
          visible: false,
          verifySql:
            "SELECT account_code, tx_count, net_balance, open_flags, risk_level FROM vw_account_reconciliation WHERE account_code IN ('ACC-103', 'ACC-104') ORDER BY account_code ASC;",
          orderSensitive: true,
          expectedRows: [
            ['ACC-103', 3, -300, 1, 'CRITICAL'],
            ['ACC-104', 0, 0, 0, 'NORMAL'],
          ],
        },
      ],
    },
  ],
};
