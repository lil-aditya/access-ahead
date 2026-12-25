// A small JSON Schema checker for the kit's tests: the keywords the kit's two schemas use
// ($ref to #/$defs, type, const, enum, oneOf, pattern, minimum, maximum, maxLength,
// required, properties, additionalProperties: false, items, prefixItems, minItems,
// maxItems), so the tests need no package.

/**
 * Check a value against a schema.
 *
 * :param schema: The schema, or a part of it.
 * :param value: The value.
 * :param root: The whole schema, for $ref.
 * :param at: Where the value is, for messages.
 * :return: The problems, as "at: what" strings; none when the value fits.
 */
export function validate(schema, value, root = schema, at = "$") {
  if (schema.$ref) {
    const name = schema.$ref.replace(/^#\/\$defs\//, "");
    if (!root.$defs?.[name]) {
      return [`${at}: unknown $ref ${schema.$ref}`];
    }
    return validate(root.$defs[name], value, root, at);
  }
  const errors = [];
  if ("const" in schema && value !== schema.const) {
    errors.push(`${at}: must be ${JSON.stringify(schema.const)}`);
  }
  if (schema.enum && !schema.enum.includes(value)) {
    errors.push(`${at}: must be one of ${schema.enum.join(", ")}`);
  }
  if (schema.oneOf) {
    const fits = schema.oneOf.filter(option => validate(option, value, root, at).length === 0).length;
    if (fits !== 1) {
      errors.push(`${at}: must fit exactly one of ${schema.oneOf.length} forms (fits ${fits})`);
    }
  }
  if (schema.type) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    const kind = value === null ? "null" : Array.isArray(value) ? "array" : typeof value;
    const ok = types.some(t => t === kind || (t === "integer" && Number.isInteger(value)) || (t === "number" && kind === "number" && Number.isFinite(value)));
    if (!ok) {
      return [...errors, `${at}: must be ${types.join(" or ")}`];
    }
  }
  if (typeof value === "string") {
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) {
      errors.push(`${at}: "${value}" does not match ${schema.pattern}`);
    }
    if (schema.maxLength !== undefined && value.length > schema.maxLength) {
      errors.push(`${at}: longer than ${schema.maxLength}`);
    }
  }
  if (typeof value === "number") {
    if (schema.minimum !== undefined && value < schema.minimum) {
      errors.push(`${at}: below ${schema.minimum}`);
    }
    if (schema.maximum !== undefined && value > schema.maximum) {
      errors.push(`${at}: above ${schema.maximum}`);
    }
  }
  if (value && typeof value === "object" && !Array.isArray(value)) {
    for (const key of schema.required || []) {
      if (!(key in value)) {
        errors.push(`${at}: ${key} is required`);
      }
    }
    for (const [key, sub] of Object.entries(value)) {
      if (schema.properties?.[key]) {
        errors.push(...validate(schema.properties[key], sub, root, `${at}.${key}`));
      } else if (schema.additionalProperties === false) {
        errors.push(`${at}: ${key} is not allowed`);
      }
    }
  }
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) {
      errors.push(`${at}: fewer than ${schema.minItems} items`);
    }
    if (schema.maxItems !== undefined && value.length > schema.maxItems) {
      errors.push(`${at}: more than ${schema.maxItems} items`);
    }
    const first = schema.prefixItems || [];
    first.forEach((sub, i) => {
      if (i < value.length) {
        errors.push(...validate(sub, value[i], root, `${at}[${i}]`));
      }
    });
    if (schema.items) {
      value.slice(first.length).forEach((item, i) => errors.push(...validate(schema.items, item, root, `${at}[${i + first.length}]`)));
    }
  }
  return errors;
}
