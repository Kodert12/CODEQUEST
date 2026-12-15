import 'dotenv/config';
import { prisma } from './lib/prisma.js';
import { logwatchProject, type SeedProject } from './projects/logwatch.js';
import { sqlFintechProject } from './projects/sql-fintech.js';
import { javaTaskflowProject } from './projects/java-taskflow.js';

const RETAIL_SCHEMA = {
  seedSql: `
CREATE TABLE customers (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  segment TEXT NOT NULL,
  city TEXT NOT NULL
);
CREATE TABLE products (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  unit_price REAL NOT NULL
);
CREATE TABLE orders (
  id INTEGER PRIMARY KEY,
  customer_id INTEGER NOT NULL REFERENCES customers(id),
  status TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE order_items (
  id INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders(id),
  product_id INTEGER NOT NULL REFERENCES products(id),
  quantity INTEGER NOT NULL
);

INSERT INTO customers VALUES
  (1, 'Ana', 'VIP', 'Lima'),
  (2, 'Luis', 'Standard', 'Cusco'),
  (3, 'Eva', 'VIP', 'Lima'),
  (4, 'Mateo', 'Standard', 'Arequipa');

INSERT INTO products VALUES
  (1, 'Laptop Pro', 'Hardware', 1200),
  (2, 'Teclado Mecánico', 'Peripherals', 150),
  (3, 'Monitor 4K', 'Hardware', 450),
  (4, 'Cable HDMI', 'Peripherals', 25);

INSERT INTO orders VALUES
  (1, 1, 'PAID', '2026-10-01'),
  (2, 2, 'PAID', '2026-10-02'),
  (3, 1, 'CANCELLED', '2026-10-03'),
  (4, 3, 'PAID', '2026-10-04');

INSERT INTO order_items VALUES
  (1, 1, 1, 1),
  (2, 1, 2, 2),
  (3, 2, 3, 1),
  (4, 2, 4, 2),
  (5, 3, 1, 2),
  (6, 4, 3, 2);
`,
  tables: [
    {
      name: 'customers',
      columns: [
        { name: 'id', type: 'INTEGER', pk: true },
        { name: 'name', type: 'TEXT' },
        { name: 'segment', type: 'TEXT' },
        { name: 'city', type: 'TEXT' },
      ],
    },
    {
      name: 'products',
      columns: [
        { name: 'id', type: 'INTEGER', pk: true },
        { name: 'name', type: 'TEXT' },
        { name: 'category', type: 'TEXT' },
        { name: 'unit_price', type: 'REAL' },
      ],
    },
    {
      name: 'orders',
      columns: [
        { name: 'id', type: 'INTEGER', pk: true },
        { name: 'customer_id', type: 'INTEGER', fk: 'customers.id' },
        { name: 'status', type: 'TEXT' },
        { name: 'created_at', type: 'TEXT' },
      ],
    },
    {
      name: 'order_items',
      columns: [
        { name: 'id', type: 'INTEGER', pk: true },
        { name: 'order_id', type: 'INTEGER', fk: 'orders.id' },
        { name: 'product_id', type: 'INTEGER', fk: 'products.id' },
        { name: 'quantity', type: 'INTEGER' },
      ],
    },
  ],
};

const projectsData: SeedProject[] = [
  {
    slug: 'sql-retail-analytics',
    track: 'SQL' as const,
    title: 'Motor Analítico de E-Commerce (RetailOps)',
    subtitle: 'Proyecto multi-etapa · Joins, CTEs, Window Functions y Vistas',
    description:
      'Construye la capa analítica de una tienda real en SQL. Pasarás de consolidar ingresos por categoría excluyendo órdenes canceladas hasta rankear clientes con CTEs y exponer una vista ejecutiva.',
    difficulty: 'INTERMEDIATE' as const,
    isBoss: false,
    skillTags: ['SQL Joins', 'Aggregations', 'CTEs & Window Functions', 'Views'],
    estimatedMinutes: 45,
    orderIndex: 1,
    stages: [
      {
        stageIndex: 1,
        title: 'Ingresos Netos por Categoría',
        briefMarkdown:
          'El equipo financiero necesita conocer las ventas reales por categoría de producto.\n\nEscribe una consulta que devuelva **exactamente** tres columnas: `category`, `units_sold` (suma de cantidades) y `revenue` (suma de `quantity * unit_price`).\n\n**Regla de negocio:** incluye únicamente órdenes con `status = \'PAID\'`. Ordena por `revenue` descendente.',
        objectives: [
          'Unir order_items, orders y products con JOIN explícito.',
          'Filtrar órdenes con status = \'PAID\' para evitar contar compras canceladas.',
          'Agrupar por categoría y ordenar de mayor a menor ingreso.',
        ],
        starterFiles: [
          {
            path: '01_category_revenue.sql',
            language: 'sql',
            content: `-- Etapa 1: Ingresos netos por categoría (solo órdenes PAID)
-- Columnas requeridas: category, units_sold, revenue

SELECT
  p.category,
  SUM(oi.quantity) AS units_sold
FROM order_items oi
-- Completa los JOINs, el filtro WHERE y el ordenamiento
;
`,
          },
        ],
        solutionFiles: [
          {
            path: '01_category_revenue.sql',
            language: 'sql',
            content: `SELECT
  p.category,
  SUM(oi.quantity) AS units_sold,
  SUM(oi.quantity * p.unit_price) AS revenue
FROM order_items oi
JOIN orders o ON o.id = oi.order_id
JOIN products p ON p.id = oi.product_id
WHERE o.status = 'PAID'
GROUP BY p.category
ORDER BY revenue DESC;`,
          },
        ],
        sqlSchema: RETAIL_SCHEMA,
        hints: [
          'Necesitas enlazar order_items con orders (por order_id) y con products (por product_id).',
          'Calcula revenue como SUM(oi.quantity * p.unit_price).',
          'Filtra WHERE o.status = \'PAID\' antes de agrupar con GROUP BY p.category.',
        ],
        testSuite: [
          {
            id: 'sql1_cols',
            name: 'Esquema de columnas exacto',
            description: 'Devuelve las columnas category, units_sold y revenue.',
            visible: true,
            expectedColumns: ['category', 'units_sold', 'revenue'],
          },
          {
            id: 'sql1_rows',
            name: 'Cálculo neto excluyendo CANCELLED',
            description: 'Hardware debe sumar 2550 y Peripherals 350, ordenados DESC.',
            visible: true,
            orderSensitive: true,
            expectedRows: [
              ['Hardware', 4, 2550],
              ['Peripherals', 4, 350],
            ],
          },
          {
            id: 'sql1_hidden',
            name: 'Invariante con orden adicional',
            description: 'Valida que no se incluyan órdenes canceladas.',
            visible: false,
            verifySql: `
              SELECT COUNT(*) AS cnt FROM (
                SELECT p.category FROM order_items oi
                JOIN orders o ON o.id = oi.order_id
                JOIN products p ON p.id = oi.product_id
                WHERE o.status = 'PAID'
                GROUP BY p.category
              );
            `,
            expectedRows: [[2]],
          },
        ],
      },
      {
        stageIndex: 2,
        title: 'Ranking de Clientes con CTE y Window Function',
        briefMarkdown:
          'Ahora debemos evaluar a **todos** los clientes registrados, incluso si aún no tienen compras pagadas.\n\nCrea una CTE (`WITH`) que calcule el gasto neto (`PAID`) de cada cliente y luego genera un informe con:\n- `customer_name`\n- `total_spent` (0 si no tiene compras pagadas, usando `COALESCE`)\n- `spend_rank` usando `RANK() OVER (ORDER BY total_spent DESC)`\n\nOrdena por `spend_rank ASC, customer_name ASC`.',
        objectives: [
          'Usar LEFT JOIN desde customers para no perder clientes sin órdenes PAID.',
          'Normalizar nulos con COALESCE(..., 0).',
          'Aplicar RANK() OVER (ORDER BY ...) en una consulta estructurada con WITH.',
        ],
        starterFiles: [
          {
            path: '02_customer_ranking.sql',
            language: 'sql',
            content: `-- Etapa 2: Ranking completo de clientes (incluye clientes con gasto 0)
-- Columnas: customer_name, total_spent, spend_rank

WITH customer_totals AS (
  SELECT
    c.id,
    c.name AS customer_name,
    0 AS total_spent
  FROM customers c
  -- Completa los LEFT JOIN manteniendo la condición status = 'PAID' en el ON
)
SELECT
  customer_name,
  total_spent,
  RANK() OVER (ORDER BY total_spent DESC) AS spend_rank
FROM customer_totals
ORDER BY spend_rank ASC, customer_name ASC;
`,
          },
        ],
        solutionFiles: [
          {
            path: '02_customer_ranking.sql',
            language: 'sql',
            content: `WITH customer_totals AS (
  SELECT
    c.id,
    c.name AS customer_name,
    COALESCE(SUM(oi.quantity * p.unit_price), 0) AS total_spent
  FROM customers c
  LEFT JOIN orders o ON o.customer_id = c.id AND o.status = 'PAID'
  LEFT JOIN order_items oi ON oi.order_id = o.id
  LEFT JOIN products p ON p.id = oi.product_id
  GROUP BY c.id, c.name
)
SELECT
  customer_name,
  total_spent,
  RANK() OVER (ORDER BY total_spent DESC) AS spend_rank
FROM customer_totals
ORDER BY spend_rank ASC, customer_name ASC;`,
          },
        ],
        sqlSchema: RETAIL_SCHEMA,
        hints: [
          'Si pones o.status = \'PAID\' en el WHERE después de un LEFT JOIN, eliminarás a Mateo.',
          'Coloca AND o.status = \'PAID\' directamente en la cláusula ON del LEFT JOIN orders.',
          'Envuelve SUM(oi.quantity * p.unit_price) con COALESCE(..., 0).',
        ],
        testSuite: [
          {
            id: 'sql2_cols',
            name: 'Columnas de ranking',
            description: 'Devuelve customer_name, total_spent y spend_rank.',
            visible: true,
            expectedColumns: ['customer_name', 'total_spent', 'spend_rank'],
          },
          {
            id: 'sql2_rows',
            name: 'Todos los clientes incluidos y rankeados',
            description: 'Ana (1500, #1), Eva (900, #2), Luis (500, #3), Mateo (0, #4).',
            visible: true,
            orderSensitive: true,
            expectedRows: [
              ['Ana', 1500, 1],
              ['Eva', 900, 2],
              ['Luis', 500, 3],
              ['Mateo', 0, 4],
            ],
          },
        ],
      },
      {
        stageIndex: 3,
        title: 'Vista Ejecutiva y Clasificación de Órdenes',
        briefMarkdown:
          'Para consumo de BI, encapsula la lógica en una vista llamada `vw_paid_order_summary`.\n\nLa vista debe incluir las columnas:\n- `order_id`\n- `customer_name`\n- `order_total`\n- `tier`: `\'ENTERPRISE\'` si `order_total >= 1000`, sino `\'STANDARD\'`\n\nAl final del script, consulta `SELECT * FROM vw_paid_order_summary ORDER BY order_id;`.',
        objectives: [
          'Crear la vista vw_paid_order_summary filtrando órdenes PAID.',
          'Clasificar cada orden con CASE WHEN ... THEN ... ELSE ... END.',
          'Consultar la vista ordenada por order_id.',
        ],
        starterFiles: [
          {
            path: '03_executive_view.sql',
            language: 'sql',
            content: `-- Etapa 3: Crea la vista vw_paid_order_summary y consúltala al final

CREATE VIEW vw_paid_order_summary AS
SELECT
  o.id AS order_id,
  c.name AS customer_name,
  0 AS order_total,
  'STANDARD' AS tier
FROM orders o
JOIN customers c ON c.id = o.customer_id
WHERE o.status = 'PAID';

SELECT * FROM vw_paid_order_summary ORDER BY order_id;
`,
          },
        ],
        solutionFiles: [
          {
            path: '03_executive_view.sql',
            language: 'sql',
            content: `CREATE VIEW vw_paid_order_summary AS
SELECT
  o.id AS order_id,
  c.name AS customer_name,
  SUM(oi.quantity * p.unit_price) AS order_total,
  CASE
    WHEN SUM(oi.quantity * p.unit_price) >= 1000 THEN 'ENTERPRISE'
    ELSE 'STANDARD'
  END AS tier
FROM orders o
JOIN customers c ON c.id = o.customer_id
JOIN order_items oi ON oi.order_id = o.id
JOIN products p ON p.id = oi.product_id
WHERE o.status = 'PAID'
GROUP BY o.id, c.name;

SELECT * FROM vw_paid_order_summary ORDER BY order_id;`,
          },
        ],
        sqlSchema: RETAIL_SCHEMA,
        hints: [
          'Recuerda hacer JOIN con order_items y products para sumar el total de cada orden.',
          'En CASE WHEN debes comparar la suma SUM(oi.quantity * p.unit_price) >= 1000.',
        ],
        testSuite: [
          {
            id: 'sql3_view_exists',
            name: 'Vista vw_paid_order_summary creada y consultada',
            description: 'Verifica la salida de la vista con columnas exactas.',
            visible: true,
            expectedColumns: ['order_id', 'customer_name', 'order_total', 'tier'],
          },
          {
            id: 'sql3_values',
            name: 'Clasificación correcta por orden',
            description: 'Orden 1 ENTERPRISE (1500), Orden 2 STANDARD (500), Orden 4 STANDARD (900).',
            visible: true,
            orderSensitive: true,
            expectedRows: [
              [1, 'Ana', 1500, 'ENTERPRISE'],
              [2, 'Luis', 500, 'STANDARD'],
              [4, 'Eva', 900, 'STANDARD'],
            ],
          },
          {
            id: 'sql3_hidden_view',
            name: 'Persistencia de la vista en el catálogo',
            description: 'Comprueba que vw_paid_order_summary existe en sqlite_master.',
            visible: false,
            verifySql: "SELECT name FROM sqlite_master WHERE type='view' AND name='vw_paid_order_summary';",
            expectedRows: [['vw_paid_order_summary']],
          },
        ],
      },
    ],
  },
  sqlFintechProject,
  {
    slug: 'sql-boss-audit',
    track: 'SQL' as const,
    title: 'Proyecto Jefe · Auditoría SQL: Reporte Roto',
    subtitle: 'Debugging & Refactoring · Corrige un query heredado de producción',
    description:
      'El reporte mensual de clientes está duplicando montos y omitiendo cuentas sin compras. Diagnostica los bugs de JOINs y nulos en el query legado y refactorízalo sin alterar el contrato de salida.',
    difficulty: 'BOSS' as const,
    isBoss: true,
    skillTags: ['SQL Debugging', 'SQL Joins', 'Aggregations'],
    estimatedMinutes: 30,
    orderIndex: 3,
    stages: [
      {
        stageIndex: 1,
        title: 'Hotfix: Integridad de Facturación por Cliente',
        briefMarkdown:
          'El query actual tiene **3 errores clásicos** de SQL en producción:\n1. Omite clientes con 0 órdenes pagadas por filtrar `o.status` en el `WHERE`.\n2. Cuenta filas de `order_items` en lugar de órdenes distintas (`COUNT(o.id)` infla el número).\n3. Devuelve `NULL` en lugar de `0` para clientes sin ventas.\n\n**Objetivo:** devuelve `customer_id`, `name`, `paid_orders_count` y `net_revenue` para **todos** los clientes, ordenado por `customer_id ASC`.',
        objectives: [
          'Preservar todos los clientes usando LEFT JOIN con filtro de estado en ON.',
          'Usar COUNT(DISTINCT o.id) para no multiplicar el conteo de órdenes por cada ítem.',
          'Garantizar 0 numérico mediante COALESCE.',
        ],
        starterFiles: [
          {
            path: 'audit_fix.sql',
            language: 'sql',
            content: `-- QUERY HEREDADO CON BUGS — Diagnostica y corrige:
SELECT
  c.id AS customer_id,
  c.name,
  COUNT(o.id) AS paid_orders_count,
  SUM(oi.quantity * p.unit_price) AS net_revenue
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id
LEFT JOIN order_items oi ON oi.order_id = o.id
LEFT JOIN products p ON p.id = oi.product_id
WHERE o.status = 'PAID'
GROUP BY c.id, c.name
ORDER BY c.id ASC;
`,
          },
        ],
        solutionFiles: [
          {
            path: 'audit_fix.sql',
            language: 'sql',
            content: `SELECT
  c.id AS customer_id,
  c.name,
  COUNT(DISTINCT o.id) AS paid_orders_count,
  COALESCE(SUM(oi.quantity * p.unit_price), 0) AS net_revenue
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id AND o.status = 'PAID'
LEFT JOIN order_items oi ON oi.order_id = o.id
LEFT JOIN products p ON p.id = oi.product_id
GROUP BY c.id, c.name
ORDER BY c.id ASC;`,
          },
        ],
        sqlSchema: RETAIL_SCHEMA,
        hints: [
          'Ana tiene 1 orden PAID con 2 ítems: COUNT(o.id) devolvería 2 en vez de 1 si no usas DISTINCT.',
          'Mueve o.status = \'PAID\' del WHERE hacia el ON de LEFT JOIN orders.',
        ],
        testSuite: [
          {
            id: 'sqlb_cols',
            name: 'Contrato de columnas',
            description: 'customer_id, name, paid_orders_count, net_revenue',
            visible: true,
            expectedColumns: ['customer_id', 'name', 'paid_orders_count', 'net_revenue'],
          },
          {
            id: 'sqlb_rows',
            name: 'Cero duplicados y clientes sin compras en 0',
            description: 'Todos los 4 clientes presentes con conteo exacto de órdenes.',
            visible: true,
            orderSensitive: true,
            expectedRows: [
              [1, 'Ana', 1, 1500],
              [2, 'Luis', 1, 500],
              [3, 'Eva', 1, 900],
              [4, 'Mateo', 0, 0],
            ],
          },
        ],
      },
    ],
  },
  {
    slug: 'python-stockpulse',
    track: 'PYTHON' as const,
    title: 'Sistema de Inventario Multi-Archivo (StockPulse)',
    subtitle: 'Proyecto multi-etapa · Clases, Estructuras, Excepciones y JSON Batch',
    description:
      'Construye una arquitectura modular en Python distribuida en `models.py`, `inventory.py` y `main.py` para controlar stock, descuentos, alertas de reposición y procesamiento batch tolerante a fallos.',
    difficulty: 'INTERMEDIATE' as const,
    isBoss: false,
    skillTags: ['OOP & Invariants', 'Data Structures', 'Error Handling', 'JSON Pipelines'],
    estimatedMinutes: 50,
    orderIndex: 1,
    stages: [
      {
        stageIndex: 1,
        title: 'Modelado de Dominio e Invariantes (models.py)',
        briefMarkdown:
          'Implementa la clase `Product` en `models.py` con los atributos `sku: str`, `name: str`, `price: float` y `stock: int = 0`.\n\n**Reglas obligatorias:**\n- Lanza `ValueError` si `sku` está vacío, `price <= 0` o `stock < 0`.\n- Método `restock(qty: int) -> int`: suma `qty` (exige `qty > 0`, sino `ValueError`) y devuelve el nuevo stock.\n- Método `consume(qty: int) -> int`: descuenta `qty` (exige `0 < qty <= self.stock`, sino `ValueError`) y devuelve el nuevo stock.\n- Método `apply_discount(percent: float) -> float`: devuelve el precio con descuento redondeado a 2 decimales (exige `0 <= percent <= 90`, sino `ValueError`, **sin mutar** `self.price`).',
        objectives: [
          'Validar invariantes en __init__ para impedir estados inválidos.',
          'Implementar restock, consume y apply_discount con excepciones claras.',
        ],
        starterFiles: [
          {
            path: 'models.py',
            language: 'python',
            content: `class Product:
    def __init__(self, sku: str, name: str, price: float, stock: int = 0):
        # Valida sku no vacío, price > 0 y stock >= 0
        self.sku = sku
        self.name = name
        self.price = float(price)
        self.stock = int(stock)

    def restock(self, qty: int) -> int:
        # Valida qty > 0 y actualiza self.stock
        raise NotImplementedError

    def consume(self, qty: int) -> int:
        # Valida qty > 0 y stock suficiente; actualiza self.stock
        raise NotImplementedError

    def apply_discount(self, percent: float) -> float:
        # Valida 0 <= percent <= 90; devuelve precio con descuento sin mutar self.price
        raise NotImplementedError
`,
          },
          {
            path: 'main.py',
            language: 'python',
            content: `from models import Product

if __name__ == "__main__":
    p = Product("SKU-100", "Teclado Pro", 120.0, 5)
    print("Stock inicial:", p.stock)
`,
          },
        ],
        solutionFiles: [
          {
            path: 'models.py',
            language: 'python',
            content: `class Product:
    def __init__(self, sku: str, name: str, price: float, stock: int = 0):
        if not isinstance(sku, str) or not sku.strip():
            raise ValueError("SKU inválido")
        if price <= 0:
            raise ValueError("El precio debe ser mayor a 0")
        if stock < 0:
            raise ValueError("El stock inicial no puede ser negativo")
        self.sku = sku.strip()
        self.name = name.strip()
        self.price = float(price)
        self.stock = int(stock)

    def restock(self, qty: int) -> int:
        if qty <= 0:
            raise ValueError("Cantidad a reponer debe ser positiva")
        self.stock += qty
        return self.stock

    def consume(self, qty: int) -> int:
        if qty <= 0:
            raise ValueError("Cantidad a consumir debe ser positiva")
        if qty > self.stock:
            raise ValueError("Stock insuficiente")
        self.stock -= qty
        return self.stock

    def apply_discount(self, percent: float) -> float:
        if percent < 0 or percent > 90:
            raise ValueError("Porcentaje de descuento fuera de rango (0-90)")
        return round(self.price * (1 - percent / 100.0), 2)
`,
          },
          {
            path: 'main.py',
            language: 'python',
            content: `from models import Product

if __name__ == "__main__":
    p = Product("SKU-100", "Teclado Pro", 120.0, 5)
    print("Con 15%:", p.apply_discount(15))
`,
          },
        ],
        hints: [
          'En apply_discount calcula round(self.price * (1 - percent / 100), 2) y no reasignes self.price.',
          'Asegúrate de lanzar ValueError tanto cuando qty <= 0 como cuando qty > self.stock.',
        ],
        testSuite: [
          {
            id: 'py1_init',
            name: 'Validación de invariantes en Product',
            description: 'Rechaza precio <= 0, stock < 0 y SKU vacío con ValueError.',
            visible: true,
            assertionCode: `
from models import Product
p = Product("A1", "Mouse", 25.0, 10)
assert p.stock == 10
for bad in [("", "X", 10, 1), ("A2", "X", 0, 1), ("A3", "X", 10, -2)]:
    try:
        Product(*bad)
        raise AssertionError(f"Debió lanzar ValueError para {bad}")
    except ValueError:
        pass
`,
          },
          {
            id: 'py1_ops',
            name: 'Operaciones restock, consume y apply_discount',
            description: 'Actualiza stock correctamente y no muta el precio base con descuento.',
            visible: true,
            assertionCode: `
from models import Product
p = Product("K1", "Monitor", 200.0, 4)
assert p.restock(6) == 10
assert p.consume(3) == 7
assert p.apply_discount(15) == 170.0
assert p.price == 200.0
`,
          },
          {
            id: 'py1_hidden',
            name: 'Límites de descuento y sobre-consumo',
            description: 'Prueba oculta de bordes.',
            visible: false,
            assertionCode: `
from models import Product
p = Product("Z9", "Hub", 50.0, 2)
try:
    p.consume(5)
    raise AssertionError("Debió fallar por stock insuficiente")
except ValueError:
    pass
try:
    p.apply_discount(95)
    raise AssertionError("Debió fallar por descuento > 90")
except ValueError:
    pass
`,
          },
        ],
      },
      {
        stageIndex: 2,
        title: 'Gestor de Catálogo e Indexación (inventory.py)',
        briefMarkdown:
          'Ahora construye `InventoryManager` en `inventory.py` usando un diccionario interno indexado por `sku`.\n\n**Métodos requeridos:**\n- `add_product(product: Product)`: registra el producto (si el `sku` ya existe, lanza `ValueError`).\n- `get_product(sku: str) -> Product`: devuelve el producto o lanza `KeyError` si no existe.\n- `low_stock_alerts(threshold: int) -> list[str]`: devuelve los **SKUs** cuyo `stock <= threshold`, ordenados alfabéticamente.\n- `total_valuation() -> float`: suma `price * stock` de todo el inventario redondeado a 2 decimales.',
        objectives: [
          'Conectar múltiples módulos importando Product desde models.py.',
          'Garantizar unicidad de SKU y búsqueda O(1).',
          'Calcular valoración total y alertas ordenadas.',
        ],
        starterFiles: [
          {
            path: 'models.py',
            language: 'python',
            readOnly: true,
            content: `class Product:
    def __init__(self, sku: str, name: str, price: float, stock: int = 0):
        if not isinstance(sku, str) or not sku.strip():
            raise ValueError("SKU inválido")
        if price <= 0:
            raise ValueError("El precio debe ser mayor a 0")
        if stock < 0:
            raise ValueError("El stock inicial no puede ser negativo")
        self.sku = sku.strip()
        self.name = name.strip()
        self.price = float(price)
        self.stock = int(stock)

    def restock(self, qty: int) -> int:
        if qty <= 0:
            raise ValueError("Cantidad inválida")
        self.stock += qty
        return self.stock

    def consume(self, qty: int) -> int:
        if qty <= 0 or qty > self.stock:
            raise ValueError("Stock insuficiente o cantidad inválida")
        self.stock -= qty
        return self.stock

    def apply_discount(self, percent: float) -> float:
        if percent < 0 or percent > 90:
            raise ValueError("Descuento inválido")
        return round(self.price * (1 - percent / 100.0), 2)
`,
          },
          {
            path: 'inventory.py',
            language: 'python',
            content: `from models import Product

class InventoryManager:
    def __init__(self):
        self._items: dict[str, Product] = {}

    def add_product(self, product: Product) -> None:
        raise NotImplementedError

    def get_product(self, sku: str) -> Product:
        raise NotImplementedError

    def low_stock_alerts(self, threshold: int) -> list[str]:
        raise NotImplementedError

    def total_valuation(self) -> float:
        raise NotImplementedError
`,
          },
        ],
        solutionFiles: [
          {
            path: 'models.py',
            language: 'python',
            readOnly: true,
            content: `# same`,
          },
          {
            path: 'inventory.py',
            language: 'python',
            content: `from models import Product

class InventoryManager:
    def __init__(self):
        self._items: dict[str, Product] = {}

    def add_product(self, product: Product) -> None:
        if product.sku in self._items:
            raise ValueError(f"SKU duplicado: {product.sku}")
        self._items[product.sku] = product

    def get_product(self, sku: str) -> Product:
        if sku not in self._items:
            raise KeyError(f"SKU no encontrado: {sku}")
        return self._items[sku]

    def low_stock_alerts(self, threshold: int) -> list[str]:
        return sorted(sku for sku, prod in self._items.items() if prod.stock <= threshold)

    def total_valuation(self) -> float:
        return round(sum(p.price * p.stock for p in self._items.values()), 2)
`,
          },
        ],
        hints: [
          'Usa sorted(...) en low_stock_alerts para devolver los SKUs en orden alfabético.',
          'Verifica `if product.sku in self._items:` antes de insertar.',
        ],
        testSuite: [
          {
            id: 'py2_mgr',
            name: 'Registro y prevención de duplicados',
            description: 'Permite agregar productos y rechaza SKUs repetidos con ValueError.',
            visible: true,
            assertionCode: `
from models import Product
from inventory import InventoryManager
m = InventoryManager()
m.add_product(Product("B-2", "Teclado", 50.0, 2))
m.add_product(Product("A-1", "Mouse", 20.0, 10))
try:
    m.add_product(Product("A-1", "Otro", 10.0, 1))
    raise AssertionError("Debió lanzar ValueError por SKU duplicado")
except ValueError:
    pass
assert m.get_product("B-2").name == "Teclado"
`,
          },
          {
            id: 'py2_alerts',
            name: 'Alertas de stock bajo y valoración total',
            description: 'Devuelve SKUs con stock <= threshold ordenados y suma exacta.',
            visible: true,
            assertionCode: `
from models import Product
from inventory import InventoryManager
m = InventoryManager()
m.add_product(Product("C-3", "SSD", 100.0, 1))
m.add_product(Product("A-1", "Cable", 10.0, 3))
m.add_product(Product("B-2", "RAM", 80.0, 5))
assert m.low_stock_alerts(3) == ["A-1", "C-3"]
assert m.total_valuation() == 530.0
`,
          },
          {
            id: 'py2_hidden',
            name: 'KeyError en SKU inexistente',
            description: 'Prueba oculta.',
            visible: false,
            assertionCode: `
from inventory import InventoryManager
m = InventoryManager()
try:
    m.get_product("NOPE")
    raise AssertionError("Debió lanzar KeyError")
except KeyError:
    pass
`,
          },
        ],
      },
      {
        stageIndex: 3,
        title: 'Pipeline Batch JSON Tolerante a Fallos (main.py)',
        briefMarkdown:
          'Implementa la función `process_batch(manager: InventoryManager, payload_json: str) -> dict` en `main.py`.\n\nRecibe un JSON string con una lista de eventos: `[{"sku": "A-1", "action": "restock" | "sale", "qty": 5}, ...]`.\n\n**Comportamiento:**\n- Si `"action" == "restock"`, llama `restock(qty)`.\n- Si `"action" == "sale"`, llama `consume(qty)`.\n- Si un evento falla (SKU inexistente, acción desconocida, cantidad inválida o stock insuficiente), **no detengas el lote**: captura el error, incrementa `failed` y añade una descripción a `errors`.\n- Devuelve `{"processed": int, "failed": int, "errors": list[str], "valuation": float}`.',
        objectives: [
          'Parsear el lote JSON con json.loads.',
          'Aislar excepciones por evento para asegurar resiliencia del pipeline.',
          'Devolver métricas consolidadas y valoración actualizada.',
        ],
        starterFiles: [
          {
            path: 'models.py',
            language: 'python',
            readOnly: true,
            content: `class Product:
    def __init__(self, sku: str, name: str, price: float, stock: int = 0):
        self.sku = sku.strip()
        self.name = name.strip()
        self.price = float(price)
        self.stock = int(stock)
    def restock(self, qty: int) -> int:
        if qty <= 0: raise ValueError("Cantidad inválida")
        self.stock += qty
        return self.stock
    def consume(self, qty: int) -> int:
        if qty <= 0 or qty > self.stock: raise ValueError("Stock insuficiente")
        self.stock -= qty
        return self.stock
`,
          },
          {
            path: 'inventory.py',
            language: 'python',
            readOnly: true,
            content: `from models import Product

class InventoryManager:
    def __init__(self):
        self._items = {}
    def add_product(self, product: Product) -> None:
        if product.sku in self._items: raise ValueError("Duplicado")
        self._items[product.sku] = product
    def get_product(self, sku: str) -> Product:
        if sku not in self._items: raise KeyError("No encontrado")
        return self._items[sku]
    def total_valuation(self) -> float:
        return round(sum(p.price * p.stock for p in self._items.values()), 2)
`,
          },
          {
            path: 'main.py',
            language: 'python',
            content: `import json
from models import Product
from inventory import InventoryManager

def process_batch(manager: InventoryManager, payload_json: str) -> dict:
    # Implementa el procesamiento tolerante a fallos por evento
    raise NotImplementedError

if __name__ == "__main__":
    mgr = InventoryManager()
    mgr.add_product(Product("P1", "Router", 60.0, 2))
    sample = json.dumps([
        {"sku": "P1", "action": "restock", "qty": 3},
        {"sku": "P1", "action": "sale", "qty": 10},
    ])
    print(process_batch(mgr, sample))
`,
          },
        ],
        solutionFiles: [
          {
            path: 'models.py',
            language: 'python',
            readOnly: true,
            content: `# same`,
          },
          {
            path: 'inventory.py',
            language: 'python',
            readOnly: true,
            content: `# same`,
          },
          {
            path: 'main.py',
            language: 'python',
            content: `import json
from models import Product
from inventory import InventoryManager

def process_batch(manager: InventoryManager, payload_json: str) -> dict:
    events = json.loads(payload_json)
    processed = 0
    failed = 0
    errors: list[str] = []

    for idx, ev in enumerate(events):
        try:
            sku = ev["sku"]
            action = ev["action"]
            qty = ev["qty"]
            product = manager.get_product(sku)
            if action == "restock":
                product.restock(qty)
            elif action == "sale":
                product.consume(qty)
            else:
                raise ValueError(f"Acción desconocida: {action}")
            processed += 1
        except (KeyError, ValueError, TypeError) as exc:
            failed += 1
            errors.append(f"Evento #{idx}: {exc}")

    return {
        "processed": processed,
        "failed": failed,
        "errors": errors,
        "valuation": manager.total_valuation(),
    }
`,
          },
        ],
        hints: [
          'Usa un bloque try/except dentro del bucle for para que un evento inválido no interrumpa los siguientes.',
          'Recuerda devolver también "valuation": manager.total_valuation().',
        ],
        testSuite: [
          {
            id: 'py3_batch',
            name: 'Procesamiento mixto con eventos válidos e inválidos',
            description: 'Procesa eventos válidos y contabiliza fallos sin abortar el lote.',
            visible: true,
            assertionCode: `
import json
from models import Product
from inventory import InventoryManager
from main import process_batch

mgr = InventoryManager()
mgr.add_product(Product("P1", "Switch", 100.0, 2))
mgr.add_product(Product("P2", "Cable", 10.0, 5))
batch = json.dumps([
    {"sku": "P1", "action": "restock", "qty": 3},
    {"sku": "P1", "action": "sale", "qty": 10},
    {"sku": "P99", "action": "sale", "qty": 1},
    {"sku": "P2", "action": "sale", "qty": 2},
    {"sku": "P2", "action": "destroy", "qty": 1}
])
res = process_batch(mgr, batch)
assert res["processed"] == 2
assert res["failed"] == 3
assert len(res["errors"]) == 3
assert res["valuation"] == 530.0
`,
          },
          {
            id: 'py3_hidden',
            name: 'Lote vacío y evento sin claves',
            description: 'Prueba oculta de bordes.',
            visible: false,
            assertionCode: `
import json
from inventory import InventoryManager
from main import process_batch
mgr = InventoryManager()
res = process_batch(mgr, json.dumps([{"action": "sale"}]))
assert res["processed"] == 0 and res["failed"] == 1
assert res["valuation"] == 0.0
`,
          },
        ],
      },
    ],
  },
  logwatchProject,
  {
    slug: 'python-boss-hotfix',
    track: 'PYTHON' as const,
    title: 'Proyecto Jefe · Hotfix de Producción (Mutación & Estado)',
    subtitle: 'Debugging & Refactoring · Corrige 3 bugs críticos de Python',
    description:
      'El servicio de carritos está mezclando productos entre clientes distintos y permitiendo cantidades negativas. Encuentra y corrige los bugs ocultos en `cart.py` y `pricing.py`.',
    difficulty: 'BOSS' as const,
    isBoss: true,
    skillTags: ['Python Debugging', 'Memory & Mutability', 'Error Handling'],
    estimatedMinutes: 30,
    orderIndex: 3,
    stages: [
      {
        stageIndex: 1,
        title: 'Hotfix: Carritos Contaminados y Redondeo',
        briefMarkdown:
          'Los usuarios reportan que sus carritos contienen artículos de otros clientes.\n\nRevisa `cart.py` y `pricing.py` y corrige los **3 bugs**:\n1. Argumento mutable por defecto en `create_cart` (`items=[]` compartido entre llamadas).\n2. `add_item` acepta `qty <= 0` silenciosamente: debe lanzar `ValueError`.\n3. `calculate_total` muta los diccionarios originales y no redondea a 2 decimales.',
        objectives: [
          'Eliminar argumentos mutables por defecto usando None.',
          'Validar cantidades positivas explícitamente.',
          'Evitar efectos secundarios al calcular totales.',
        ],
        starterFiles: [
          {
            path: 'cart.py',
            language: 'python',
            content: `def create_cart(owner: str, items: list[dict] = []) -> dict:
    return {"owner": owner, "items": items}

def add_item(cart: dict, name: str, price: float, qty: int) -> None:
    if qty <= 0:
        return
    cart["items"].append({"name": name, "price": price, "qty": qty})
`,
          },
          {
            path: 'pricing.py',
            language: 'python',
            content: `def calculate_total(cart: dict, tax_rate: float = 0.18) -> float:
    subtotal = 0.0
    for item in cart["items"]:
        item["price"] = item["price"] * (1 + tax_rate)
        subtotal += item["price"] * item["qty"]
    return subtotal
`,
          },
        ],
        solutionFiles: [
          {
            path: 'cart.py',
            language: 'python',
            content: `def create_cart(owner: str, items: list[dict] | None = None) -> dict:
    return {"owner": owner, "items": list(items) if items is not None else []}

def add_item(cart: dict, name: str, price: float, qty: int) -> None:
    if qty <= 0:
        raise ValueError("La cantidad debe ser mayor a 0")
    if price < 0:
        raise ValueError("El precio no puede ser negativo")
    cart["items"].append({"name": name, "price": price, "qty": qty})
`,
          },
          {
            path: 'pricing.py',
            language: 'python',
            content: `def calculate_total(cart: dict, tax_rate: float = 0.18) -> float:
    subtotal = sum(item["price"] * item["qty"] for item in cart["items"])
    return round(subtotal * (1 + tax_rate), 2)
`,
          },
        ],
        hints: [
          'En Python, `def f(items=[])` evalúa la lista [] una sola vez al definir la función; usa `items=None`.',
          'No modifiques `item["price"]` dentro de `calculate_total` o cada llamada volverá a cobrar impuestos sobre el impuesto.',
        ],
        testSuite: [
          {
            id: 'pyb_isolation',
            name: 'Aislamiento entre carritos independientes',
            description: 'Crear dos carritos nuevos no comparte la lista de ítems.',
            visible: true,
            assertionCode: `
from cart import create_cart, add_item
c1 = create_cart("Ana")
c2 = create_cart("Luis")
add_item(c1, "SSD", 100.0, 1)
assert len(c1["items"]) == 1
assert len(c2["items"]) == 0
`,
          },
          {
            id: 'pyb_idempotent',
            name: 'Cálculo puro sin mutación y validación de qty',
            description: 'Llamar calculate_total dos veces devuelve el mismo total exacto y qty<=0 lanza ValueError.',
            visible: true,
            assertionCode: `
from cart import create_cart, add_item
from pricing import calculate_total
c = create_cart("Eva")
add_item(c, "Mouse", 50.0, 2)
t1 = calculate_total(c, 0.18)
t2 = calculate_total(c, 0.18)
assert t1 == 118.0 and t2 == 118.0
try:
    add_item(c, "Cable", 10.0, 0)
    raise AssertionError("Debió lanzar ValueError")
except ValueError:
    pass
`,
          },
        ],
      },
    ],
  },
  {
    slug: 'java-vaultcore',
    track: 'JAVA' as const,
    title: 'Núcleo Bancario OOP (VaultCore)',
    subtitle: 'Proyecto multi-archivo · Compilación Real, Interfaces y Excepciones',
    description:
      'Construye el motor transaccional de un banco digital en Java 21 con compilación real (`javac`) y pruebas unitarias. Diseñarás excepciones de dominio, políticas polimórficas de comisión y transferencias atómicas.',
    difficulty: 'INTERMEDIATE' as const,
    isBoss: false,
    skillTags: ['Java OOP', 'Interfaces & Polymorphism', 'Exceptions', 'Transactions'],
    estimatedMinutes: 55,
    orderIndex: 1,
    stages: [
      {
        stageIndex: 1,
        title: 'Entidad Account y Excepción de Dominio',
        briefMarkdown:
          'Implementa dos archivos Java:\n1. `InsufficientFundsException.java`: excepción checked que extiende `Exception` y recibe un `String message`.\n2. `Account.java`: clase con atributos encapsulados `id`, `owner` y `balance`.\n   - Constructor `public Account(String id, String owner, double initialBalance)` (lanza `IllegalArgumentException` si `initialBalance < 0`).\n   - `public void deposit(double amount)` (lanza `IllegalArgumentException` si `amount <= 0`).\n   - `public void withdraw(double amount) throws InsufficientFundsException` (lanza `IllegalArgumentException` si `amount <= 0`, o `InsufficientFundsException` si `amount > balance`).\n   - Getters `getId()`, `getOwner()`, `getBalance()`.',
        objectives: [
          'Encapsular el saldo evitando modificaciones externas directas.',
          'Separar errores de validación (IllegalArgumentException) de reglas de negocio (InsufficientFundsException).',
        ],
        starterFiles: [
          {
            path: 'InsufficientFundsException.java',
            language: 'java',
            content: `public class InsufficientFundsException extends Exception {
    public InsufficientFundsException(String message) {
        super(message);
    }
}
`,
          },
          {
            path: 'Account.java',
            language: 'java',
            content: `public class Account {
    private final String id;
    private final String owner;
    protected double balance;

    public Account(String id, String owner, double initialBalance) {
        if (initialBalance < 0) {
            throw new IllegalArgumentException("Saldo inicial negativo");
        }
        this.id = id;
        this.owner = owner;
        this.balance = initialBalance;
    }

    public void deposit(double amount) {
        // Valida amount > 0 y suma al saldo
    }

    public void withdraw(double amount) throws InsufficientFundsException {
        // Valida amount > 0 y saldo suficiente
    }

    public String getId() { return id; }
    public String getOwner() { return owner; }
    public double getBalance() { return balance; }
}
`,
          },
          {
            path: 'Main.java',
            language: 'java',
            content: `public class Main {
    public static void main(String[] args) throws Exception {
        Account acc = new Account("ACC-1", "Ana", 100.0);
        acc.deposit(50.0);
        System.out.println("Saldo: " + acc.getBalance());
    }
}
`,
          },
        ],
        solutionFiles: [
          {
            path: 'InsufficientFundsException.java',
            language: 'java',
            content: `public class InsufficientFundsException extends Exception {
    public InsufficientFundsException(String message) {
        super(message);
    }
}
`,
          },
          {
            path: 'Account.java',
            language: 'java',
            content: `public class Account {
    private final String id;
    private final String owner;
    protected double balance;

    public Account(String id, String owner, double initialBalance) {
        if (initialBalance < 0) {
            throw new IllegalArgumentException("Saldo inicial negativo");
        }
        this.id = id;
        this.owner = owner;
        this.balance = initialBalance;
    }

    public void deposit(double amount) {
        if (amount <= 0) {
            throw new IllegalArgumentException("El depósito debe ser positivo");
        }
        this.balance += amount;
    }

    public void withdraw(double amount) throws InsufficientFundsException {
        if (amount <= 0) {
            throw new IllegalArgumentException("El retiro debe ser positivo");
        }
        if (amount > this.balance) {
            throw new InsufficientFundsException("Fondos insuficientes en " + id);
        }
        this.balance -= amount;
    }

    public String getId() { return id; }
    public String getOwner() { return owner; }
    public double getBalance() { return balance; }
}
`,
          },
          {
            path: 'Main.java',
            language: 'java',
            content: `public class Main {
    public static void main(String[] args) throws Exception {
        Account acc = new Account("ACC-1", "Ana", 100.0);
        acc.deposit(50.0);
        System.out.println("Saldo: " + acc.getBalance());
    }
}
`,
          },
        ],
        hints: [
          'En withdraw, comprueba primero amount <= 0 y luego amount > balance.',
          'Recuerda que InsufficientFundsException es checked, por eso lleva throws en la firma.',
        ],
        testSuite: [
          {
            id: 'java1_deposit_withdraw',
            name: 'Depósito y retiro válidos',
            description: 'Actualiza el saldo correctamente tras depositar y retirar.',
            visible: true,
            assertionCode: `
Account a = new Account("1", "Ana", 100.0);
a.deposit(50.0);
a.withdraw(30.0);
assertEquals(120.0, a.getBalance(), 0.001, "Saldo esperado 120.0");
`,
          },
          {
            id: 'java1_insufficient',
            name: 'Lanza InsufficientFundsException sin alterar saldo',
            description: 'Si se intenta retirar más del saldo, falla y mantiene el balance intacto.',
            visible: true,
            assertionCode: `
Account a = new Account("2", "Luis", 40.0);
boolean threw = false;
try {
    a.withdraw(60.0);
} catch (InsufficientFundsException ex) {
    threw = true;
}
assertTrue(threw, "Debió lanzar InsufficientFundsException");
assertEquals(40.0, a.getBalance(), 0.001, "El saldo no debe cambiar");
`,
          },
          {
            id: 'java1_hidden',
            name: 'Validación de montos <= 0',
            description: 'Prueba oculta de validación de entrada.',
            visible: false,
            assertionCode: `
Account a = new Account("3", "Eva", 20.0);
boolean threw = false;
try {
    a.deposit(0);
} catch (IllegalArgumentException ex) {
    threw = true;
}
assertTrue(threw, "deposit(0) debe lanzar IllegalArgumentException");
`,
          },
        ],
      },
      {
        stageIndex: 2,
        title: 'Polimorfismo con FeePolicy y CheckingAccount',
        briefMarkdown:
          'Crea la interfaz `FeePolicy.java` con el método `double computeFee(double amount)`.\n\nLuego implementa `CheckingAccount.java` que extiende `Account` y recibe un `FeePolicy` en su constructor:\n`public CheckingAccount(String id, String owner, double initialBalance, FeePolicy feePolicy)`.\n\nSobrescribe `withdraw(double amount)` para calcular `double fee = feePolicy.computeFee(amount);` y descontar `amount + fee` usando `super.withdraw(amount + fee)` (solo si `amount > 0`; si `amount <= 0` lanza `IllegalArgumentException`).',
        objectives: [
          'Definir la interfaz FeePolicy para inyectar estrategias de comisión.',
          'Extender Account respetando el contrato de excepciones.',
        ],
        starterFiles: [
          {
            path: 'InsufficientFundsException.java',
            language: 'java',
            readOnly: true,
            content: `public class InsufficientFundsException extends Exception {
    public InsufficientFundsException(String message) { super(message); }
}
`,
          },
          {
            path: 'Account.java',
            language: 'java',
            readOnly: true,
            content: `public class Account {
    private final String id;
    private final String owner;
    protected double balance;
    public Account(String id, String owner, double initialBalance) {
        if (initialBalance < 0) throw new IllegalArgumentException("Saldo negativo");
        this.id = id; this.owner = owner; this.balance = initialBalance;
    }
    public void deposit(double amount) {
        if (amount <= 0) throw new IllegalArgumentException("Monto inválido");
        this.balance += amount;
    }
    public void withdraw(double amount) throws InsufficientFundsException {
        if (amount <= 0) throw new IllegalArgumentException("Monto inválido");
        if (amount > this.balance) throw new InsufficientFundsException("Fondos insuficientes");
        this.balance -= amount;
    }
    public String getId() { return id; }
    public String getOwner() { return owner; }
    public double getBalance() { return balance; }
}
`,
          },
          {
            path: 'FeePolicy.java',
            language: 'java',
            content: `public interface FeePolicy {
    double computeFee(double amount);
}
`,
          },
          {
            path: 'CheckingAccount.java',
            language: 'java',
            content: `public class CheckingAccount extends Account {
    private final FeePolicy feePolicy;

    public CheckingAccount(String id, String owner, double initialBalance, FeePolicy feePolicy) {
        super(id, owner, initialBalance);
        this.feePolicy = feePolicy;
    }

    @Override
    public void withdraw(double amount) throws InsufficientFundsException {
        // Valida amount > 0, calcula fee y descuenta amount + fee
    }
}
`,
          },
        ],
        solutionFiles: [
          {
            path: 'InsufficientFundsException.java',
            language: 'java',
            readOnly: true,
            content: `public class InsufficientFundsException extends Exception {
    public InsufficientFundsException(String message) { super(message); }
}
`,
          },
          {
            path: 'Account.java',
            language: 'java',
            readOnly: true,
            content: `# same`,
          },
          {
            path: 'FeePolicy.java',
            language: 'java',
            content: `public interface FeePolicy {
    double computeFee(double amount);
}
`,
          },
          {
            path: 'CheckingAccount.java',
            language: 'java',
            content: `public class CheckingAccount extends Account {
    private final FeePolicy feePolicy;

    public CheckingAccount(String id, String owner, double initialBalance, FeePolicy feePolicy) {
        super(id, owner, initialBalance);
        if (feePolicy == null) {
            throw new IllegalArgumentException("FeePolicy requerida");
        }
        this.feePolicy = feePolicy;
    }

    @Override
    public void withdraw(double amount) throws InsufficientFundsException {
        if (amount <= 0) {
            throw new IllegalArgumentException("El retiro debe ser positivo");
        }
        double fee = feePolicy.computeFee(amount);
        super.withdraw(amount + fee);
    }
}
`,
          },
        ],
        hints: [
          'Usa una expresión lambda al probar FeePolicy, por ejemplo `amount -> amount * 0.02`.',
          'Si delegas en `super.withdraw(amount + fee)`, automáticamente validas el saldo total incluyendo la comisión.',
        ],
        testSuite: [
          {
            id: 'java2_fee',
            name: 'Política de comisión polimórfica',
            description: 'Descuenta monto + comisión usando FeePolicy.',
            visible: true,
            assertionCode: `
CheckingAccount ca = new CheckingAccount("C1", "Ana", 200.0, amt -> amt * 0.05);
ca.withdraw(100.0);
assertEquals(95.0, ca.getBalance(), 0.001, "200 - (100 + 5) debe ser 95");
`,
          },
          {
            id: 'java2_hidden',
            name: 'Saldo insuficiente al incluir comisión',
            description: 'Prueba oculta.',
            visible: false,
            assertionCode: `
CheckingAccount ca = new CheckingAccount("C2", "Eva", 100.0, amt -> 5.0);
boolean threw = false;
try {
    ca.withdraw(98.0);
} catch (InsufficientFundsException ex) {
    threw = true;
}
assertTrue(threw, "98 + 5 supera 100");
assertEquals(100.0, ca.getBalance(), 0.001, "El saldo debe mantenerse intacto");
`,
          },
        ],
      },
      {
        stageIndex: 3,
        title: 'Procesador de Transferencias Atómicas',
        briefMarkdown:
          'Implementa `TransactionProcessor.java` con el método:\n`public static void transfer(Account from, Account to, double amount) throws InsufficientFundsException`\n\n**Garantías de atomicidad:**\n- Lanza `IllegalArgumentException` si `from == null`, `to == null`, `from == to` o `amount <= 0`.\n- Retira de `from` antes de depositar en `to`, de modo que si el retiro falla, la cuenta destino quede completamente intacta.',
        objectives: [
          'Garantizar invariantes transaccionales entre dos objetos Account.',
          'Funcionar de forma polimórfica tanto con Account como con CheckingAccount.',
        ],
        starterFiles: [
          {
            path: 'InsufficientFundsException.java',
            language: 'java',
            readOnly: true,
            content: `public class InsufficientFundsException extends Exception {
    public InsufficientFundsException(String message) { super(message); }
}
`,
          },
          {
            path: 'Account.java',
            language: 'java',
            readOnly: true,
            content: `public class Account {
    private final String id;
    private final String owner;
    protected double balance;
    public Account(String id, String owner, double initialBalance) {
        if (initialBalance < 0) throw new IllegalArgumentException("Saldo negativo");
        this.id = id; this.owner = owner; this.balance = initialBalance;
    }
    public void deposit(double amount) {
        if (amount <= 0) throw new IllegalArgumentException("Monto inválido");
        this.balance += amount;
    }
    public void withdraw(double amount) throws InsufficientFundsException {
        if (amount <= 0) throw new IllegalArgumentException("Monto inválido");
        if (amount > this.balance) throw new InsufficientFundsException("Fondos insuficientes");
        this.balance -= amount;
    }
    public String getId() { return id; }
    public String getOwner() { return owner; }
    public double getBalance() { return balance; }
}
`,
          },
          {
            path: 'FeePolicy.java',
            language: 'java',
            readOnly: true,
            content: `public interface FeePolicy { double computeFee(double amount); }`,
          },
          {
            path: 'CheckingAccount.java',
            language: 'java',
            readOnly: true,
            content: `public class CheckingAccount extends Account {
    private final FeePolicy feePolicy;
    public CheckingAccount(String id, String owner, double initialBalance, FeePolicy feePolicy) {
        super(id, owner, initialBalance);
        this.feePolicy = feePolicy;
    }
    @Override
    public void withdraw(double amount) throws InsufficientFundsException {
        if (amount <= 0) throw new IllegalArgumentException("Monto inválido");
        super.withdraw(amount + feePolicy.computeFee(amount));
    }
}
`,
          },
          {
            path: 'TransactionProcessor.java',
            language: 'java',
            content: `public class TransactionProcessor {
    public static void transfer(Account from, Account to, double amount) throws InsufficientFundsException {
        // Valida argumentos y ejecuta transferencia atómica
    }
}
`,
          },
        ],
        solutionFiles: [
          {
            path: 'InsufficientFundsException.java',
            language: 'java',
            readOnly: true,
            content: `# same`,
          },
          {
            path: 'Account.java',
            language: 'java',
            readOnly: true,
            content: `# same`,
          },
          {
            path: 'FeePolicy.java',
            language: 'java',
            readOnly: true,
            content: `# same`,
          },
          {
            path: 'CheckingAccount.java',
            language: 'java',
            readOnly: true,
            content: `# same`,
          },
          {
            path: 'TransactionProcessor.java',
            language: 'java',
            content: `public class TransactionProcessor {
    public static void transfer(Account from, Account to, double amount) throws InsufficientFundsException {
        if (from == null || to == null) {
            throw new IllegalArgumentException("Cuentas requeridas");
        }
        if (from == to || from.getId().equals(to.getId())) {
            throw new IllegalArgumentException("No puedes transferir a la misma cuenta");
        }
        if (amount <= 0) {
            throw new IllegalArgumentException("Monto debe ser positivo");
        }
        from.withdraw(amount);
        to.deposit(amount);
    }
}
`,
          },
        ],
        hints: [
          'Comprueba `from == to || from.getId().equals(to.getId())` para evitar autotransferencias.',
          'Al invocar `from.withdraw(amount)` antes de `to.deposit(amount)`, si falla el débito jamás se acredita el destino.',
        ],
        testSuite: [
          {
            id: 'java3_transfer',
            name: 'Transferencia polimórfica entre CheckingAccount y Account',
            description: 'Debita monto + comisión en origen y acredita monto exacto en destino.',
            visible: true,
            assertionCode: `
Account src = new CheckingAccount("A", "Ana", 300.0, amt -> 2.0);
Account dst = new Account("B", "Luis", 50.0);
TransactionProcessor.transfer(src, dst, 100.0);
assertEquals(198.0, src.getBalance(), 0.001, "Origen debe quedar en 198");
assertEquals(150.0, dst.getBalance(), 0.001, "Destino debe quedar en 150");
`,
          },
          {
            id: 'java3_rollback',
            name: 'Atomicidad ante fondos insuficientes',
            description: 'Si falla el origen, el destino no cambia.',
            visible: true,
            assertionCode: `
Account src = new Account("A", "Ana", 20.0);
Account dst = new Account("B", "Luis", 50.0);
boolean threw = false;
try {
    TransactionProcessor.transfer(src, dst, 100.0);
} catch (InsufficientFundsException ex) {
    threw = true;
}
assertTrue(threw, "Debió fallar");
assertEquals(50.0, dst.getBalance(), 0.001, "Destino no debe recibir nada");
`,
          },
          {
            id: 'java3_hidden',
            name: 'Bloqueo de transferencia a la misma cuenta',
            description: 'Prueba oculta.',
            visible: false,
            assertionCode: `
Account src = new Account("A", "Ana", 100.0);
boolean threw = false;
try {
    TransactionProcessor.transfer(src, src, 10.0);
} catch (IllegalArgumentException ex) {
    threw = true;
}
assertTrue(threw, "Autotransferencia debe lanzar IllegalArgumentException");
`,
          },
        ],
      },
    ],
  },
  javaTaskflowProject,
  {
    slug: 'java-boss-refactor',
    track: 'JAVA' as const,
    title: 'Proyecto Jefe · Refactoring Java: Igualdad y Encapsulamiento',
    subtitle: 'Debugging & Refactoring · Elimina vulnerabilidades y NPE en LedgerService',
    description:
      'El servicio `LedgerService.java` falla en búsquedas por ID de texto, lanza NullPointerException en cuentas faltantes y expone su lista interna para modificación externa. Refactorízalo para pasar la auditoría.',
    difficulty: 'BOSS' as const,
    isBoss: true,
    skillTags: ['Java Debugging', 'Encapsulation', 'Null Safety'],
    estimatedMinutes: 30,
    orderIndex: 3,
    stages: [
      {
        stageIndex: 1,
        title: 'Hotfix: String Equality, NPE y Copia Defensiva',
        briefMarkdown:
          'Corrige los **3 bugs** en `LedgerService.java`:\n1. `findAccount(String id)` compara strings con `==` en lugar de `.equals()`.\n2. `recordEntry(String id, String note)` provoca `NullPointerException` si el ID no existe; debe lanzar `IllegalArgumentException`.\n3. `getEntries()` devuelve la lista interna mutable permitiendo que código externo borre el historial; devuelve una copia inmutable (`List.copyOf(entries)`).',
        objectives: [
          'Comparar objetos String por contenido con Objects.equals o .equals().',
          'Validar existencia de cuenta sin NullPointerException.',
          'Proteger colecciones internas con copias defensivas inmutables.',
        ],
        starterFiles: [
          {
            path: 'LedgerService.java',
            language: 'java',
            content: `import java.util.*;

public class LedgerService {
    private final Map<String, String> owners = new HashMap<>();
    private final List<String> entries = new ArrayList<>();

    public void register(String id, String owner) {
        owners.put(id, owner);
    }

    public String findOwner(String id) {
        for (Map.Entry<String, String> e : owners.entrySet()) {
            if (e.getKey() == id) {
                return e.getValue();
            }
        }
        return null;
    }

    public void recordEntry(String id, String note) {
        String owner = findOwner(id);
        entries.add(owner.toUpperCase() + ": " + note);
    }

    public List<String> getEntries() {
        return entries;
    }
}
`,
          },
        ],
        solutionFiles: [
          {
            path: 'LedgerService.java',
            language: 'java',
            content: `import java.util.*;

public class LedgerService {
    private final Map<String, String> owners = new HashMap<>();
    private final List<String> entries = new ArrayList<>();

    public void register(String id, String owner) {
        if (id == null || owner == null) {
            throw new IllegalArgumentException("Datos requeridos");
        }
        owners.put(id, owner);
    }

    public String findOwner(String id) {
        if (id == null) return null;
        for (Map.Entry<String, String> e : owners.entrySet()) {
            if (Objects.equals(e.getKey(), id)) {
                return e.getValue();
            }
        }
        return null;
    }

    public void recordEntry(String id, String note) {
        String owner = findOwner(id);
        if (owner == null) {
            throw new IllegalArgumentException("Cuenta inexistente: " + id);
        }
        entries.add(owner.toUpperCase() + ": " + note);
    }

    public List<String> getEntries() {
        return List.copyOf(entries);
    }
}
`,
          },
        ],
        hints: [
          'Al crear `new String("A1")` en tiempo de ejecución, `==` devuelve false aunque el texto sea idéntico.',
          'List.copyOf(entries) impide que un cliente haga `service.getEntries().clear()`.',
        ],
        testSuite: [
          {
            id: 'javab_equals',
            name: 'Comparación de String por valor',
            description: 'Encuentra el propietario aunque el String provenga de una nueva instancia.',
            visible: true,
            assertionCode: `
LedgerService ls = new LedgerService();
ls.register("A-100", "Ana");
String dynamicId = new String("A-100");
assertEquals("Ana", ls.findOwner(dynamicId), "Debe encontrar usando equals");
ls.recordEntry(dynamicId, "OK");
assertEquals(1, ls.getEntries().size(), "Debe registrar la entrada");
`,
          },
          {
            id: 'javab_encap',
            name: 'Inmutabilidad de getEntries() y manejo de ID inexistente',
            description: 'Lanza IllegalArgumentException en ID desconocido e impide mutar getEntries().',
            visible: true,
            assertionCode: `
LedgerService ls = new LedgerService();
ls.register("B-1", "Luis");
ls.recordEntry("B-1", "Init");
boolean threwMissing = false;
try {
    ls.recordEntry("NO-EXISTE", "Fail");
} catch (IllegalArgumentException ex) {
    threwMissing = true;
}
assertTrue(threwMissing, "ID desconocido debe lanzar IllegalArgumentException");
boolean threwMutate = false;
try {
    ls.getEntries().clear();
} catch (UnsupportedOperationException ex) {
    threwMutate = true;
}
assertTrue(threwMutate, "getEntries() debe devolver lista inmutable");
`,
          },
        ],
      },
    ],
  },
];

async function seed() {
  console.log('Seeding CodeQuest projects...');

  for (const p of projectsData) {
    const project = await prisma.project.upsert({
      where: { slug: p.slug },
      create: {
        slug: p.slug,
        track: p.track,
        title: p.title,
        subtitle: p.subtitle,
        description: p.description,
        difficulty: p.difficulty,
        isBoss: p.isBoss,
        skillTags: p.skillTags,
        estimatedMinutes: p.estimatedMinutes,
        orderIndex: p.orderIndex,
      },
      update: {
        track: p.track,
        title: p.title,
        subtitle: p.subtitle,
        description: p.description,
        difficulty: p.difficulty,
        isBoss: p.isBoss,
        skillTags: p.skillTags,
        estimatedMinutes: p.estimatedMinutes,
        orderIndex: p.orderIndex,
      },
    });

    for (const st of p.stages) {
      await prisma.projectStage.upsert({
        where: {
          projectId_stageIndex: {
            projectId: project.id,
            stageIndex: st.stageIndex,
          },
        },
        create: {
          projectId: project.id,
          stageIndex: st.stageIndex,
          title: st.title,
          briefMarkdown: st.briefMarkdown,
          objectives: st.objectives,
          starterFiles: st.starterFiles as object,
          solutionFiles: st.solutionFiles as object,
          testSuite: st.testSuite as object,
          sqlSchema: ('sqlSchema' in st ? st.sqlSchema : null) as object,
          hints: st.hints,
        },
        update: {
          title: st.title,
          briefMarkdown: st.briefMarkdown,
          objectives: st.objectives,
          starterFiles: st.starterFiles as object,
          solutionFiles: st.solutionFiles as object,
          testSuite: st.testSuite as object,
          sqlSchema: ('sqlSchema' in st ? st.sqlSchema : null) as object,
          hints: st.hints,
        },
      });
    }
  }

  console.log(`Seeded ${projectsData.length} projects across SQL, PYTHON, and JAVA.`);
}

seed()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
