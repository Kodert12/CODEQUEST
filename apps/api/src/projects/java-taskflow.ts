import type { SeedProject } from './logwatch.js';

const STAGE1_STATUS_SOLUTION = `public enum TaskStatus {
    PENDING,
    RUNNING,
    COMPLETED,
    FAILED
}
`;

const STAGE1_ITEM_SOLUTION = `import java.util.Objects;

public class TaskItem implements Comparable<TaskItem> {
    private final String id;
    private final String payload;
    private final int priority;
    private final long createdOrder;
    private TaskStatus status;

    public TaskItem(String id, String payload, int priority, long createdOrder) {
        if (id == null || id.isBlank()) {
            throw new IllegalArgumentException("El id de la tarea no puede estar vacío");
        }
        if (payload == null) {
            throw new IllegalArgumentException("El payload no puede ser nulo");
        }
        if (createdOrder < 0) {
            throw new IllegalArgumentException("createdOrder no puede ser negativo");
        }
        this.id = id.trim();
        this.payload = payload;
        this.priority = priority;
        this.createdOrder = createdOrder;
        this.status = TaskStatus.PENDING;
    }

    public String getId() {
        return id;
    }

    public String getPayload() {
        return payload;
    }

    public int getPriority() {
        return priority;
    }

    public long getCreatedOrder() {
        return createdOrder;
    }

    public TaskStatus getStatus() {
        return status;
    }

    public void setStatus(TaskStatus status) {
        if (status == null) {
            throw new IllegalArgumentException("El estado no puede ser nulo");
        }
        this.status = status;
    }

    @Override
    public int compareTo(TaskItem other) {
        Objects.requireNonNull(other, "La tarea a comparar no puede ser nula");
        int byPriority = Integer.compare(other.priority, this.priority);
        if (byPriority != 0) {
            return byPriority;
        }
        return Long.compare(this.createdOrder, other.createdOrder);
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof TaskItem that)) return false;
        return Objects.equals(id, that.id);
    }

    @Override
    public int hashCode() {
        return Objects.hash(id);
    }
}
`;

const STAGE2_QUEUE_SOLUTION = `import java.util.HashSet;
import java.util.PriorityQueue;
import java.util.Set;

public class TaskQueue {
    private final PriorityQueue<TaskItem> queue = new PriorityQueue<>();
    private final Set<String> activeIds = new HashSet<>();

    public boolean enqueue(TaskItem item) {
        if (item == null) {
            throw new IllegalArgumentException("La tarea no puede ser nula");
        }
        if (!activeIds.add(item.getId())) {
            return false;
        }
        queue.offer(item);
        return true;
    }

    public TaskItem pollNext() {
        TaskItem next = queue.poll();
        if (next != null) {
            activeIds.remove(next.getId());
        }
        return next;
    }

    public int size() {
        return queue.size();
    }

    public boolean containsId(String id) {
        return id != null && activeIds.contains(id);
    }
}
`;

const STAGE3_POLICY_SOLUTION = `public interface RetryPolicy {
    int nextDelayMs(int attempt);
}
`;

const STAGE3_EXECUTOR_SOLUTION = `import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;

public class RetryExecutor {
    private int lastAttemptCount = 0;
    private final List<Integer> recordedDelays = new ArrayList<>();

    public <T> T executeWithRetry(Callable<T> job, RetryPolicy policy, int maxAttempts) throws Exception {
        if (job == null) {
            throw new IllegalArgumentException("El trabajo Callable no puede ser nulo");
        }
        if (policy == null) {
            throw new IllegalArgumentException("RetryPolicy no puede ser nula");
        }
        if (maxAttempts < 1) {
            throw new IllegalArgumentException("maxAttempts debe ser al menos 1");
        }

        lastAttemptCount = 0;
        recordedDelays.clear();

        for (int attempt = 1; attempt <= maxAttempts; attempt++) {
            lastAttemptCount = attempt;
            try {
                return job.call();
            } catch (Exception ex) {
                if (attempt == maxAttempts) {
                    throw ex;
                }
                int delayMs = policy.nextDelayMs(attempt);
                if (delayMs < 0) {
                    throw new IllegalArgumentException("El retardo de reintento no puede ser negativo");
                }
                recordedDelays.add(delayMs);
                if (delayMs > 0) {
                    try {
                        Thread.sleep(delayMs);
                    } catch (InterruptedException ie) {
                        Thread.currentThread().interrupt();
                        throw ie;
                    }
                }
            }
        }
        throw new IllegalStateException("Estado inesperado en executeWithRetry");
    }

    public int getLastAttemptCount() {
        return lastAttemptCount;
    }

    public List<Integer> getRecordedDelays() {
        return List.copyOf(recordedDelays);
    }
}
`;

export const javaTaskflowProject: SeedProject = {
  slug: 'java-taskflow-engine',
  track: 'JAVA',
  title: 'Motor de Tareas, Prioridades y Reintentos (TaskFlow)',
  subtitle: 'Proyecto multi-etapa · Comparable, PriorityQueue, Deduplicación y RetryPolicy',
  description:
    'Diseña e implementa un motor de ejecución de tareas en Java 21 con compilación real. Modelarás entidades ordenables por prioridad y secuencia FIFO, construirás una cola prioritaria con deduplicación activa por ID y programarás un ejecutor resiliente con políticas de reintento.',
  difficulty: 'ADVANCED',
  isBoss: false,
  skillTags: ['Java 21', 'Comparable & PriorityQueue', 'Set Deduplication', 'Retry & Functional Interfaces'],
  estimatedMinutes: 65,
  orderIndex: 2,
  stages: [
    {
      stageIndex: 1,
      title: 'Modelo de Dominio y Ordenamiento (TaskStatus + TaskItem)',
      briefMarkdown:
        'Implementa los cimientos del motor **TaskFlow** en `TaskStatus.java` y `TaskItem.java`:\n\n1. En `TaskStatus.java`, define el enum con los cuatro estados: `PENDING`, `RUNNING`, `COMPLETED`, `FAILED`.\n2. En `TaskItem.java`, implementa `Comparable<TaskItem>` con:\n   - Constructor `public TaskItem(String id, String payload, int priority, long createdOrder)` que valide `id` no vacío (`!id.isBlank()`), `payload != null` y `createdOrder >= 0` (lanzando `IllegalArgumentException`), iniciando `status = TaskStatus.PENDING`.\n   - Getters `getId()`, `getPayload()`, `getPriority()`, `getCreatedOrder()`, `getStatus()` y `setStatus(TaskStatus)` (lanza `IllegalArgumentException` si es `null`).\n   - `compareTo(TaskItem other)`: ordena por **`priority` descendente** y, ante empate, por **`createdOrder` ascendente**.',
      objectives: [
        'Definir el ciclo de vida de una tarea mediante el enum TaskStatus.',
        'Validar invariantes en TaskItem impidiendo IDs vacíos o secuencia negativa.',
        'Implementar Comparable<TaskItem> sin desbordamiento de enteros usando Integer.compare y Long.compare.',
      ],
      starterFiles: [
        {
          path: 'TaskStatus.java',
          language: 'java',
          content: `public enum TaskStatus {
    PENDING
    // Agrega RUNNING, COMPLETED y FAILED
}
`,
        },
        {
          path: 'TaskItem.java',
          language: 'java',
          content: `public class TaskItem implements Comparable<TaskItem> {
    private final String id;
    private final String payload;
    private final int priority;
    private final long createdOrder;
    private TaskStatus status;

    public TaskItem(String id, String payload, int priority, long createdOrder) {
        // Valida id no vacío, payload != null y createdOrder >= 0
        this.id = id;
        this.payload = payload;
        this.priority = priority;
        this.createdOrder = createdOrder;
        this.status = TaskStatus.PENDING;
    }

    public String getId() { return id; }
    public String getPayload() { return payload; }
    public int getPriority() { return priority; }
    public long getCreatedOrder() { return createdOrder; }
    public TaskStatus getStatus() { return status; }

    public void setStatus(TaskStatus status) {
        // Valida status != null y actualiza this.status
    }

    @Override
    public int compareTo(TaskItem other) {
        // Ordena por priority DESC, y en empate por createdOrder ASC
        return 0;
    }
}
`,
        },
      ],
      solutionFiles: [
        {
          path: 'TaskStatus.java',
          language: 'java',
          content: STAGE1_STATUS_SOLUTION,
        },
        {
          path: 'TaskItem.java',
          language: 'java',
          content: STAGE1_ITEM_SOLUTION,
        },
      ],
      hints: [
        'Usa `Integer.compare(other.priority, this.priority)` para ordenar de mayor a menor prioridad sin riesgo de overflow.',
        'Cuando `byPriority == 0`, desempata con `Long.compare(this.createdOrder, other.createdOrder)` para orden FIFO.',
        'Recuerda validar `id == null || id.isBlank()` antes de hacer `id.trim()`.',
      ],
      testSuite: [
        {
          id: 'tf1_status_and_defaults',
          name: 'Estados TaskStatus y ciclo de vida en TaskItem',
          description: 'Verifica los 4 valores de TaskStatus, estado inicial PENDING y actualización con setStatus.',
          visible: true,
          assertionCode: `
assertEquals(4, TaskStatus.values().length, "TaskStatus debe tener 4 valores");
assertEquals(TaskStatus.PENDING, TaskStatus.valueOf("PENDING"), "Falta PENDING");
assertEquals(TaskStatus.RUNNING, TaskStatus.valueOf("RUNNING"), "Falta RUNNING");
assertEquals(TaskStatus.COMPLETED, TaskStatus.valueOf("COMPLETED"), "Falta COMPLETED");
assertEquals(TaskStatus.FAILED, TaskStatus.valueOf("FAILED"), "Falta FAILED");

TaskItem item = new TaskItem(" JOB-1 ", "sync-ledger", 10, 1L);
assertEquals("JOB-1", item.getId(), "Debe recortar espacios del id");
assertEquals(TaskStatus.PENDING, item.getStatus(), "Estado inicial debe ser PENDING");
item.setStatus(TaskStatus.RUNNING);
assertEquals(TaskStatus.RUNNING, item.getStatus(), "setStatus debe actualizar el estado");
`,
        },
        {
          id: 'tf1_comparable_order',
          name: 'Ordenamiento por prioridad DESC y createdOrder ASC',
          description: 'Collections.sort debe priorizar mayor priority y desempatar por menor createdOrder.',
          visible: true,
          assertionCode: `
List<TaskItem> items = new ArrayList<>();
items.add(new TaskItem("A", "p1", 5, 3L));
items.add(new TaskItem("B", "p2", 10, 2L));
items.add(new TaskItem("C", "p3", 10, 1L));
items.add(new TaskItem("D", "p4", 1, 0L));

Collections.sort(items);
assertEquals("C", items.get(0).getId(), "Primero prioridad 10 con menor createdOrder (1)");
assertEquals("B", items.get(1).getId(), "Segundo prioridad 10 con createdOrder 2");
assertEquals("A", items.get(2).getId(), "Tercero prioridad 5");
assertEquals("D", items.get(3).getId(), "Cuarto prioridad 1");
`,
        },
        {
          id: 'tf1_hidden_validation',
          name: 'Validación estricta de invariantes y nulidad',
          description: 'Prueba oculta: rechaza id en blanco, payload nulo, createdOrder negativo y setStatus(null).',
          visible: false,
          assertionCode: `
int caught = 0;
try { new TaskItem("   ", "ok", 1, 0L); } catch (IllegalArgumentException ex) { caught++; }
try { new TaskItem("T-1", null, 1, 0L); } catch (IllegalArgumentException ex) { caught++; }
try { new TaskItem("T-1", "ok", 1, -1L); } catch (IllegalArgumentException ex) { caught++; }
TaskItem valid = new TaskItem("T-1", "ok", 1, 0L);
try { valid.setStatus(null); } catch (IllegalArgumentException ex) { caught++; }
assertEquals(4, caught, "Los 4 casos inválidos deben lanzar IllegalArgumentException");
`,
        },
      ],
    },
    {
      stageIndex: 2,
      title: 'Cola Prioritaria con Deduplicación Activa (TaskQueue)',
      briefMarkdown:
        'Implementa `TaskQueue.java` combinando `PriorityQueue<TaskItem>` y `Set<String>` para planificar tareas evitando duplicados activos.\n\n**Contrato requerido:**\n- `public boolean enqueue(TaskItem item)`: lanza `IllegalArgumentException` si `item == null`. Si ya existe una tarea **activa en la cola** con ese mismo `id`, devuelve `false` sin insertarla. De lo contrario la encola y devuelve `true`.\n- `public TaskItem pollNext()`: extrae y devuelve la siguiente tarea según el orden de `TaskItem` (o `null` si está vacía), liberando su `id` del conjunto activo para permitir futuros re-encolados.\n- `public int size()`: devuelve el número de tareas actualmente en cola.\n- `public boolean containsId(String id)`: indica si el `id` se encuentra activo en cola.',
      objectives: [
        'Combinar PriorityQueue<TaskItem> con HashSet<String> para deduplicación O(1).',
        'Mantener sincronizados la cola y el conjunto de IDs activos al encolar y desencolar.',
        'Permitir re-encolar un ID únicamente después de haber sido extraído con pollNext().',
      ],
      starterFiles: [
        {
          path: 'TaskStatus.java',
          language: 'java',
          readOnly: true,
          content: STAGE1_STATUS_SOLUTION,
        },
        {
          path: 'TaskItem.java',
          language: 'java',
          readOnly: true,
          content: STAGE1_ITEM_SOLUTION,
        },
        {
          path: 'TaskQueue.java',
          language: 'java',
          content: `import java.util.HashSet;
import java.util.PriorityQueue;
import java.util.Set;

public class TaskQueue {
    private final PriorityQueue<TaskItem> queue = new PriorityQueue<>();
    private final Set<String> activeIds = new HashSet<>();

    public boolean enqueue(TaskItem item) {
        // Valida item != null, evita duplicados activos por id y encola
        return false;
    }

    public TaskItem pollNext() {
        // Extrae el siguiente elemento y libera su id de activeIds
        return null;
    }

    public int size() {
        return 0;
    }

    public boolean containsId(String id) {
        return false;
    }
}
`,
        },
      ],
      solutionFiles: [
        {
          path: 'TaskStatus.java',
          language: 'java',
          readOnly: true,
          content: `# same`,
        },
        {
          path: 'TaskItem.java',
          language: 'java',
          readOnly: true,
          content: `# same`,
        },
        {
          path: 'TaskQueue.java',
          language: 'java',
          content: STAGE2_QUEUE_SOLUTION,
        },
      ],
      hints: [
        '`activeIds.add(item.getId())` devuelve `false` en una sola operación si el ID ya existía.',
        'Cuando `pollNext()` obtenga un `TaskItem next != null`, ejecuta `activeIds.remove(next.getId())` antes de retornarlo.',
        'Asegúrate de validar `if (item == null)` antes de acceder a `item.getId()`.',
      ],
      testSuite: [
        {
          id: 'tf2_priority_polling',
          name: 'Despacho por prioridad y desempate FIFO',
          description: 'TaskQueue extrae siempre la tarea de mayor prioridad y desempata por createdOrder.',
          visible: true,
          assertionCode: `
TaskQueue q = new TaskQueue();
assertTrue(q.enqueue(new TaskItem("LOW", "p", 1, 1L)), "Encolado LOW");
assertTrue(q.enqueue(new TaskItem("HIGH-2", "p", 10, 5L)), "Encolado HIGH-2");
assertTrue(q.enqueue(new TaskItem("HIGH-1", "p", 10, 2L)), "Encolado HIGH-1");
assertTrue(q.enqueue(new TaskItem("MED", "p", 5, 3L)), "Encolado MED");
assertEquals(4, q.size(), "Deben haber 4 tareas");

assertEquals("HIGH-1", q.pollNext().getId(), "Primero HIGH-1");
assertEquals("HIGH-2", q.pollNext().getId(), "Segundo HIGH-2");
assertEquals("MED", q.pollNext().getId(), "Tercero MED");
assertEquals("LOW", q.pollNext().getId(), "Cuarto LOW");
assertEquals(0, q.size(), "Cola vacía al final");
`,
        },
        {
          id: 'tf2_dedup_and_reenqueue',
          name: 'Deduplicación activa y re-encolado tras pollNext',
          description: 'Rechaza IDs duplicados mientras están en cola y permite re-encolarlos después de extraerlos.',
          visible: true,
          assertionCode: `
TaskQueue q = new TaskQueue();
assertTrue(q.enqueue(new TaskItem("T-1", "primera", 5, 1L)), "Primer T-1 entra");
assertTrue(!q.enqueue(new TaskItem("T-1", "duplicada", 99, 2L)), "Duplicado activo debe retornar false");
assertEquals(1, q.size(), "El duplicado no debe aumentar size()");
assertTrue(q.containsId("T-1"), "T-1 debe estar activo");

TaskItem polled = q.pollNext();
assertEquals("primera", polled.getPayload(), "Debe conservar el payload original");
assertTrue(!q.containsId("T-1"), "Tras pollNext el ID queda libre");
assertTrue(q.enqueue(new TaskItem("T-1", "reintento", 8, 3L)), "Debe permitir re-encolar tras extraer");
assertEquals(1, q.size(), "Size debe ser 1 tras re-encolar");
`,
        },
        {
          id: 'tf2_hidden_edges',
          name: 'Cola vacía y validación de entrada nula',
          description: 'Prueba oculta: pollNext en vacío devuelve null y enqueue(null) lanza IllegalArgumentException.',
          visible: false,
          assertionCode: `
TaskQueue q = new TaskQueue();
assertTrue(q.pollNext() == null, "pollNext en cola vacía debe devolver null");
assertTrue(!q.containsId(null), "containsId(null) debe ser false");
boolean threw = false;
try {
    q.enqueue(null);
} catch (IllegalArgumentException ex) {
    threw = true;
}
assertTrue(threw, "enqueue(null) debe lanzar IllegalArgumentException");
`,
        },
      ],
    },
    {
      stageIndex: 3,
      title: 'Ejecutor Resiliente y Política de Reintentos (RetryExecutor)',
      briefMarkdown:
        'Implementa la estrategia de reintentos del motor en `RetryPolicy.java` y `RetryExecutor.java`:\n\n1. En `RetryPolicy.java`, expón la interfaz funcional:\n   `int nextDelayMs(int attempt);` (donde `attempt` es `1, 2, ...` tras cada fallo antes del máximo).\n2. En `RetryExecutor.java`, implementa:\n   - `public <T> T executeWithRetry(Callable<T> job, RetryPolicy policy, int maxAttempts) throws Exception`\n     - Valida `job != null`, `policy != null` y `maxAttempts >= 1` (`IllegalArgumentException`).\n     - Ejecuta `job.call()` hasta `maxAttempts` veces.\n     - Si tiene éxito, devuelve el resultado de inmediato.\n     - Si falla en el intento `attempt < maxAttempts`, consulta `int delayMs = policy.nextDelayMs(attempt)` (valida `>= 0`), registra el retardo, espera `delayMs` milisegundos con `Thread.sleep` cuando `delayMs > 0` y reintenta.\n     - Si falla en el intento `maxAttempts`, relanza la excepción original.\n   - `public int getLastAttemptCount()`: intentos ejecutados en la última llamada.\n   - `public List<Integer> getRecordedDelays()`: copia inmutable (`List.copyOf`) de los retardos aplicados entre intentos.',
      objectives: [
        'Aplicar interfaces funcionales (RetryPolicy) con expresiones lambda.',
        'Controlar ciclos de reintento con conteo exacto de intentos y propagación de la última excepción.',
        'Exponer métricas de ejecución (getLastAttemptCount, getRecordedDelays) protegiendo el estado interno.',
      ],
      starterFiles: [
        {
          path: 'TaskStatus.java',
          language: 'java',
          readOnly: true,
          content: STAGE1_STATUS_SOLUTION,
        },
        {
          path: 'TaskItem.java',
          language: 'java',
          readOnly: true,
          content: STAGE1_ITEM_SOLUTION,
        },
        {
          path: 'TaskQueue.java',
          language: 'java',
          readOnly: true,
          content: STAGE2_QUEUE_SOLUTION,
        },
        {
          path: 'RetryPolicy.java',
          language: 'java',
          content: `public interface RetryPolicy {
    int nextDelayMs(int attempt);
}
`,
        },
        {
          path: 'RetryExecutor.java',
          language: 'java',
          content: `import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;

public class RetryExecutor {
    private int lastAttemptCount = 0;
    private final List<Integer> recordedDelays = new ArrayList<>();

    public <T> T executeWithRetry(Callable<T> job, RetryPolicy policy, int maxAttempts) throws Exception {
        // Valida argumentos, ejecuta hasta maxAttempts veces, registra delays y propaga el último error
        return null;
    }

    public int getLastAttemptCount() {
        return lastAttemptCount;
    }

    public List<Integer> getRecordedDelays() {
        return List.copyOf(recordedDelays);
    }
}
`,
        },
      ],
      solutionFiles: [
        {
          path: 'TaskStatus.java',
          language: 'java',
          readOnly: true,
          content: `# same`,
        },
        {
          path: 'TaskItem.java',
          language: 'java',
          readOnly: true,
          content: `# same`,
        },
        {
          path: 'TaskQueue.java',
          language: 'java',
          readOnly: true,
          content: `# same`,
        },
        {
          path: 'RetryPolicy.java',
          language: 'java',
          content: STAGE3_POLICY_SOLUTION,
        },
        {
          path: 'RetryExecutor.java',
          language: 'java',
          content: STAGE3_EXECUTOR_SOLUTION,
        },
      ],
      hints: [
        'Reinicia `lastAttemptCount = 0` y `recordedDelays.clear()` al inicio de cada llamada a `executeWithRetry`.',
        'Solo debes invocar `policy.nextDelayMs(attempt)` y dormir cuando `attempt < maxAttempts`; tras el último fallo relanza la excepción sin esperar.',
        'Si capturas `InterruptedException` en `Thread.sleep`, restablece el flag con `Thread.currentThread().interrupt()` y relanza.',
      ],
      testSuite: [
        {
          id: 'tf3_success_after_retries',
          name: 'Recuperación tras fallos transitorios y backoff',
          description: 'Reintenta dos veces con backoff creciente, devuelve el resultado al 3er intento y registra los retardos.',
          visible: true,
          assertionCode: `
RetryExecutor executor = new RetryExecutor();
int[] calls = {0};
String res = executor.executeWithRetry(() -> {
    calls[0]++;
    if (calls[0] < 3) {
        throw new IllegalStateException("Fallo transitorio #" + calls[0]);
    }
    return "OK-" + calls[0];
}, attempt -> attempt * 5, 4);

assertEquals("OK-3", res, "Debe devolver el resultado del tercer intento");
assertEquals(3, executor.getLastAttemptCount(), "Debe registrar exactamente 3 intentos");
assertEquals(List.of(5, 10), executor.getRecordedDelays(), "Debe registrar retardos entre intentos fallidos");
`,
        },
        {
          id: 'tf3_exhaust_and_pipeline',
          name: 'Agotamiento de intentos e integración con TaskQueue',
          description: 'Relanza la excepción al superar maxAttempts y ejecuta una tarea extraída de TaskQueue.',
          visible: true,
          assertionCode: `
RetryExecutor executor = new RetryExecutor();
boolean failed = false;
try {
    executor.executeWithRetry(() -> {
        throw new RuntimeException("Servicio caído");
    }, attempt -> 2, 3);
} catch (RuntimeException ex) {
    failed = "Servicio caído".equals(ex.getMessage());
}
assertTrue(failed, "Debe propagar la excepción tras agotar maxAttempts");
assertEquals(3, executor.getLastAttemptCount(), "Debe contar los 3 intentos");
assertEquals(List.of(2, 2), executor.getRecordedDelays(), "Con 3 intentos fallidos hay 2 esperas");

TaskQueue queue = new TaskQueue();
queue.enqueue(new TaskItem("SYNC-9", "payload-ok", 10, 1L));
TaskItem task = queue.pollNext();
task.setStatus(TaskStatus.RUNNING);
String out = executor.executeWithRetry(() -> "done:" + task.getPayload(), attempt -> 1, 2);
task.setStatus(TaskStatus.COMPLETED);
assertEquals("done:payload-ok", out, "Pipeline completo debe procesar el payload");
assertEquals(TaskStatus.COMPLETED, task.getStatus(), "Estado final debe ser COMPLETED");
`,
        },
        {
          id: 'tf3_hidden_edges',
          name: 'Éxito inmediato, validaciones e inmutabilidad de métricas',
          description: 'Prueba oculta: 1 intento sin esperas, rechazo de parámetros inválidos y lista inmutable.',
          visible: false,
          assertionCode: `
RetryExecutor executor = new RetryExecutor();
Integer val = executor.executeWithRetry(() -> 42, attempt -> 10, 3);
assertEquals(42, val, "Éxito inmediato debe retornar 42");
assertEquals(1, executor.getLastAttemptCount(), "Solo 1 intento");
assertEquals(0, executor.getRecordedDelays().size(), "Sin esperas en éxito al primer intento");

boolean immut = false;
try {
    executor.getRecordedDelays().add(99);
} catch (UnsupportedOperationException ex) {
    immut = true;
}
assertTrue(immut, "getRecordedDelays() debe devolver una lista inmutable");

int bad = 0;
try { executor.executeWithRetry(null, a -> 0, 1); } catch (IllegalArgumentException ex) { bad++; }
try { executor.executeWithRetry(() -> 1, null, 1); } catch (IllegalArgumentException ex) { bad++; }
try { executor.executeWithRetry(() -> 1, a -> 0, 0); } catch (IllegalArgumentException ex) { bad++; }
try {
    executor.executeWithRetry(() -> { throw new RuntimeException("x"); }, a -> -5, 2);
} catch (IllegalArgumentException ex) {
    bad++;
}
assertEquals(4, bad, "Argumentos inválidos o retardo negativo deben lanzar IllegalArgumentException");
`,
        },
      ],
    },
  ],
};
