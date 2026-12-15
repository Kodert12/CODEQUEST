import 'dotenv/config';
import { prisma } from './lib/prisma.js';
import {
  executeInSandbox,
  type SqlSchemaSpec,
  type UnitTestSpec,
  type WorkspaceFile,
} from './services/sandbox.js';

async function verifyAllStages() {
  const projects = await prisma.project.findMany({
    orderBy: [{ track: 'asc' }, { orderIndex: 'asc' }],
    include: { stages: { orderBy: { stageIndex: 'asc' } } },
  });

  let failures = 0;

  for (const project of projects) {
    for (const stage of project.stages) {
      const starter = stage.starterFiles as unknown as WorkspaceFile[];
      const rawSolution = stage.solutionFiles as unknown as WorkspaceFile[];
      const tests = stage.testSuite as unknown as UnitTestSpec[];
      const sqlSchema = (stage.sqlSchema as unknown as SqlSchemaSpec | null) || undefined;

      // Merge readOnly starter files when solutionFiles uses '# same'
      const solution = rawSolution.map((sol) => {
        if (sol.content.trim() === '# same' || sol.content.trim() === '// same') {
          const match = starter.find((s) => s.path === sol.path);
          return match || sol;
        }
        return sol;
      });

      const starterRes = await executeInSandbox({
        track: project.track,
        files: starter,
        tests,
        sqlSchema,
      });

      const solutionRes = await executeInSandbox({
        track: project.track,
        files: solution,
        tests,
        sqlSchema,
      });

      const starterFailedAsExpected = starterRes.status !== 'PASSED';
      const solutionPassed = solutionRes.status === 'PASSED';

      console.log(
        `[${project.track}] ${project.slug} #${stage.stageIndex} (${stage.title}) -> starter:${starterRes.status} (${starterRes.testsPassed}/${starterRes.testsTotal}), solution:${solutionRes.status} (${solutionRes.testsPassed}/${solutionRes.testsTotal}) [${solutionRes.executionMs}ms]`
      );

      if (!starterFailedAsExpected || !solutionPassed) {
        failures++;
        console.error('  FAILURE DETAILS:', {
          starterStatus: starterRes.status,
          solutionStatus: solutionRes.status,
          stderr: solutionRes.stderr,
          failedTests: solutionRes.tests.filter((t) => !t.passed),
        });
      }
    }
  }

  if (failures > 0) {
    throw new Error(`${failures} stage verification(s) failed!`);
  }
  console.log('ALL STAGES VERIFIED SUCCESSFULLY!');
}

verifyAllStages()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
