/** Keywords constrained decoding can't enforce one token at a time. */
const UNENFORCEABLE = ["pattern", "format"] as const;

/**
 * Lists what in a JSON Schema the constrained-decoding engine will reject, with where it
 * is: `$.properties.hook.pattern`. Check before sending, so the user gets a reason
 * instead of a failed generation. Pure; walks the whole schema.
 */
export const checkConstrainable = (jsonSchema: unknown, path = "$"): readonly string[] => {
  if (Array.isArray(jsonSchema))
    return jsonSchema.flatMap((item, i) => checkConstrainable(item, `${path}[${i}]`));
  if (typeof jsonSchema !== "object" || jsonSchema === null) return [];
  return Object.entries(jsonSchema).flatMap(([key, value]) => {
    const here = `${path}.${key}`;
    const found = UNENFORCEABLE.some((k) => k === key) && typeof value === "string";
    return [
      ...(found
        ? [`${here}: "${key}" can't be enforced while generating; validate it after.`]
        : []),
      ...checkConstrainable(value, here),
    ];
  });
};
