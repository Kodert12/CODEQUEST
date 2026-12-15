import type { SqlSchemaSpec, UnitTestSpec, WorkspaceFile } from '../services/sandbox.js';

export interface SeedProjectStage {
  stageIndex: number;
  title: string;
  briefMarkdown: string;
  objectives: string[];
  starterFiles: WorkspaceFile[];
  solutionFiles: WorkspaceFile[];
  testSuite: UnitTestSpec[];
  sqlSchema?: SqlSchemaSpec | null;
  hints: string[];
}

export interface SeedProject {
  slug: string;
  track: 'SQL' | 'PYTHON' | 'JAVA';
  title: string;
  subtitle: string;
  description: string;
  difficulty: 'FOUNDATION' | 'INTERMEDIATE' | 'ADVANCED' | 'BOSS';
  isBoss: boolean;
  skillTags: string[];
  estimatedMinutes: number;
  orderIndex: number;
  stages: SeedProjectStage[];
}

const STAGE1_MODELS_SOLUTION = `from dataclasses import dataclass
from datetime import datetime, timezone
import ipaddress

VALID_STATUSES = ("SUCCESS", "FAILURE")


@dataclass(frozen=True)
class AuthEvent:
    timestamp: datetime
    user: str
    ip: str
    status: str

    def __post_init__(self) -> None:
        if not isinstance(self.timestamp, datetime) or self.timestamp.tzinfo is None or self.timestamp.utcoffset() is None:
            raise ValueError("La marca de tiempo debe ser un datetime consciente de zona horaria.")
        if self.timestamp.utcoffset() != timezone.utc.utcoffset(None):
            object.__setattr__(self, "timestamp", self.timestamp.astimezone(timezone.utc))
        if not isinstance(self.user, str) or not self.user.strip():
            raise ValueError("El nombre de usuario no puede estar vacío.")
        if not isinstance(self.ip, str):
            raise ValueError("La dirección IP debe ser una cadena válida.")
        normalized_ip = str(ipaddress.ip_address(self.ip.strip()))
        object.__setattr__(self, "ip", normalized_ip)
        object.__setattr__(self, "user", self.user.strip())
        if self.status not in VALID_STATUSES:
            raise ValueError(f"Estado de autenticación desconocido: {self.status}")
`;

const STAGE1_PARSER_SOLUTION = `from datetime import datetime, timezone
import ipaddress
import json
from models import AuthEvent, VALID_STATUSES

REQUIRED_KEYS = {"timestamp", "user", "ip", "status"}


def parse_line(line: str) -> AuthEvent:
    if not isinstance(line, str) or not line.strip():
        raise ValueError("La línea de registro está vacía.")

    try:
        payload = json.loads(line)
    except json.JSONDecodeError as exc:
        raise ValueError(f"JSON inválido en línea de registro: {exc.msg}") from exc

    if not isinstance(payload, dict):
        raise ValueError("Cada línea debe ser un objeto JSON con timestamp, user, ip y status.")

    keys = set(payload.keys())
    if keys != REQUIRED_KEYS:
        raise ValueError("El evento JSON debe contener exactamente las claves: timestamp, user, ip y status.")

    raw_ts = payload["timestamp"]
    if not isinstance(raw_ts, str) or not raw_ts.strip():
        raise ValueError("La marca de tiempo es obligatoria y debe ser texto ISO-8601.")
    try:
        dt = datetime.fromisoformat(raw_ts.strip())
    except ValueError as exc:
        raise ValueError("Formato de fecha ISO-8601 inválido.") from exc

    if dt.tzinfo is None or dt.utcoffset() is None:
        raise ValueError("La fecha debe incluir zona horaria explícita (ej. 'Z' o '+00:00').")
    utc_dt = dt.astimezone(timezone.utc)

    raw_user = payload["user"]
    if not isinstance(raw_user, str) or not raw_user.strip():
        raise ValueError("El usuario no puede estar vacío.")
    user = raw_user.strip()

    raw_ip = payload["ip"]
    if not isinstance(raw_ip, str) or not raw_ip.strip():
        raise ValueError("Dirección IP inválida.")
    try:
        ip_norm = str(ipaddress.ip_address(raw_ip.strip()))
    except ValueError as exc:
        raise ValueError(f"Dirección IP inválida: {raw_ip}") from exc

    raw_status = payload["status"]
    if not isinstance(raw_status, str) or raw_status.strip() not in VALID_STATUSES:
        raise ValueError(f"Estado de autenticación desconocido: {raw_status}")
    status = raw_status.strip()

    return AuthEvent(timestamp=utc_dt, user=user, ip=ip_norm, status=status)


def parse_lines(raw_text: str) -> tuple[list[AuthEvent], list[str]]:
    events: list[AuthEvent] = []
    errors: list[str] = []
    lines = raw_text.splitlines() if isinstance(raw_text, str) else list(raw_text)

    for line_no, line in enumerate(lines, start=1):
        if not line.strip():
            continue
        try:
            events.append(parse_line(line))
        except ValueError as exc:
            errors.append(f"Línea {line_no}: {exc}")

    return events, errors
`;

const STAGE2_DETECTOR_SOLUTION = `from collections import defaultdict, deque
from dataclasses import dataclass
from datetime import datetime, timedelta
from models import AuthEvent


@dataclass(frozen=True)
class Alert:
    timestamp: datetime
    ip: str
    user: str
    alert_type: str
    severity: str
    failure_count: int
    message: str


def detect_alerts(
    events: list[AuthEvent],
    threshold: int = 3,
    window_seconds: int = 300,
) -> list[Alert]:
    if isinstance(threshold, bool) or not isinstance(threshold, int) or threshold < 2:
        raise ValueError("El umbral threshold debe ser un entero mayor o igual a 2.")
    if isinstance(window_seconds, bool) or not isinstance(window_seconds, (int, float)) or window_seconds <= 0:
        raise ValueError("La ventana window_seconds debe ser un número positivo.")

    if not events:
        return []

    grouped: dict[tuple[str, str], list[tuple[int, AuthEvent]]] = defaultdict(list)
    for idx, ev in enumerate(events):
        grouped[(ev.ip, ev.user)].append((idx, ev))

    alerts: list[Alert] = []
    window_delta = timedelta(seconds=window_seconds)
    success_delta = timedelta(seconds=300)

    for (ip, user), indexed_events in grouped.items():
        # Orden estable por timestamp conservando el orden original de entrada en empates
        ordered = [ev for _, ev in sorted(indexed_events, key=lambda item: (item[1].timestamp, item[0]))]
        fail_window: deque[datetime] = deque()
        episode_active = False
        last_failure_at: datetime | None = None

        for ev in ordered:
            t = ev.timestamp
            if ev.status == "FAILURE":
                while fail_window and (t - fail_window[0]) > window_delta:
                    fail_window.popleft()

                # Política de rearme por caída bajo umbral: si los fallos vigentes cayeron debajo de threshold,
                # el episodio previo se cierra antes de evaluar el nuevo fallo.
                if episode_active and len(fail_window) < threshold:
                    episode_active = False

                fail_window.append(t)
                last_failure_at = t

                if not episode_active and len(fail_window) >= threshold:
                    episode_active = True
                    alerts.append(
                        Alert(
                            timestamp=t,
                            ip=ip,
                            user=user,
                            alert_type="BRUTE_FORCE",
                            severity="MEDIUM",
                            failure_count=len(fail_window),
                            message=(
                                f"Ráfaga inusual de {len(fail_window)} intentos fallidos para {user} "
                                f"desde {ip} en ventana de {window_seconds}s; requiere revisión."
                            ),
                        )
                    )
            elif ev.status == "SUCCESS":
                if episode_active and last_failure_at is not None and (t - last_failure_at) <= success_delta:
                    alerts.append(
                        Alert(
                            timestamp=t,
                            ip=ip,
                            user=user,
                            alert_type="SUCCESS_AFTER_FAILURES",
                            severity="HIGH",
                            failure_count=len(fail_window),
                            message=(
                                f"Autenticación exitosa de {user} desde {ip} dentro de 300s tras "
                                f"ráfaga previa de fallos; revisar actividad de la cuenta."
                            ),
                        )
                    )
                # Política de rearme tras éxito: limpia la ventana y cierra episodio activo
                episode_active = False
                fail_window.clear()
                last_failure_at = None

    alerts.sort(key=lambda a: (a.timestamp, a.ip, a.user, a.alert_type))
    return alerts
`;

const STAGE3_REPORT_SOLUTION = `import json
from datetime import timezone
from detector import detect_alerts
from parser import parse_lines


def _iso_utc(dt) -> str:
    return dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def build_report(raw_text: str, threshold: int = 3, window_seconds: int = 300) -> dict:
    events, errors = parse_lines(raw_text)
    alerts = detect_alerts(events, threshold=threshold, window_seconds=window_seconds)

    sorted_events = sorted(
        events,
        key=lambda e: (e.timestamp, e.ip, e.user, e.status),
    )
    sorted_alerts = sorted(
        alerts,
        key=lambda a: (a.timestamp, a.ip, a.user, a.alert_type),
    )

    high_count = sum(1 for a in sorted_alerts if a.severity == "HIGH")
    medium_count = sum(1 for a in sorted_alerts if a.severity == "MEDIUM")

    return {
        "summary": {
            "valid_events": len(sorted_events),
            "errors_count": len(errors),
            "alerts_count": len(sorted_alerts),
            "high_severity_count": high_count,
            "medium_severity_count": medium_count,
        },
        "events": [
            {
                "timestamp": _iso_utc(ev.timestamp),
                "user": ev.user,
                "ip": ev.ip,
                "status": ev.status,
            }
            for ev in sorted_events
        ],
        "errors": list(errors),
        "alerts": [
            {
                "timestamp": _iso_utc(al.timestamp),
                "ip": al.ip,
                "user": al.user,
                "type": al.alert_type,
                "severity": al.severity,
                "failure_count": al.failure_count,
                "message": al.message,
            }
            for al in sorted_alerts
        ],
    }


def format_report_json(report: dict) -> str:
    return json.dumps(report, ensure_ascii=False, indent=2, sort_keys=True)
`;

const STAGE3_MAIN_SOLUTION = `from report import build_report, format_report_json


def analyze_logs(raw_text: str, threshold: int = 3, window_seconds: int = 300) -> str:
    report = build_report(raw_text, threshold=threshold, window_seconds=window_seconds)
    return format_report_json(report)


if __name__ == "__main__":
    sample = """
{"timestamp": "2026-10-01T10:00:00Z", "user": "svc_deploy", "ip": "198.51.100.10", "status": "FAILURE"}
{"timestamp": "2026-10-01T10:01:00Z", "user": "svc_deploy", "ip": "198.51.100.10", "status": "FAILURE"}
{"timestamp": "2026-10-01T10:02:00Z", "user": "svc_deploy", "ip": "198.51.100.10", "status": "FAILURE"}
{"timestamp": "2026-10-01T10:03:00Z", "user": "svc_deploy", "ip": "198.51.100.10", "status": "SUCCESS"}
"""
    print(analyze_logs(sample))
`;

export const logwatchProject: SeedProject = {
  slug: 'python-logwatch',
  track: 'PYTHON',
  title: 'LogWatch · Analizador Defensivo de Registros',
  subtitle: 'Proyecto multi-etapa · Parsing Seguro, Ventanas Temporales y Reportes Deterministas',
  description:
    'Construye un motor defensivo de análisis de logs de autenticación en Python distribuido en models.py, parser.py, detector.py, report.py y main.py. Normalizarás eventos UTC inmutables, detectarás ráfagas y éxitos sospechosos con rearme de episodios, y generarás reportes JSON deterministas sin acceso a red.',
  difficulty: 'ADVANCED',
  isBoss: false,
  skillTags: ['Defensive Parsing', 'Time Windows & State', 'Data Immutability', 'Deterministic Reporting'],
  estimatedMinutes: 65,
  orderIndex: 2,
  stages: [
    {
      stageIndex: 1,
      title: 'Modelo Inmutable y Parser Estricto (models.py + parser.py)',
      briefMarkdown:
        'Implementa la capa de entrada segura de **LogWatch** en `models.py` y `parser.py`.\n\n1. En `models.py`, define `@dataclass(frozen=True) class AuthEvent` con `timestamp: datetime`, `user: str`, `ip: str` y `status: str`. Garantiza inmutabilidad, conversión a UTC y validación de invariantes.\n2. En `parser.py`, implementa:\n- `parse_line(line: str) -> AuthEvent`: espera una línea JSON con exactamente las cuatro claves (`timestamp`, `user`, `ip`, `status`). Normaliza `timestamp` a UTC consciente de zona, normaliza `ip` (IPv4/IPv6 con `ipaddress.ip_address`) y valida `status` en `{"SUCCESS", "FAILURE"}`.\n- Rechaza con `ValueError` en español: JSON inválido, claves incorrectas, fechas sin zona horaria, IP inválida, usuario vacío y estado desconocido.\n- `parse_lines(raw_text: str) -> tuple[list[AuthEvent], list[str]]`: ignora líneas vacías pero **numera los errores desde 1** usando el número real de línea (`"Línea {n}: {detalle}"`).',
      objectives: [
        'Garantizar AuthEvent inmutable con timestamp UTC timezone-aware e IP normalizada.',
        'Validar cada línea JSON rechazando entradas malformadas con ValueError claro en español.',
        'Separar eventos válidos de errores numerados desde 1 ignorando líneas en blanco.',
      ],
      starterFiles: [
        {
          path: 'models.py',
          language: 'python',
          content: `from dataclasses import dataclass
from datetime import datetime

VALID_STATUSES = ("SUCCESS", "FAILURE")


@dataclass(frozen=True)
class AuthEvent:
    timestamp: datetime
    user: str
    ip: str
    status: str
    # Agrega validación de invariantes en __post_init__ (zona UTC, usuario no vacío, IP y estado válidos)
`,
        },
        {
          path: 'parser.py',
          language: 'python',
          content: `from datetime import datetime, timezone
import ipaddress
import json
from models import AuthEvent, VALID_STATUSES


def parse_line(line: str) -> AuthEvent:
    # Parsea una línea JSON con timestamp, user, ip y status; lanza ValueError en español ante fallos
    raise NotImplementedError


def parse_lines(raw_text: str) -> tuple[list[AuthEvent], list[str]]:
    # Ignora líneas vacías; conserva numeración real desde 1 para errores ("Línea N: ...")
    raise NotImplementedError
`,
        },
      ],
      solutionFiles: [
        {
          path: 'models.py',
          language: 'python',
          content: STAGE1_MODELS_SOLUTION,
        },
        {
          path: 'parser.py',
          language: 'python',
          content: STAGE1_PARSER_SOLUTION,
        },
      ],
      hints: [
        'Usa `datetime.fromisoformat(raw_ts.strip())` (Python 3.12 soporta sufijo "Z") y verifica `dt.tzinfo is None or dt.utcoffset() is None` para detectar fechas sin zona.',
        'Usa `str(ipaddress.ip_address(raw_ip.strip()))` para validar y normalizar IPv4 e IPv6 (por ejemplo `2001:0db8::0001` -> `2001:db8::1`).',
        'En `parse_lines`, recorre `enumerate(raw_text.splitlines(), start=1)` y haz `continue` cuando `not line.strip()` antes del `try/except ValueError`.',
      ],
      testSuite: [
        {
          id: 'lw1_valid_and_norm',
          name: 'Inmutabilidad, UTC y normalización IPv4/IPv6',
          description: 'Convierte offsets a UTC, normaliza IPv6 y bloquea mutaciones en AuthEvent.',
          visible: true,
          assertionCode: `
from datetime import timezone
from parser import parse_line

ev1 = parse_line('{"timestamp": "2026-10-01T12:00:00+02:00", "user": " operador_01 ", "ip": "2001:0db8:0000:0000:0000:0000:0000:0001", "status": "SUCCESS"}')
assert ev1.timestamp.tzinfo == timezone.utc
assert ev1.timestamp.hour == 10
assert ev1.user == "operador_01"
assert ev1.ip == "2001:db8::1"
assert ev1.status == "SUCCESS"

try:
    ev1.user = "otro"
    raise AssertionError("AuthEvent debe ser inmutable")
except Exception:
    pass
`,
        },
        {
          id: 'lw1_errors_and_blank_lines',
          name: 'Errores en español numerados desde 1 e ignorado de líneas vacías',
          description: 'Rechaza fecha sin zona, JSON inválido, IP inválida, usuario vacío y estado desconocido.',
          visible: true,
          assertionCode: `
from parser import parse_line, parse_lines

bad_cases = [
    '{"timestamp": "2026-10-01T12:00:00", "user": "a", "ip": "192.0.2.1", "status": "FAILURE"}',
    '{json roto',
    '{"timestamp": "2026-10-01T12:00:00Z", "user": "a", "ip": "999.0.0.1", "status": "FAILURE"}',
    '{"timestamp": "2026-10-01T12:00:00Z", "user": "   ", "ip": "192.0.2.1", "status": "FAILURE"}',
    '{"timestamp": "2026-10-01T12:00:00Z", "user": "a", "ip": "192.0.2.1", "status": "PENDING"}',
]
for raw in bad_cases:
    try:
        parse_line(raw)
        raise AssertionError(f"Debió lanzar ValueError para: {raw}")
    except ValueError:
        pass

log_block = """
{"timestamp": "2026-10-01T10:00:00Z", "user": "svc_api", "ip": "198.51.100.5", "status": "FAILURE"}

{malformed
{"timestamp": "2026-10-01T10:01:00", "user": "svc_api", "ip": "198.51.100.5", "status": "FAILURE"}
"""
events, errors = parse_lines(log_block)
assert len(events) == 1
assert len(errors) == 2
assert errors[0].startswith("Línea 4:")
assert errors[1].startswith("Línea 5:")
`,
        },
        {
          id: 'lw1_hidden_edges',
          name: 'Claves faltantes/extra, tipos inválidos y entrada vacía',
          description: 'Prueba oculta de contrato JSON estricto y entrada vacía.',
          visible: false,
          assertionCode: `
from parser import parse_line, parse_lines

for raw in [
    '[]',
    '{"timestamp": "2026-10-01T10:00:00Z", "user": "a", "ip": "192.0.2.1"}',
    '{"timestamp": "2026-10-01T10:00:00Z", "user": "a", "ip": 12345, "status": "SUCCESS"}',
    '{"timestamp": "2026-10-01T10:00:00Z", "user": "a", "ip": "192.0.2.1", "status": "SUCCESS", "extra": 1}',
]:
    try:
        parse_line(raw)
        raise AssertionError(f"Debió fallar con ValueError: {raw}")
    except ValueError:
        pass

events, errors = parse_lines("   \\n\\n  ")
assert events == [] and errors == []
`,
        },
      ],
    },
    {
      stageIndex: 2,
      title: 'Motor de Detección, Ventanas y Rearme (detector.py)',
      briefMarkdown:
        'Implementa `detect_alerts(events, threshold=3, window_seconds=300)` y `@dataclass(frozen=True) class Alert` en `detector.py`.\n\n**Reglas de análisis defensivo:**\n- Valida que `threshold` sea un entero `>= 2` (excluyendo `bool`) y `window_seconds > 0`; de lo contrario lanza `ValueError` en español.\n- Agrupa por `(ip, user)` sin mutar la lista `events` de entrada.\n- **Orden y desempate temporal:** ordena cada grupo cronológicamente por `timestamp` conservando el **orden original de entrada** en empates (`(ev.timestamp, index)`).\n- **Ventana inclusiva `[t - window_seconds, t]`:** al recibir `FAILURE` en `t`, descarta fallos con `(t - t_old) > timedelta(seconds=window_seconds)`. Si se alcanzan al menos `threshold` fallos en ventana, emite una alerta `BRUTE_FORCE` (`severity="MEDIUM"`).\n- **Política de rearme explícita:**\n  1. **Un episodio = una alerta `BRUTE_FORCE`.** Mientras la ventana de fallos vigentes siga en `>= threshold`, no se emiten duplicados.\n  2. **Rearme por caída bajo umbral:** antes de añadir un nuevo fallo en `t` (tras purgar fallos expirados), si había un episodio activo y los fallos sobrevivientes quedan `< threshold`, el episodio se cierra y queda listo para un nuevo episodio.\n  3. **Rearme por éxito:** un `SUCCESS` siempre limpia la ventana y cierra el episodio activo. Si además había un episodio activo y `(t - last_failure_at) <= 300s`, emite `SUCCESS_AFTER_FAILURES` (`severity="HIGH"`).\n- **Redacción defensiva:** nunca afirmes una intrusión confirmada; indica que es un patrón inusual que requiere revisión.',
      objectives: [
        'Ordenar sin mutar entrada preservando orden de llegada ante timestamps iguales.',
        'Evaluar límite inclusivo de ventana [t - window_seconds, t] y separación estricta por (ip, user).',
        'Aplicar la política de rearme tras éxito y tras caída de ventana bajo umbral.',
      ],
      starterFiles: [
        {
          path: 'models.py',
          language: 'python',
          readOnly: true,
          content: STAGE1_MODELS_SOLUTION,
        },
        {
          path: 'detector.py',
          language: 'python',
          content: `from collections import defaultdict, deque
from dataclasses import dataclass
from datetime import datetime, timedelta
from models import AuthEvent


@dataclass(frozen=True)
class Alert:
    timestamp: datetime
    ip: str
    user: str
    alert_type: str
    severity: str
    failure_count: int
    message: str


def detect_alerts(
    events: list[AuthEvent],
    threshold: int = 3,
    window_seconds: int = 300,
) -> list[Alert]:
    # Valida parámetros, agrupa por (ip, user), ordena sin mutar y aplica ventana + rearme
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
          path: 'detector.py',
          language: 'python',
          content: STAGE2_DETECTOR_SOLUTION,
        },
      ],
      hints: [
        'Ordena cada grupo con `sorted(indexed_events, key=lambda item: (item[1].timestamp, item[0]))` para no mutar `events` y mantener el orden de entrada en timestamps iguales.',
        'Al procesar `FAILURE`, purga primero `while fail_window and (t - fail_window[0]) > window_delta: fail_window.popleft()`. Si `episode_active and len(fail_window) < threshold`, pon `episode_active = False` antes de hacer `fail_window.append(t)`.',
        'Asegúrate de que ningún mensaje de alerta contenga frases como "intrusión confirmada" o "ataque confirmado".',
      ],
      testSuite: [
        {
          id: 'lw2_boundaries_and_immutability',
          name: 'Límites 300/301s, entrada desordenada y no mutación',
          description: '300s exactos disparan alerta; 301s expiran el fallo; entrada desordenada no se muta.',
          visible: true,
          assertionCode: `
from datetime import datetime, timedelta, timezone
from models import AuthEvent
from detector import detect_alerts

t0 = datetime(2026, 10, 1, 10, 0, 0, tzinfo=timezone.utc)

# Caso 300s exactos (inclusivo) con entrada desordenada
events_300 = [
    AuthEvent(t0 + timedelta(seconds=300), "op_a", "192.0.2.10", "FAILURE"),
    AuthEvent(t0, "op_a", "192.0.2.10", "FAILURE"),
    AuthEvent(t0 + timedelta(seconds=120), "op_a", "192.0.2.10", "FAILURE"),
]
snapshot = list(events_300)
alerts_300 = detect_alerts(events_300, threshold=3, window_seconds=300)
assert events_300 == snapshot, "No debe mutar la lista de entrada"
assert len(alerts_300) == 1
assert alerts_300[0].alert_type == "BRUTE_FORCE"
assert alerts_300[0].severity == "MEDIUM"
assert "intrusión confirmada" not in alerts_300[0].message.lower()

# Caso 301s: el primer fallo queda fuera de [t-300, t]
events_301 = [
    AuthEvent(t0, "op_a", "192.0.2.10", "FAILURE"),
    AuthEvent(t0 + timedelta(seconds=120), "op_a", "192.0.2.10", "FAILURE"),
    AuthEvent(t0 + timedelta(seconds=301), "op_a", "192.0.2.10", "FAILURE"),
]
assert detect_alerts(events_301, threshold=3, window_seconds=300) == []
`,
        },
        {
          id: 'lw2_isolation_success_and_rearm',
          name: 'Separación (ip, user), éxito tras fallos y rearme por éxito',
          description: 'No mezcla usuarios/IPs; SUCCESS <= 300s emite HIGH y rearma episodio.',
          visible: true,
          assertionCode: `
from datetime import datetime, timedelta, timezone
from models import AuthEvent
from detector import detect_alerts

t0 = datetime(2026, 10, 1, 11, 0, 0, tzinfo=timezone.utc)
events = [
    # Pareja 1: 3 fallos + éxito a los 200s -> BRUTE_FORCE + SUCCESS_AFTER_FAILURES
    AuthEvent(t0, "u1", "203.0.113.1", "FAILURE"),
    AuthEvent(t0 + timedelta(seconds=10), "u1", "203.0.113.1", "FAILURE"),
    AuthEvent(t0 + timedelta(seconds=20), "u1", "203.0.113.1", "FAILURE"),
    AuthEvent(t0 + timedelta(seconds=25), "u1", "203.0.113.1", "FAILURE"),  # mismo episodio, sin duplicar
    AuthEvent(t0 + timedelta(seconds=220), "u1", "203.0.113.1", "SUCCESS"),

    # Misma IP pero distinto usuario (no debe alcanzar threshold)
    AuthEvent(t0 + timedelta(seconds=5), "u2", "203.0.113.1", "FAILURE"),
    AuthEvent(t0 + timedelta(seconds=15), "u2", "203.0.113.1", "FAILURE"),

    # Mismo usuario pero distinta IP (no debe alcanzar threshold)
    AuthEvent(t0 + timedelta(seconds=8), "u1", "203.0.113.2", "FAILURE"),

    # Segundo episodio para pareja 1 tras rearme por éxito
    AuthEvent(t0 + timedelta(seconds=400), "u1", "203.0.113.1", "FAILURE"),
    AuthEvent(t0 + timedelta(seconds=410), "u1", "203.0.113.1", "FAILURE"),
    AuthEvent(t0 + timedelta(seconds=420), "u1", "203.0.113.1", "FAILURE"),
]
alerts = detect_alerts(events, threshold=3, window_seconds=300)
assert [(a.alert_type, a.severity) for a in alerts] == [
    ("BRUTE_FORCE", "MEDIUM"),
    ("SUCCESS_AFTER_FAILURES", "HIGH"),
    ("BRUTE_FORCE", "MEDIUM"),
]
`,
        },
        {
          id: 'lw2_hidden_ties_rearm_and_validation',
          name: 'Empates temporales, rearme por ventana, lista vacía y validación',
          description: 'Prueba oculta de bordes críticos.',
          visible: false,
          assertionCode: `
from datetime import datetime, timedelta, timezone
from models import AuthEvent
from detector import detect_alerts

assert detect_alerts([]) == []

for bad_t, bad_w in [(1, 300), (True, 300), (3, 0), (3, -10), (3, False)]:
    try:
        detect_alerts([], threshold=bad_t, window_seconds=bad_w)
        raise AssertionError(f"Debió rechazar threshold={bad_t}, window={bad_w}")
    except ValueError:
        pass

t0 = datetime(2026, 10, 1, 12, 0, 0, tzinfo=timezone.utc)

# Empate temporal exacto: FAILURE seguido de SUCCESS al mismo segundo dispara ambas alertas
tie_events = [
    AuthEvent(t0, "tie_u", "192.0.2.50", "FAILURE"),
    AuthEvent(t0 + timedelta(seconds=10), "tie_u", "192.0.2.50", "FAILURE"),
    AuthEvent(t0 + timedelta(seconds=20), "tie_u", "192.0.2.50", "FAILURE"),
    AuthEvent(t0 + timedelta(seconds=20), "tie_u", "192.0.2.50", "SUCCESS"),
]
tie_alerts = detect_alerts(tie_events, threshold=3, window_seconds=300)
assert [a.alert_type for a in tie_alerts] == ["BRUTE_FORCE", "SUCCESS_AFTER_FAILURES"]

# Si SUCCESS ocurre ANTES de los 3 FAILURE con el mismo timestamp, el orden de entrada se respeta
tie_before = [
    AuthEvent(t0, "tie_u2", "192.0.2.51", "FAILURE"),
    AuthEvent(t0, "tie_u2", "192.0.2.51", "FAILURE"),
    AuthEvent(t0, "tie_u2", "192.0.2.51", "SUCCESS"),
    AuthEvent(t0, "tie_u2", "192.0.2.51", "FAILURE"),
]
assert detect_alerts(tie_before, threshold=3, window_seconds=300) == []

# Rearme por caída bajo umbral: [0, 10, 20] -> episodio 1; luego t=315 deja [20, 30? No, 20 y 315 -> len 1]
# Con [0, 10, 20, 30] -> en t=315 quedan [20, 30] (len 2 < 3 -> rearma) y al sumar 315 da [20, 30, 315] (episodio 2)
window_rearm_events = [
    AuthEvent(t0, "wr_u", "192.0.2.60", "FAILURE"),
    AuthEvent(t0 + timedelta(seconds=10), "wr_u", "192.0.2.60", "FAILURE"),
    AuthEvent(t0 + timedelta(seconds=20), "wr_u", "192.0.2.60", "FAILURE"),
    AuthEvent(t0 + timedelta(seconds=30), "wr_u", "192.0.2.60", "FAILURE"),
    AuthEvent(t0 + timedelta(seconds=315), "wr_u", "192.0.2.60", "FAILURE"),
]
wr_alerts = detect_alerts(window_rearm_events, threshold=3, window_seconds=300)
assert len(wr_alerts) == 2
assert wr_alerts[1].timestamp == t0 + timedelta(seconds=315)

# Éxito después de 301s desde último fallo NO dispara SUCCESS_AFTER_FAILURES pero sí rearma
late_success = [
    AuthEvent(t0, "ls_u", "192.0.2.70", "FAILURE"),
    AuthEvent(t0 + timedelta(seconds=10), "ls_u", "192.0.2.70", "FAILURE"),
    AuthEvent(t0 + timedelta(seconds=20), "ls_u", "192.0.2.70", "FAILURE"),
    AuthEvent(t0 + timedelta(seconds=321), "ls_u", "192.0.2.70", "SUCCESS"),
]
ls_alerts = detect_alerts(late_success, threshold=3, window_seconds=300)
assert [a.alert_type for a in ls_alerts] == ["BRUTE_FORCE"]
`,
        },
      ],
    },
    {
      stageIndex: 3,
      title: 'Reporte JSON Determinista e Integración CLI (report.py + main.py)',
      briefMarkdown:
        'Integra el pipeline completo en `report.py` y `main.py` sin acceso a red ni datos personales reales.\n\n1. En `report.py`, implementa:\n- `build_report(raw_text: str, threshold: int = 3, window_seconds: int = 300) -> dict`: devuelve un diccionario con `summary` (`valid_events`, `errors_count`, `alerts_count`, `high_severity_count`, `medium_severity_count`), `events` (ordenados por `timestamp`, `ip`, `user`, `status`), `errors` y `alerts` (ordenadas por `timestamp`, `ip`, `user`, `type`).\n- Todas las marcas de tiempo en el reporte deben serializarse en formato ISO-8601 UTC terminado en `"Z"`.\n- `format_report_json(report: dict) -> str`: serializa el diccionario en JSON determinista (`sort_keys=True`, `ensure_ascii=False`, `indent=2`).\n2. En `main.py`, expón `analyze_logs(raw_text: str, threshold: int = 3, window_seconds: int = 300) -> str`.\n3. La entrada vacía debe producir un reporte JSON válido con contadores en `0`.',
      objectives: [
        'Producir salidas JSON idénticas y deterministas independientemente del orden de llegada.',
        'Consolidar eventos válidos, errores numerados y alertas ordenadas por timestamp/ip/user/tipo.',
        'Manejar entradas vacías sin excepciones y sin dependencias de red.',
      ],
      starterFiles: [
        {
          path: 'models.py',
          language: 'python',
          readOnly: true,
          content: STAGE1_MODELS_SOLUTION,
        },
        {
          path: 'parser.py',
          language: 'python',
          readOnly: true,
          content: STAGE1_PARSER_SOLUTION,
        },
        {
          path: 'detector.py',
          language: 'python',
          readOnly: true,
          content: STAGE2_DETECTOR_SOLUTION,
        },
        {
          path: 'report.py',
          language: 'python',
          content: `import json
from datetime import timezone
from detector import detect_alerts
from parser import parse_lines


def build_report(raw_text: str, threshold: int = 3, window_seconds: int = 300) -> dict:
    # Construye el diccionario determinista con summary, events, errors y alerts
    raise NotImplementedError


def format_report_json(report: dict) -> str:
    # Serializa a JSON determinista con sort_keys=True
    raise NotImplementedError
`,
        },
        {
          path: 'main.py',
          language: 'python',
          content: `from report import build_report, format_report_json


def analyze_logs(raw_text: str, threshold: int = 3, window_seconds: int = 300) -> str:
    # Punto de entrada principal del pipeline LogWatch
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
          path: 'parser.py',
          language: 'python',
          readOnly: true,
          content: `# same`,
        },
        {
          path: 'detector.py',
          language: 'python',
          readOnly: true,
          content: `# same`,
        },
        {
          path: 'report.py',
          language: 'python',
          content: STAGE3_REPORT_SOLUTION,
        },
        {
          path: 'main.py',
          language: 'python',
          content: STAGE3_MAIN_SOLUTION,
        },
      ],
      hints: [
        'Formatea fechas UTC con `dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")`.',
        'Ordena `alerts` con la clave `(a.timestamp, a.ip, a.user, a.alert_type)` antes de mapearlas a diccionarios.',
        'Usa `json.dumps(report, ensure_ascii=False, indent=2, sort_keys=True)` en `format_report_json`.',
      ],
      testSuite: [
        {
          id: 'lw3_full_pipeline_and_determinism',
          name: 'Pipeline completo, conteos y orden determinista',
          description: 'Procesa eventos mixtos, errores numerados y alertas ordenadas por timestamp/ip/user/tipo.',
          visible: true,
          assertionCode: `
import json
from main import analyze_logs

raw_logs = """
{"timestamp": "2026-10-01T10:03:00Z", "user": "svc_deploy", "ip": "198.51.100.10", "status": "SUCCESS"}
{"timestamp": "2026-10-01T10:01:00Z", "user": "svc_deploy", "ip": "198.51.100.10", "status": "FAILURE"}
{linea rota
{"timestamp": "2026-10-01T10:02:00+00:00", "user": "svc_deploy", "ip": "198.51.100.10", "status": "FAILURE"}
{"timestamp": "2026-10-01T10:00:00Z", "user": "svc_deploy", "ip": "198.51.100.10", "status": "FAILURE"}
"""
out_json = analyze_logs(raw_logs)
data = json.loads(out_json)
assert data["summary"] == {
    "valid_events": 4,
    "errors_count": 1,
    "alerts_count": 2,
    "high_severity_count": 1,
    "medium_severity_count": 1,
}
assert data["errors"][0].startswith("Línea 4:")
assert [a["type"] for a in data["alerts"]] == ["BRUTE_FORCE", "SUCCESS_AFTER_FAILURES"]
assert all(a["timestamp"].endswith("Z") for a in data["alerts"])
assert "intrusión confirmada" not in out_json.lower()
`,
        },
        {
          id: 'lw3_empty_input',
          name: 'Entrada vacía válida y determinista',
          description: 'Entrada vacía devuelve JSON válido con todos los contadores en 0.',
          visible: true,
          assertionCode: `
import json
from main import analyze_logs

res = json.loads(analyze_logs("   \\n  "))
assert res == {
    "summary": {
        "valid_events": 0,
        "errors_count": 0,
        "alerts_count": 0,
        "high_severity_count": 0,
        "medium_severity_count": 0,
    },
    "events": [],
    "errors": [],
    "alerts": [],
}
`,
        },
        {
          id: 'lw3_hidden_tiebreak_order',
          name: 'Desempate determinista de alertas por timestamp, ip, user y tipo',
          description: 'Prueba oculta de ordenamiento global de reporte.',
          visible: false,
          assertionCode: `
import json
from main import analyze_logs

# Dos parejas alcanzan 3 fallos exactamente en 10:02:00Z
raw_a = """
{"timestamp": "2026-10-01T10:00:00Z", "user": "z_user", "ip": "192.0.2.2", "status": "FAILURE"}
{"timestamp": "2026-10-01T10:01:00Z", "user": "z_user", "ip": "192.0.2.2", "status": "FAILURE"}
{"timestamp": "2026-10-01T10:02:00Z", "user": "z_user", "ip": "192.0.2.2", "status": "FAILURE"}
{"timestamp": "2026-10-01T10:00:00Z", "user": "a_user", "ip": "192.0.2.1", "status": "FAILURE"}
{"timestamp": "2026-10-01T10:01:00Z", "user": "a_user", "ip": "192.0.2.1", "status": "FAILURE"}
{"timestamp": "2026-10-01T10:02:00Z", "user": "a_user", "ip": "192.0.2.1", "status": "FAILURE"}
"""
raw_b = "\\n".join(reversed(raw_a.strip().splitlines()))

out_a = analyze_logs(raw_a)
out_b = analyze_logs(raw_b)
assert out_a == out_b
parsed = json.loads(out_a)
assert [(a["ip"], a["user"]) for a in parsed["alerts"]] == [
    ("192.0.2.1", "a_user"),
    ("192.0.2.2", "z_user"),
]
`,
        },
      ],
    },
  ],
};
