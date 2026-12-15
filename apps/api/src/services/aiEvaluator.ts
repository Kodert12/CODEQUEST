import OpenAI from 'openai';
import { env } from '../lib/env.js';
import type { SandboxExecutionResult, WorkspaceFile } from './sandbox.js';
import {
  analyzeWorkspace,
  computeDeterministicRubric,
  type StaticDiagnostic,
} from './localAnalyzer.js';

export interface AiEvaluationResult {
  mode: 'openai' | 'heuristic-fallback';
  model: string;
  verdict: 'APPROVED' | 'ALTERNATIVE_VALID' | 'NEEDS_REVISION';
  score: number;
  summary: string;
  strengths: string[];
  improvements: string[];
  rootCause?: string;
  nextHint?: string;
  complexityNote?: string;
}

const client = env.openAiApiKey ? new OpenAI({ apiKey: env.openAiApiKey }) : null;

export async function evaluateWithAi(params: {
  track: 'SQL' | 'PYTHON' | 'JAVA';
  projectTitle: string;
  stageTitle: string;
  stageBrief: string;
  objectives: string[];
  hints?: string[];
  files: WorkspaceFile[];
  execution: SandboxExecutionResult;
}): Promise<AiEvaluationResult> {
  if (!client) {
    return buildHeuristicFallback(params);
  }

  const filesText = params.files
    .map((f) => `### Archivo: ${f.path} (${f.language})\n\`\`\`${f.language}\n${f.content.slice(0, 8000)}\n\`\`\``)
    .join('\n\n');

  const testsSummary = params.execution.tests
    .map(
      (t) =>
        `- [${t.passed ? 'PASS' : 'FAIL'}] (${t.visible ? 'Visible' : 'Oculto'}) ${t.name}: ${t.description}${
          t.error ? ` | Error: ${t.error}` : ''
        }`
    )
    .join('\n');

  const systemPrompt = `Eres un Staff Software Engineer y Mentor Técnico en CodeQuest Studio.
Tu trabajo es evaluar la solución multi-archivo de un estudiante en ${params.track} con rigor profesional, aceptando soluciones alternativas válidas si cumplen los objetivos de ingeniería, sin regalar respuestas literales cuando algo falla.

Responde SIEMPRE en español con un JSON válido con esta estructura exacta:
{
  "verdict": "APPROVED" | "ALTERNATIVE_VALID" | "NEEDS_REVISION",
  "score": number (0 a 100),
  "summary": string (máximo 2-3 oraciones directas y técnicas),
  "strengths": string[] (2-3 fortalezas concretas del código),
  "improvements": string[] (2-3 mejoras concretas de legibilidad, casos borde, complejidad o arquitectura),
  "rootCause": string | null (si fallaron tests o compilación, explica la causa raíz sin dar el código resuelto),
  "nextHint": string | null (pista accionable para el siguiente paso si NEEDS_REVISION),
  "complexityNote": string (comentario breve sobre eficiencia/complejidad o diseño)
}

Criterios:
- Si todos los unit tests pasaron: usa "APPROVED" (score 80-100 según calidad de diseño/claridad).
- Si algún test falló solo por una convención menor pero la solución resuelve correctamente el problema de fondo de forma equivalente y limpia: usa "ALTERNATIVE_VALID" (score 75-88) y explica por qué es válida.
- Si hay errores lógicos, casos borde rotos, bugs o errores de compilación/SQL: usa "NEEDS_REVISION" (score 0-69).`;

  const userPrompt = `Proyecto: ${params.projectTitle}
Etapa: ${params.stageTitle}
Enunciado: ${params.stageBrief}
Objetivos:
${params.objectives.map((o) => `- ${o}`).join('\n')}

Código del estudiante:
${filesText}

Resultado del Sandbox (${params.execution.testsPassed}/${params.execution.testsTotal} tests pasaron, estado ${params.execution.status}):
${testsSummary}
${params.execution.stderr ? `\nSTDERR:\n${params.execution.stderr.slice(0, 1500)}` : ''}
${params.execution.stdout ? `\nSTDOUT:\n${params.execution.stdout.slice(0, 1500)}` : ''}`;

  try {
    const completion = await client.chat.completions.create({
      model: env.openAiModel,
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    });

    const raw = completion.choices[0]?.message?.content;
    if (!raw) throw new Error('Respuesta vacía de OpenAI');
    const parsed = JSON.parse(raw);

    return {
      mode: 'openai',
      model: env.openAiModel,
      verdict: ['APPROVED', 'ALTERNATIVE_VALID', 'NEEDS_REVISION'].includes(parsed.verdict)
        ? parsed.verdict
        : params.execution.status === 'PASSED'
        ? 'APPROVED'
        : 'NEEDS_REVISION',
      score: Math.max(0, Math.min(100, Math.round(Number(parsed.score ?? (params.execution.status === 'PASSED' ? 88 : 45))))),
      summary: String(parsed.summary || 'Evaluación completada.'),
      strengths: Array.isArray(parsed.strengths) ? parsed.strengths.map(String).slice(0, 4) : [],
      improvements: Array.isArray(parsed.improvements) ? parsed.improvements.map(String).slice(0, 4) : [],
      rootCause: parsed.rootCause ? String(parsed.rootCause) : undefined,
      nextHint: parsed.nextHint ? String(parsed.nextHint) : undefined,
      complexityNote: parsed.complexityNote ? String(parsed.complexityNote) : undefined,
    };
  } catch (err) {
    console.warn('[AI Evaluator] Fallback triggered:', err instanceof Error ? err.message : err);
    return buildHeuristicFallback(params);
  }
}

function buildHeuristicFallback(params: {
  track: 'SQL' | 'PYTHON' | 'JAVA';
  projectTitle: string;
  stageTitle: string;
  stageBrief: string;
  objectives: string[];
  hints?: string[];
  files: WorkspaceFile[];
  execution: SandboxExecutionResult;
}): AiEvaluationResult {
  const { execution, files, track, stageBrief, objectives, hints } = params;
  const allPassed = execution.status === 'PASSED';
  const analysis = analyzeWorkspace({
    track,
    files,
    stageBrief,
    objectives,
  });
  const rubric = computeDeterministicRubric({ execution, analysis });
  const firstFailed = execution.tests.find((t) => !t.passed);
  const firstVisibleFailed = execution.tests.find((t) => !t.passed && t.visible);
  const hiddenFailures = execution.tests.filter((t) => !t.passed && !t.visible).length;

  const rubricLine = `Rúbrica local — Corrección: ${rubric.correctness} | Robustez: ${rubric.robustness} | Legibilidad: ${rubric.readability} | Eficiencia: ${rubric.efficiency} · Sandbox: ${execution.executionMs} ms.`;

  const sortedDiags = [...analysis.diagnostics].sort((a, b) => {
    const order = { high: 0, medium: 1, low: 2 };
    return order[a.severity] - order[b.severity];
  });

  if (allPassed) {
    const strengths: string[] = [
      `Superaste el 100 % de los tests (${execution.testsPassed}/${execution.testsTotal}, visibles y ocultos) en ${execution.executionMs} ms.`,
      ...analysis.strengths.slice(0, 2),
    ];
    if (strengths.length < 2) {
      strengths.push(
        `Implementación limpia distribuida en ${analysis.editableFileCount} archivo(s) editable(s) (${analysis.totalLines} líneas).`
      );
    }

    const improvements: string[] = sortedDiags
      .slice(0, 3)
      .map((d) => `${d.message} ${d.suggestion}`);

    if (improvements.length === 0) {
      improvements.push(
        track === 'SQL'
          ? 'No se detectaron antipatrones estáticos en tu consulta; como siguiente paso, verifica el plan de ejecución (`EXPLAIN QUERY PLAN`) si la tabla creciera a millones de filas.'
          : 'Sin antipatrones estáticos detectados; asegúrate de mantener invariantes y casos límite documentados ante futuras extensiones.'
      );
    }

    const diagNote =
      sortedDiags.length > 0
        ? ` Se detectaron ${sortedDiags.length} oportunidad(es) de mejora de calidad/eficiencia.`
        : ' Sin observaciones críticas en el análisis estático.';

    return {
      mode: 'heuristic-fallback',
      model: 'local-static-analyzer',
      verdict: 'APPROVED',
      score: rubric.overall,
      summary: `Solución aprobada: ${execution.testsPassed}/${execution.testsTotal} unit tests superados (${rubric.overall}/100).${diagNote}`,
      strengths: strengths.slice(0, 4),
      improvements: improvements.slice(0, 4),
      complexityNote: rubricLine,
    };
  }

  const strengths: string[] = [];
  if (execution.testsPassed > 0) {
    strengths.push(
      `Ya superas ${execution.testsPassed} de ${execution.testsTotal} pruebas automáticas.`
    );
  }
  strengths.push(...analysis.strengths.slice(0, 2));
  if (strengths.length === 0) {
    strengths.push(
      files.some((f) => f.content.trim().length > 20)
        ? `Base de código presente en ${analysis.editableFileCount} archivo(s) editable(s).`
        : 'Entorno listo para comenzar la implementación.'
    );
  }

  const improvements: string[] = sortedDiags
    .slice(0, 3)
    .map((d) => `${d.message} ${d.suggestion}`);

  if (hiddenFailures > 0 && improvements.length < 3) {
    improvements.push(
      `Fallaron ${hiddenFailures} prueba(s) oculta(s): revisa entradas vacías, empates de ordenamiento, límites exactos y manejo de nulos/excepciones.`
    );
  }
  if (improvements.length === 0) {
    improvements.push(
      'Contrasta el valor devuelto con el contrato del enunciado en la pestaña de Unit Tests.',
      'Verifica casos borde (colecciones vacías, límites exactos y tipos de datos esperados).'
    );
  }

  const highDiag = sortedDiags.find((d) => d.severity === 'high');
  const rootCause = execution.stderr
    ? execution.stderr.split('\n').filter(Boolean).slice(0, 3).join(' | ')
    : firstVisibleFailed?.error
    ? firstVisibleFailed.error
    : highDiag
    ? highDiag.message
    : firstFailed && !firstFailed.visible
    ? 'Tu implementación no superó una prueba oculta de casos borde o invariantes.'
    : 'Diferencia entre la salida esperada y la producida por el código.';

  const nextHint = highDiag
    ? highDiag.suggestion
    : firstVisibleFailed
    ? `Aísla primero el test "${firstVisibleFailed.name}": ${firstVisibleFailed.description}`
    : hints && hints.length > 0
    ? hints[0]
    : 'Revisa los tipos de retorno, el orden determinista y las validaciones de entrada.';

  return {
    mode: 'heuristic-fallback',
    model: 'local-static-analyzer',
    verdict: 'NEEDS_REVISION',
    score: rubric.overall,
    summary:
      execution.status === 'ERROR'
        ? `Error de compilación o ejecución antes de completar las pruebas (${rubric.overall}/100). Revisa la causa raíz y las alertas estáticas.`
        : `Pasaron ${execution.testsPassed} de ${execution.testsTotal} unit tests (${rubric.overall}/100). Ajusta la lógica en los casos fallidos y corrige las observaciones detectadas.`,
    strengths: strengths.slice(0, 4),
    improvements: improvements.slice(0, 4),
    rootCause,
    nextHint,
    complexityNote: rubricLine,
  };
}

export interface MentorExecutionTest {
  name: string;
  description?: string;
  visible?: boolean;
  passed: boolean;
  error?: string;
}

export interface MentorLatestExecution {
  status?: string;
  stdout?: string;
  stderr?: string;
  testsPassed?: number;
  testsTotal?: number;
  tests?: MentorExecutionTest[];
}

export interface AiMentorResult {
  mode: 'openai' | 'heuristic-fallback';
  model: string;
  reply: string;
}

export async function askMentorWithAi(params: {
  track: 'SQL' | 'PYTHON' | 'JAVA';
  projectTitle: string;
  stageTitle: string;
  stageBrief: string;
  objectives: string[];
  hints?: string[];
  files: WorkspaceFile[];
  question: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  latestExecution?: MentorLatestExecution;
}): Promise<AiMentorResult> {
  if (!client) {
    return buildMentorHeuristicFallback(params);
  }

  const filesText = params.files
    .map((f) => `### Archivo: ${f.path} (${f.language})\n\`\`\`${f.language}\n${f.content.slice(0, 6000)}\n\`\`\``)
    .join('\n\n');

  const exec = params.latestExecution;
  const testsList = Array.isArray(exec?.tests) ? exec.tests : [];
  const testsSummary = testsList.length
    ? testsList
        .map((t) => {
          const desc = t.visible === false ? 'Caso de prueba oculto' : t.description || '';
          const err = t.visible === false && !t.passed ? 'Fallo en caso oculto' : t.error || '';
          return `- [${t.passed ? 'PASS' : 'FAIL'}] ${t.name}${desc ? `: ${desc}` : ''}${err ? ` | Error: ${err}` : ''}`;
        })
        .join('\n')
    : 'Sin resultados de tests recientes.';

  const executionSection = exec
    ? `Última ejecución en sandbox:
- Estado: ${exec.status || 'DESCONOCIDO'} (${exec.testsPassed ?? 0}/${exec.testsTotal ?? testsList.length} tests pasaron)
- Tests:
${testsSummary}
${exec.stderr ? `- STDERR:\n${exec.stderr.slice(0, 1500)}` : ''}
${exec.stdout ? `- STDOUT:\n${exec.stdout.slice(0, 1000)}` : ''}`
    : 'El estudiante aún no ha ejecutado pruebas en el sandbox en esta sesión.';

  const systemPrompt = `Eres un Senior Staff Engineer y Mentor Socrático en CodeQuest Studio (track ${params.track}).
Tu objetivo es ayudar al estudiante a razonar y desbloquearse sobre su código actual con rigor técnico y concisión.

Reglas estrictas:
1. Responde SIEMPRE en español, de forma clara, concisa y directa (máximo ~180-220 palabras salvo que la duda requiera un desglose corto).
2. Lee cuidadosamente todos los archivos del workspace y la última salida del sandbox (stderr, stdout y tests fallidos) antes de responder.
3. NUNCA entregues la solución completa ni reescribas el archivo/consulta final lista para copiar y pegar.
4. Guía mediante razonamiento socrático: señala el archivo, línea o concepto exacto a revisar, explica el porqué técnico y, si ayuda, muestra un micro-ejemplo conceptual distinto al ejercicio.
5. Si el estudiante pregunta por un error concreto, diagnostica la causa raíz y propón el siguiente paso verificable.

Contexto del reto:
- Proyecto: ${params.projectTitle}
- Etapa: ${params.stageTitle}
- Enunciado: ${params.stageBrief.slice(0, 1800)}
- Objetivos:
${params.objectives.map((o) => `  - ${o}`).join('\n')}

Workspace actual del estudiante:
${filesText}

${executionSection}`;

  const recentHistory = params.history
    .slice(-8)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }));

  try {
    const completion = await client.chat.completions.create({
      model: env.openAiModel,
      temperature: 0.3,
      max_tokens: 550,
      messages: [
        { role: 'system', content: systemPrompt },
        ...recentHistory,
        { role: 'user', content: params.question },
      ],
    });

    const reply = completion.choices[0]?.message?.content?.trim();
    if (!reply) throw new Error('Respuesta vacía de OpenAI');

    return {
      mode: 'openai',
      model: env.openAiModel,
      reply,
    };
  } catch (err) {
    console.warn('[AI Mentor] Fallback triggered:', err instanceof Error ? err.message : err);
    return buildMentorHeuristicFallback(params);
  }
}

function formatDiagnosticBullet(d: StaticDiagnostic): string {
  return `- **${d.file}**: ${d.message} ${d.suggestion}`;
}

function buildMentorHeuristicFallback(params: {
  track: 'SQL' | 'PYTHON' | 'JAVA';
  stageTitle: string;
  stageBrief: string;
  objectives: string[];
  hints?: string[];
  files: WorkspaceFile[];
  question: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  latestExecution?: MentorLatestExecution;
}): AiMentorResult {
  const { track, files, question, latestExecution, objectives, hints = [], history, stageBrief } = params;
  const qLower = question.toLowerCase();
  const stderr = (latestExecution?.stderr || '').trim();
  const failedTests = (latestExecution?.tests || []).filter((t) => !t.passed);
  const editableFiles = files.filter((f) => !f.readOnly);
  const primaryFile = editableFiles[0] || files[0];

  const analysis = analyzeWorkspace({
    track,
    files,
    stageBrief,
    objectives,
  });

  const sortedDiags = [...analysis.diagnostics].sort((a, b) => {
    const order = { high: 0, medium: 1, low: 2 };
    return order[a.severity] - order[b.severity];
  });

  const parts: string[] = [];

  // 1. Diagnose runtime/compilation errors if present
  if (stderr) {
    const firstErrorLines = stderr.split('\n').filter(Boolean).slice(0, 3).join(' | ');
    parts.push(`En tu última ejecución aparece este error en \`stderr\`:\n> ${firstErrorLines}`);

    if (/syntax|SyntaxError|parse|near "/i.test(stderr)) {
      parts.push(
        track === 'SQL'
          ? 'Revisa la sintaxis cerca del token reportado: comas sobrantes, alias sin declarar u orden de cláusulas (`SELECT -> FROM -> JOIN -> WHERE -> GROUP BY -> HAVING -> ORDER BY`).'
          : 'Hay un error de sintaxis o cierre de bloques/paréntesis antes o en la línea reportada. Verifica indentación, tipos, llaves o punto y coma.'
      );
    } else if (/NullPointerException|NoneType|AttributeError|KeyError|IndexError/i.test(stderr)) {
      parts.push(
        'Estás desreferenciando un valor nulo/vacío o accediendo a una clave/índice inexistente. ¿Qué debería devolver tu función cuando la entrada está vacía o falta un campo?'
      );
    } else if (/ValueError|IllegalArgumentException|IllegalStateException/i.test(stderr)) {
      parts.push(
        'Se lanzó una excepción de validación. Contrasta qué entradas deberían aceptarse frente a cuáles deben rechazarse explícitamente según el contrato.'
      );
    } else if (/AssertionError|expected|actual/i.test(stderr)) {
      parts.push(
        'El código ejecuta sin fallos fatales, pero el resultado difiere del contrato esperado. Revisa formato, precisión numérica, orden determinista y casos límite.'
      );
    }
  }

  // 2. Surface failing test context
  if (failedTests.length > 0) {
    const firstVisible = failedTests.find((t) => t.visible !== false);
    const failedNames = failedTests.slice(0, 3).map((t) => `\`${t.name}\``).join(', ');
    if (firstVisible) {
      parts.push(
        `Actualmente fallan ${failedTests.length} prueba(s): ${failedNames}. Empieza aislando \`${firstVisible.name}\`${
          firstVisible.description ? ` (${firstVisible.description})` : ''
        }${firstVisible.error ? ` — detalle: \`${firstVisible.error}\`` : ''}.`
      );
    } else {
      parts.push(
        `Todas las pruebas visibles están pasando o ya fueron verificadas, pero fallan ${failedTests.length} prueba(s) oculta(s). Enfócate en casos borde: entradas vacías, empates, límites exactos y validación de datos inválidos.`
      );
    }
  } else if (latestExecution?.status === 'PASSED') {
    parts.push(
      `Todas las pruebas recientes pasaron (${latestExecution.testsPassed ?? 0}/${latestExecution.testsTotal ?? 0}). Podemos enfocarnos en robustez, legibilidad o complejidad.`
    );
  }

  // 3. Intent-based guidance with static diagnostics & progressive hints
  const wantsHint = /\b(pista|hint|ayuda|bloquead|atorad|no s[eé]|orienta)\b/i.test(qLower);
  const wantsOptimization = /\b(complej|optim|rendim|big\s*o|refactor|mejor|revis|calidad|review)\b/i.test(qLower);
  const wantsStart = /\b(empiez|inicio|comienz|c[oó]mo|no entiendo|paso|por d[oó]nde)\b/i.test(qLower);

  if (wantsHint && hints.length > 0) {
    const userTurns = history.filter((m) => m.role === 'user').length;
    const hintIdx = Math.min(userTurns, hints.length - 1);
    parts.push(`**Pista progresiva (${hintIdx + 1}/${hints.length}) para "${params.stageTitle}":**\n${hints[hintIdx]}`);
  }

  if (wantsOptimization) {
    if (sortedDiags.length > 0) {
      parts.push(
        `Hallazgos del analizador estático en tu workspace:\n${sortedDiags
          .slice(0, 3)
          .map(formatDiagnosticBullet)
          .join('\n')}`
      );
    } else {
      parts.push(
        track === 'SQL'
          ? 'Tu consulta no presenta antipatrones estáticos obvios. Pregúntate si filtras lo antes posible en `WHERE` y si cada `JOIN` mantiene la cardinalidad esperada sin multiplicar filas.'
          : 'Tu código no muestra antipatrones evidentes. Revisa la complejidad temporal sobre el tamaño de entrada `N` y confirma que las estructuras de datos eviten búsquedas lineales repetidas.'
      );
    }
  } else if (wantsStart) {
    const objList = objectives.slice(0, 2).map((o, i) => `${i + 1}. ${o}`).join('\n');
    parts.push(
      `Para arrancar en \`${primaryFile?.path || 'tu archivo principal'}\`, divide el problema según los objetivos de la etapa:\n${
        objList || '- Implementa primero el flujo feliz con un caso mínimo y luego cubre los casos borde.'
      }`
    );
    if (hints.length > 0 && !wantsHint) {
      parts.push(`Pista inicial: ${hints[0]}`);
    }
  } else if (sortedDiags.length > 0) {
    parts.push(
      `Observaciones detectadas al inspeccionar tu código actual:\n${sortedDiags
        .slice(0, 2)
        .map(formatDiagnosticBullet)
        .join('\n')}`
    );
  } else if (parts.length === 0) {
    parts.push(
      `Revisé tus ${analysis.editableFileCount} archivo(s) editable(s) (empezando por \`${primaryFile?.path || 'workspace'}\`) para "${params.stageTitle}".`
    );
    if (hints.length > 0) {
      parts.push(`Pista de enfoque: ${hints[0]}`);
    }
  }

  // 4. Close with a concrete Socratic question
  const socraticPrompt =
    sortedDiags[0]
      ? `Pregunta guía: si corriges el punto señalado en \`${sortedDiags[0].file}\`, ¿qué caso de prueba concreto debería cambiar de resultado primero?`
      : failedTests.length > 0
      ? 'Pregunta guía: ¿qué entrada mínima reproduce el fallo y qué valor produce tu código paso a paso para esa entrada?'
      : 'Pregunta guía: ¿qué caso borde del enunciado aún no has probado manualmente contra tu implementación?';

  parts.push(socraticPrompt);

  return {
    mode: 'heuristic-fallback',
    model: 'local-socratic-analyzer',
    reply: parts.join('\n\n'),
  };
}

