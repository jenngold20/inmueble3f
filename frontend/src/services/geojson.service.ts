import zonificacionRaw from '../../../data/geojson/zonificacion-2020.geojson?raw';
import buenAyreRaw from '../../../data/geojson/buen-ayre-uf12.geojson?raw';
import limiteRaw from '../../../data/geojson/limite-partido-3f.geojson?raw';
import localidadesRaw from '../../../data/geojson/localidades.geojson?raw';
import {
  LimiteFeatureCollectionSchema,
  LocalidadesFeatureCollectionSchema,
  ZonasFeatureCollectionSchema,
  type FeatureLimite,
  type FeatureLocalidad,
  type FeatureZona,
} from '../schemas/geojson.schema';

/* ==========================================================================
   CARGA MEMORIZADA DE CAPAS GEOJSON (CARD-GEO-08)
   Se parsean y validan una sola vez al importar el módulo: sin fetch,
   sin estados de carga y sin duplicar los archivos de /data/geojson.
   ========================================================================== */

export type CapasGeoJSON =
  | {
      ok: true;
      zonas: FeatureZona[];
      limite: FeatureLimite[];
      localidades: FeatureLocalidad[];
    }
  | { ok: false };

const parsearJson = (raw: string): unknown => JSON.parse(raw) as unknown;

function cargarCapas(): CapasGeoJSON {
  try {
    const zonificacion = ZonasFeatureCollectionSchema.safeParse(parsearJson(zonificacionRaw));
    const buenAyre = ZonasFeatureCollectionSchema.safeParse(parsearJson(buenAyreRaw));
    const limite = LimiteFeatureCollectionSchema.safeParse(parsearJson(limiteRaw));
    const localidades = LocalidadesFeatureCollectionSchema.safeParse(
      parsearJson(localidadesRaw)
    );

    if (!zonificacion.success || !buenAyre.success || !limite.success || !localidades.success) {
      return { ok: false };
    }

    return {
      ok: true,
      zonas: [...zonificacion.data.features, ...buenAyre.data.features],
      limite: limite.data.features,
      localidades: localidades.data.features,
    };
  } catch {
    return { ok: false };
  }
}

const CAPAS = cargarCapas();

/** Devuelve las capas ya validadas y memorizadas durante toda la sesión. */
export function obtenerCapas(): CapasGeoJSON {
  return CAPAS;
}
