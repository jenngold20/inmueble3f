interface EntradaCache<T> {
  valor: T;
  expiresAt: number;
}

/**
 * Caché LRU acotada en memoria con expiración por TTL.
 * Distingue ausencia (`undefined`) de valores cacheados explícitos (incluido `null`).
 */
export class CacheLRU<T> {
  private readonly entradas = new Map<string, EntradaCache<T>>();

  constructor(
    private readonly maxSize: number,
    private readonly ttlMs: number
  ) {}

  get(clave: string): T | undefined {
    const entrada = this.entradas.get(clave);
    if (!entrada) return undefined;

    if (Date.now() > entrada.expiresAt) {
      this.entradas.delete(clave);
      return undefined;
    }

    // Reinsertar para mantener orden LRU
    this.entradas.delete(clave);
    this.entradas.set(clave, entrada);
    return entrada.valor;
  }

  set(clave: string, valor: T): void {
    if (this.entradas.has(clave)) {
      this.entradas.delete(clave);
    } else if (this.entradas.size >= this.maxSize) {
      const masAntigua = this.entradas.keys().next().value;
      if (masAntigua !== undefined) {
        this.entradas.delete(masAntigua);
      }
    }

    this.entradas.set(clave, {
      valor,
      expiresAt: Date.now() + this.ttlMs,
    });
  }

  clear(): void {
    this.entradas.clear();
  }
}
