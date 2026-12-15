import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { env } from '../lib/env.js';

export interface WorkspaceFile {
  path: string;
  content: string;
  language: string;
  readOnly?: boolean;
}

export interface UnitTestSpec {
  id: string;
  name: string;
  description: string;
  visible: boolean;
  // SQL test fields
  expectedColumns?: string[];
  expectedRows?: unknown[][];
  minRows?: number;
  orderSensitive?: boolean;
  verifySql?: string;
  // Python / Java test code
  assertionCode?: string;
  expectedOutput?: string;
}

export interface SqlSchemaSpec {
  seedSql: string;
  tables: Array<{
    name: string;
    columns: Array<{ name: string; type: string; pk?: boolean; fk?: string }>;
  }>;
}

export interface TestCaseResult {
  id: string;
  name: string;
  description: string;
  visible: boolean;
  passed: boolean;
  expected?: string;
  actual?: string;
  error?: string;
}

export interface SqlTableResult {
  columns: string[];
  rows: unknown[][];
  rowCount: number;
}

export interface SandboxExecutionResult {
  status: 'PASSED' | 'FAILED' | 'ERROR';
  stdout: string;
  stderr: string;
  executionMs: number;
  tests: TestCaseResult[];
  testsPassed: number;
  testsTotal: number;
  sqlTables?: SqlTableResult[];
  sqlLiveTables?: Record<string, SqlTableResult>;
  sandboxEngine: 'docker' | 'local-isolated';
}

function runCommand(
  cmd: string,
  args: string[],
  cwd: string,
  timeoutMs: number,
  stdinData = ''
): Promise<{ code: number; stdout: string; stderr: string; timedOut: boolean }> {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, {
      cwd,
      stdio: ['pipe', 'pipe', 'pipe'],
      env: {
        PATH: process.env.PATH || '/usr/local/bin:/usr/bin:/bin',
        HOME: cwd,
        PYTHONDONTWRITEBYTECODE: '1',
        LANG: 'C.UTF-8',
      },
    });

    let stdout = '';
    let stderr = '';
    let finished = false;
    let timedOut = false;

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, timeoutMs);

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
      if (stdout.length > 100_000) {
        child.kill('SIGKILL');
      }
    });

    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
      if (stderr.length > 100_000) {
        child.kill('SIGKILL');
      }
    });

    child.on('error', (err) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      resolve({ code: -1, stdout, stderr: stderr + err.message, timedOut });
    });

    child.on('close', (code) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      resolve({ code: code ?? -1, stdout, stderr, timedOut });
    });

    child.stdin.on('error', () => {});
    child.stdin.end(stdinData);
  });
}

function sanitizeRelPath(rel: string): string {
  const clean = path.posix.normalize(rel).replace(/^(\.\.(\/|\\|$))+/, '');
  if (!clean || clean.startsWith('/') || clean.includes('..')) {
    throw new Error(`Invalid file path: ${rel}`);
  }
  return clean;
}

async function writeWorkspaceFiles(dir: string, files: WorkspaceFile[]): Promise<void> {
  for (const file of files) {
    const safePath = sanitizeRelPath(file.path);
    const fullPath = path.join(dir, safePath);
    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, file.content, 'utf8');
  }
}

async function runSqlSandbox(
  dir: string,
  files: WorkspaceFile[],
  tests: UnitTestSpec[],
  sqlSchema?: SqlSchemaSpec
): Promise<SandboxExecutionResult> {
  const started = Date.now();
  const queryFile = files.find((f) => f.path.endsWith('.sql')) || files[0];
  const userSql = queryFile?.content || '';

  const runnerScript = `
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';

const payload = JSON.parse(fs.readFileSync('payload.json', 'utf8'));
const db = new DatabaseSync(':memory:');

function toRows(stmt) {
  const cols = stmt.columns().map(c => c.name);
  const objs = stmt.all();
  const rows = objs.map(o => cols.map(c => o[c] === undefined ? null : o[c]));
  return { columns: cols, rows, rowCount: rows.length };
}

function execSqlStatements(sqlText) {
  // Split statements respecting single/double quotes and comments cleanly
  const statements = [];
  let cur = '';
  let inSingle = false;
  let inDouble = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = 0; i < sqlText.length; i++) {
    const ch = sqlText[i];
    const next = sqlText[i + 1];

    if (inLineComment) {
      cur += ch;
      if (ch === '\\n') inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      cur += ch;
      if (ch === '*' && next === '/') {
        cur += next;
        i++;
        inBlockComment = false;
      }
      continue;
    }
    if (!inSingle && !inDouble) {
      if (ch === '-' && next === '-') { inLineComment = true; cur += ch; continue; }
      if (ch === '/' && next === '*') { inBlockComment = true; cur += ch; continue; }
    }
    if (ch === "'" && !inDouble) {
      if (inSingle && next === "'") { cur += "''"; i++; continue; }
      inSingle = !inSingle;
      cur += ch;
      continue;
    }
    if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
      cur += ch;
      continue;
    }
    if (ch === ';' && !inSingle && !inDouble) {
      if (cur.trim()) statements.push(cur.trim());
      cur = '';
      continue;
    }
    cur += ch;
  }
  if (cur.trim()) statements.push(cur.trim());

  const results = [];
  for (const s of statements) {
    const stripped = s.replace(/^(\\s*--[^\\n]*\\n|\\s*\\/\\*[\\s\\S]*?\\*\\/\\s*)*/g, '').trim();
    if (!stripped) continue;
    const stmt = db.prepare(s);
    if (stmt.columns().length > 0) {
      results.push(toRows(stmt));
    } else {
      stmt.run();
    }
  }
  return results;
}

try {
  if (payload.seedSql) {
    db.exec(payload.seedSql);
  }

  let sqlTables = [];
  let userError = '';
  try {
    sqlTables = execSqlStatements(payload.userSql);
  } catch (err) {
    userError = err.message || String(err);
  }

  // Snapshot live tables for interactive inspector
  const liveTables = {};
  for (const tbl of payload.tableNames || []) {
    try {
      const st = db.prepare('SELECT * FROM "' + tbl.replace(/"/g, '""') + '" LIMIT 50');
      liveTables[tbl] = toRows(st);
    } catch {}
  }

  const lastResult = sqlTables.length ? sqlTables[sqlTables.length - 1] : { columns: [], rows: [], rowCount: 0 };
  const testResults = [];

  for (const t of payload.tests || []) {
    if (userError) {
      testResults.push({
        id: t.id,
        name: t.name,
        description: t.description,
        visible: t.visible,
        passed: false,
        error: userError
      });
      continue;
    }
    try {
      let target = lastResult;
      if (t.verifySql) {
        const vr = execSqlStatements(t.verifySql);
        target = vr.length ? vr[vr.length - 1] : { columns: [], rows: [], rowCount: 0 };
      }

      let passed = true;
      let errMsg = '';

      if (t.expectedColumns) {
        const gotCols = target.columns.map(c => String(c).toLowerCase());
        const expCols = t.expectedColumns.map(c => String(c).toLowerCase());
        if (JSON.stringify(gotCols) !== JSON.stringify(expCols)) {
          passed = false;
          errMsg = 'Columnas esperadas: [' + expCols.join(', ') + '] · Obtenidas: [' + gotCols.join(', ') + ']';
        }
      }

      if (passed && t.minRows !== undefined && target.rowCount < t.minRows) {
        passed = false;
        errMsg = 'Se esperaban al menos ' + t.minRows + ' filas, se obtuvieron ' + target.rowCount;
      }

      if (passed && t.expectedRows) {
        const norm = (rows) => rows.map(r => r.map(v => v === null ? null : typeof v === 'number' ? Math.round(v * 1000) / 1000 : String(v)));
        let gotRows = norm(target.rows);
        let expRows = norm(t.expectedRows);
        if (!t.orderSensitive) {
          gotRows = [...gotRows].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
          expRows = [...expRows].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
        }
        if (JSON.stringify(gotRows) !== JSON.stringify(expRows)) {
          passed = false;
          errMsg = 'Las filas devueltas no coinciden con el resultado esperado.';
        }
      }

      testResults.push({
        id: t.id,
        name: t.name,
        description: t.description,
        visible: t.visible,
        passed,
        expected: t.visible && t.expectedRows ? JSON.stringify(t.expectedRows) : undefined,
        actual: t.visible ? JSON.stringify(target.rows.slice(0, 15)) : undefined,
        error: errMsg || undefined
      });
    } catch (err) {
      testResults.push({
        id: t.id,
        name: t.name,
        description: t.description,
        visible: t.visible,
        passed: false,
        error: err.message || String(err)
      });
    }
  }

  console.log(JSON.stringify({ userError, sqlTables, liveTables, testResults }));
} finally {
  db.close();
}
`;

  await fs.writeFile(
    path.join(dir, 'payload.json'),
    JSON.stringify({
      seedSql: sqlSchema?.seedSql || '',
      tableNames: (sqlSchema?.tables || []).map((t) => t.name),
      userSql,
      tests,
    }),
    'utf8'
  );
  await fs.writeFile(path.join(dir, 'runner.mjs'), runnerScript, 'utf8');

  const res = await runCommand(process.execPath, ['--no-warnings', 'runner.mjs'], dir, env.sandboxTimeoutMs);
  const executionMs = Date.now() - started;

  if (res.timedOut) {
    return {
      status: 'ERROR',
      stdout: '',
      stderr: 'Tiempo de ejecución excedido en el sandbox SQL.',
      executionMs,
      tests: tests.map((t) => ({ ...t, passed: false, error: 'Timeout' })),
      testsPassed: 0,
      testsTotal: tests.length,
      sandboxEngine: 'local-isolated',
    };
  }

  try {
    const parsed = JSON.parse(res.stdout.trim());
    const testResults: TestCaseResult[] = parsed.testResults || [];
    const testsPassed = testResults.filter((t) => t.passed).length;
    const status = parsed.userError
      ? 'ERROR'
      : testsPassed === testResults.length
      ? 'PASSED'
      : 'FAILED';

    return {
      status,
      stdout: parsed.sqlTables?.length
        ? `${parsed.sqlTables[parsed.sqlTables.length - 1].rowCount} fila(s) devuelta(s).`
        : 'Consulta ejecutada sin filas de salida.',
      stderr: parsed.userError || res.stderr,
      executionMs,
      tests: testResults,
      testsPassed,
      testsTotal: testResults.length,
      sqlTables: parsed.sqlTables,
      sqlLiveTables: parsed.liveTables,
      sandboxEngine: 'local-isolated',
    };
  } catch {
    return {
      status: 'ERROR',
      stdout: res.stdout,
      stderr: res.stderr || 'Error interno al ejecutar SQL.',
      executionMs,
      tests: tests.map((t) => ({ ...t, passed: false, error: res.stderr || 'Execution error' })),
      testsPassed: 0,
      testsTotal: tests.length,
      sandboxEngine: 'local-isolated',
    };
  }
}

async function runPythonSandbox(
  dir: string,
  files: WorkspaceFile[],
  tests: UnitTestSpec[]
): Promise<SandboxExecutionResult> {
  const started = Date.now();
  await writeWorkspaceFiles(dir, files);

  const runnerPy = `
import json, io, sys, traceback, contextlib

with open('_cq_tests.json', 'r', encoding='utf-8') as f:
    tests = json.load(f)

results = []
user_stdout = io.StringIO()

# Optional smoke run of main.py if it exists
try:
    with open('main.py', 'r', encoding='utf-8') as mf:
        main_src = mf.read()
    with contextlib.redirect_stdout(user_stdout):
        exec(compile(main_src, 'main.py', 'exec'), {'__name__': '__main__'})
except FileNotFoundError:
    pass
except Exception:
    user_stdout.write('\\n' + traceback.format_exc())

for t in tests:
    buf = io.StringIO()
    ns = {}
    passed = True
    err_msg = ''
    try:
        with contextlib.redirect_stdout(buf):
            exec(compile(t['assertionCode'], f"test_{t['id']}.py", 'exec'), ns)
    except AssertionError as ae:
        passed = False
        err_msg = str(ae) or 'AssertionError: el resultado no cumple la condición esperada.'
    except Exception:
        passed = False
        err_msg = traceback.format_exc().strip().splitlines()[-1]
    results.append({
        'id': t['id'],
        'name': t['name'],
        'description': t['description'],
        'visible': t['visible'],
        'passed': passed,
        'actual': buf.getvalue().strip() if t['visible'] and buf.getvalue().strip() else None,
        'error': err_msg or None
    })

print(json.dumps({
    'stdout': user_stdout.getvalue()[:12000],
    'results': results
}))
`;

  await fs.writeFile(path.join(dir, '_cq_tests.json'), JSON.stringify(tests), 'utf8');
  await fs.writeFile(path.join(dir, '_cq_runner.py'), runnerPy, 'utf8');

  let sandboxEngine: 'docker' | 'local-isolated' = 'local-isolated';
  let res: { code: number; stdout: string; stderr: string; timedOut: boolean };

  if (env.sandboxMode === 'docker') {
    sandboxEngine = 'docker';
    res = await runCommand(
      'docker',
      [
        'run',
        '--rm',
        '--network',
        'none',
        '--memory',
        '128m',
        '--cpus',
        '0.5',
        '-v',
        `${dir}:/workspace:ro`,
        '-w',
        '/workspace',
        'python:3.12-alpine',
        'python3',
        '-B',
        '_cq_runner.py',
      ],
      dir,
      env.sandboxTimeoutMs
    );
  } else {
    res = await runCommand('python3', ['-B', '_cq_runner.py'], dir, env.sandboxTimeoutMs);
  }

  const executionMs = Date.now() - started;

  if (res.timedOut) {
    return {
      status: 'ERROR',
      stdout: '',
      stderr: 'Tiempo límite excedido (8s). Revisa posibles bucles infinitos.',
      executionMs,
      tests: tests.map((t) => ({ ...t, passed: false, error: 'Timeout' })),
      testsPassed: 0,
      testsTotal: tests.length,
      sandboxEngine,
    };
  }

  try {
    const parsed = JSON.parse(res.stdout.trim());
    const testResults: TestCaseResult[] = parsed.results || [];
    const testsPassed = testResults.filter((t) => t.passed).length;
    const status = testsPassed === testResults.length ? 'PASSED' : 'FAILED';
    return {
      status,
      stdout: parsed.stdout || '',
      stderr: res.stderr,
      executionMs,
      tests: testResults,
      testsPassed,
      testsTotal: testResults.length,
      sandboxEngine,
    };
  } catch {
    return {
      status: 'ERROR',
      stdout: res.stdout,
      stderr: res.stderr || 'Error al ejecutar Python.',
      executionMs,
      tests: tests.map((t) => ({ ...t, passed: false, error: res.stderr || 'Runtime error' })),
      testsPassed: 0,
      testsTotal: tests.length,
      sandboxEngine,
    };
  }
}

async function runJavaSandbox(
  dir: string,
  files: WorkspaceFile[],
  tests: UnitTestSpec[]
): Promise<SandboxExecutionResult> {
  const started = Date.now();
  await writeWorkspaceFiles(dir, files);

  const testCasesJava = tests
    .map(
      (t, idx) => `
    try {
      test_${idx}();
      results.add(jsonTest("${t.id}", ${JSON.stringify(t.name)}, ${JSON.stringify(t.description)}, ${t.visible}, true, null));
    } catch (Throwable ex) {
      String msg = ex.getMessage() != null ? ex.getMessage() : ex.getClass().getSimpleName();
      results.add(jsonTest("${t.id}", ${JSON.stringify(t.name)}, ${JSON.stringify(t.description)}, ${t.visible}, false, msg));
    }`
    )
    .join('\n');

  const testMethodsJava = tests
    .map(
      (t, idx) => `
  static void test_${idx}() throws Exception {
    ${t.assertionCode || ''}
  }`
    )
    .join('\n');

  const runnerJava = `
import java.util.*;

public class CodeQuestRunner {
  static void assertTrue(boolean cond, String msg) {
    if (!cond) throw new AssertionError(msg);
  }
  static void assertEquals(Object expected, Object actual, String msg) {
    if (!Objects.equals(expected, actual)) {
      throw new AssertionError(msg + " (esperado=" + expected + ", obtenido=" + actual + ")");
    }
  }
  static void assertEquals(double expected, double actual, double eps, String msg) {
    if (Math.abs(expected - actual) > eps) {
      throw new AssertionError(msg + " (esperado=" + expected + ", obtenido=" + actual + ")");
    }
  }
  static String esc(String s) {
    if (s == null) return "null";
    return "\\"" + s.replace("\\\\", "\\\\\\\\").replace("\\"", "\\\\\\"").replace("\\n", "\\\\n").replace("\\r", "") + "\\"";
  }
  static String jsonTest(String id, String name, String desc, boolean vis, boolean ok, String err) {
    return "{" +
      "\\"id\\":" + esc(id) + "," +
      "\\"name\\":" + esc(name) + "," +
      "\\"description\\":" + esc(desc) + "," +
      "\\"visible\\":" + vis + "," +
      "\\"passed\\":" + ok + "," +
      "\\"error\\":" + esc(err) +
    "}";
  }

  ${testMethodsJava}

  public static void main(String[] args) {
    List<String> results = new ArrayList<>();
    ${testCasesJava}
    System.out.println("__CQ_JSON_START__");
    System.out.println("[" + String.join(",", results) + "]");
    System.out.println("__CQ_JSON_END__");
  }
}
`;

  await fs.writeFile(path.join(dir, 'CodeQuestRunner.java'), runnerJava, 'utf8');

  // Collect all .java files
  const javaFiles = [...files.filter((f) => f.path.endsWith('.java')).map((f) => f.path), 'CodeQuestRunner.java'];

  const compileRes = await runCommand(
    'javac',
    ['-encoding', 'UTF-8', ...javaFiles],
    dir,
    env.sandboxTimeoutMs
  );

  if (compileRes.code !== 0) {
    const executionMs = Date.now() - started;
    const errOut = compileRes.stderr || compileRes.stdout || 'Error de compilación Java.';
    return {
      status: 'ERROR',
      stdout: '',
      stderr: errOut,
      executionMs,
      tests: tests.map((t) => ({ ...t, passed: false, error: 'Error de compilación' })),
      testsPassed: 0,
      testsTotal: tests.length,
      sandboxEngine: 'local-isolated',
    };
  }

  // Optional run of Main if present to capture user stdout
  let mainStdout = '';
  if (files.some((f) => f.path === 'Main.java')) {
    const mainRes = await runCommand('java', ['-Xmx64m', 'Main'], dir, 3000);
    mainStdout = mainRes.stdout + (mainRes.stderr ? `\n${mainRes.stderr}` : '');
  }

  const runRes = await runCommand('java', ['-Xmx64m', 'CodeQuestRunner'], dir, env.sandboxTimeoutMs);
  const executionMs = Date.now() - started;

  if (runRes.timedOut) {
    return {
      status: 'ERROR',
      stdout: mainStdout,
      stderr: 'Tiempo límite excedido ejecutando las pruebas Java.',
      executionMs,
      tests: tests.map((t) => ({ ...t, passed: false, error: 'Timeout' })),
      testsPassed: 0,
      testsTotal: tests.length,
      sandboxEngine: 'local-isolated',
    };
  }

  const match = runRes.stdout.match(/__CQ_JSON_START__\s*([\s\S]*?)\s*__CQ_JSON_END__/);
  if (!match) {
    return {
      status: 'ERROR',
      stdout: mainStdout || runRes.stdout,
      stderr: runRes.stderr || 'No se pudo leer la salida de las pruebas Java.',
      executionMs,
      tests: tests.map((t) => ({ ...t, passed: false, error: runRes.stderr || 'Runtime error' })),
      testsPassed: 0,
      testsTotal: tests.length,
      sandboxEngine: 'local-isolated',
    };
  }

  const testResults: TestCaseResult[] = JSON.parse(match[1]);
  const testsPassed = testResults.filter((t) => t.passed).length;
  const status = testsPassed === testResults.length ? 'PASSED' : 'FAILED';

  return {
    status,
    stdout: mainStdout.trim(),
    stderr: runRes.stderr,
    executionMs,
    tests: testResults,
    testsPassed,
    testsTotal: testResults.length,
    sandboxEngine: 'local-isolated',
  };
}

export async function executeInSandbox(params: {
  track: 'SQL' | 'PYTHON' | 'JAVA';
  files: WorkspaceFile[];
  tests: UnitTestSpec[];
  sqlSchema?: SqlSchemaSpec;
}): Promise<SandboxExecutionResult> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'codequest-sbx-'));
  try {
    if (params.track === 'SQL') {
      return await runSqlSandbox(dir, params.files, params.tests, params.sqlSchema);
    }
    if (params.track === 'PYTHON') {
      return await runPythonSandbox(dir, params.files, params.tests);
    }
    return await runJavaSandbox(dir, params.files, params.tests);
  } finally {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}
