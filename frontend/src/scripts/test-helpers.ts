/**
 * Utilidades compartidas para suites de prueba offline en `frontend/src/scripts/`.
 * Centraliza el conteo de casos, el formateo de resultados y el exit code.
 */
export class TestRunner {
  private total = 0;
  private passed = 0;

  constructor(public readonly nombre: string) {}

  assert(condicion: boolean, nombreTest: string, detalle?: string): boolean {
    this.total++;
    if (condicion) {
      this.passed++;
      console.log(`  ✅ [PASS] ${nombreTest}`);
      if (detalle) {
        console.log(`     └─ ${detalle}`);
      }
      return true;
    }

    console.error(`  ❌ [FAIL] ${nombreTest}`);
    if (detalle) {
      console.error(`     └─ DETALLE: ${detalle}`);
    }
    process.exitCode = 1;
    return false;
  }

  imprimirResumen(): void {
    console.log('\n========================================================');
    console.log(`🎉 RESUMEN [${this.nombre}]: ${this.passed}/${this.total} EXITOSAS`);
    console.log('========================================================\n');
    if (this.passed !== this.total) {
      process.exit(1);
    }
  }
}
