/** What you'd trade for waiting. Each weight turns one cost into seconds, so they can be added. */
export interface LocalCostWeights {
  /** How much one second of inference matters. 1 is plain seconds. */
  readonly time: number;
  /** Seconds per brief you'd give up to free a gigabyte of memory. */
  readonly memory: number;
  /** The share of a load each brief pays. 0.1: you load, run ten briefs, then switch. */
  readonly load: number;
}

/** Defaults to argue with: there are no right weights, only ones you can defend. */
export const DEFAULT_LOCAL_WEIGHTS: LocalCostWeights = { time: 1, memory: 0.5, load: 0.1 };

/**
 * What a brief costs to run locally: time, memory, and loading, as one score in weighted
 * seconds. Lower is cheaper. Null when a cost you care about wasn't measured: an unknown
 * load isn't a free one. Pure.
 */
export const localCost = (
  measured: {
    readonly secondsPerCase: number;
    /** The weights' size, standing in for memory. */
    readonly bytes: number | null;
    readonly loadMs: number | null;
  },
  weights: LocalCostWeights,
): number | null => {
  const { secondsPerCase, bytes, loadMs } = measured;
  if ((weights.memory && bytes === null) || (weights.load && loadMs === null)) return null;
  return (
    weights.time * secondsPerCase +
    weights.memory * ((bytes ?? 0) / 1e9) +
    weights.load * ((loadMs ?? 0) / 1000)
  );
};
