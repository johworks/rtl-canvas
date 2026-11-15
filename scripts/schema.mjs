// Maintained schema source; regenerates the public JSON Schema contract.
import { writeFileSync } from "node:fs";
const str = { type: "string", minLength: 1 };
const id = { type: "string", pattern: "^[A-Za-z][A-Za-z0-9_-]*$" };
const en = (...values) => ({ enum: values });
const arr = (items, extra = {}) => ({ type: "array", items, ...extra });
const obj = (properties, optional = []) => ({
  type: "object",
  properties,
  required: Object.keys(properties).filter((k) => !optional.includes(k)),
  additionalProperties: false,
});
const ref = (name) => ({ $ref: `#/$defs/${name}` });
const defs = {
  protocol: obj(
    {
      id,
      parameters: {
        type: "object",
        propertyNames: id,
        additionalProperties: obj({ type: { const: "positive_integer" } }),
      },
      signals: arr(
        obj(
          {
            id,
            width: { anyOf: [{ type: "integer", minimum: 1 }, id] },
            channel: id,
            producer_direction: en("in", "out"),
            consumer_direction: en("in", "out"),
          },
          ["channel"],
        ),
      ),
      role_labels: obj({ producer: str, consumer: str }),
      behavior: str,
      behavioral_checks: arr(str),
    },
    ["behavior", "role_labels"],
  ),
  domain: obj({
    id,
    clock: id,
    edge: en("rising", "falling"),
    reset: obj({
      signal: id,
      polarity: en("active_low", "active_high"),
      assertion: en("synchronous", "asynchronous"),
      deassertion: en("synchronous", "asynchronous"),
    }),
  }),
  component: obj(
    {
      id,
      label: str,
      intent: str,
      open_questions: arr(str),
      implementation: {
        anyOf: [
          obj({ status: { const: "unimplemented" } }),
          obj({
            status: { const: "rtl" },
            module: id,
            files: arr(str, { minItems: 1, uniqueItems: true }),
            parameters: {
              type: "object",
              propertyNames: id,
              additionalProperties: { type: "integer" },
            },
            port_map: { type: "object", additionalProperties: id },
          }),
        ],
      },
      clock_crossings: arr(
        obj({
          from: id,
          to: id,
          mechanism: { const: "async_fifo" },
          reset_policy: { const: "coordinated" },
        }),
        { minItems: 1 },
      ),
      interfaces: arr(
        obj({ id, protocol: id, role: en("producer", "consumer") }),
      ),
    },
    ["clock_crossings", "intent", "open_questions"],
  ),
  instance: obj(
    {
      id,
      label: str,
      component: id,
      clock_domain: { anyOf: [id, { type: "null" }] },
      interface_domains: {
        type: "object",
        propertyNames: id,
        additionalProperties: id,
      },
      parent: id,
      interface_parameters: {
        type: "object",
        propertyNames: id,
        additionalProperties: {
          type: "object",
          propertyNames: id,
          additionalProperties: {
            anyOf: [{ type: "integer", minimum: 1 }, { type: "null" }],
          },
        },
      },
    },
    ["label", "parent", "interface_domains"],
  ),
  endpoint: obj({ instance: id, interface: id }),
  connection: obj({ id, from: ref("endpoint"), to: ref("endpoint") }),
  boundary: obj({
    id,
    label: str,
    members: arr(id, { uniqueItems: true }),
    include_descendants: { type: "boolean" },
  }),
  spec: obj(
    {
      id,
      boundary: id,
      kind: en("simulation", "formal"),
      status: en("planned", "bound"),
      harness: { anyOf: [{ type: "null" }, str] },
      intent: str,
      assumptions: arr(str),
    },
    ["assumptions"],
  ),
};
const collections = {
  protocols: "protocol",
  clock_domains: "domain",
  components: "component",
  instances: "instance",
  connections: "connection",
  verification_boundaries: "boundary",
  verification_specs: "spec",
};
const design = obj(
  {
    format: { const: "rtl-canvas-design" },
    version: en(0, 1, 2),
    id,
    label: str,
    ...Object.fromEntries(
      Object.entries(collections).map(([k, v]) => [k, arr(ref(v))]),
    ),
  },
  ["label"],
);
const view = obj({
  format: { const: "rtl-canvas-view" },
  version: { const: 0 },
  design: id,
  id,
  nodes: arr(
    obj({
      instance: id,
      x: { type: "number", minimum: -100000, maximum: 100000 },
      y: { type: "number", minimum: -100000, maximum: 100000 },
    }),
  ),
  visible_boundaries: arr(id, { uniqueItems: true }),
});
const operations = [
  obj({ op: { const: "upgrade" }, version: en(1, 2) }),
  ...Object.entries(collections).map(([k, v]) =>
    obj({ op: { const: "put" }, collection: { const: k }, value: ref(v) }),
  ),
  obj({
    op: { const: "remove" },
    collection: en(...Object.keys(collections)),
    id,
  }),
  obj({
    op: { const: "move" },
    instance: id,
    x: { type: "number", minimum: -100000, maximum: 100000 },
    y: { type: "number", minimum: -100000, maximum: 100000 },
  }),
  obj({
    op: { const: "show-boundaries" },
    ids: arr(id, { uniqueItems: true }),
  }),
];
const hash = { type: "string", pattern: "^[a-f0-9]{64}$" };
const proposal = obj({
  format: { const: "rtl-canvas-proposal" },
  version: { const: 0 },
  id,
  author: str,
  title: str,
  rationale: str,
  base: obj({ design: hash, view: hash }),
  operations: arr({ anyOf: operations }, { minItems: 1 }),
});
for (const [name, schema] of Object.entries({ design, view, proposal }))
  writeFileSync(
    `schemas/${name}.schema.json`,
    JSON.stringify(
      {
        $schema: "http://json-schema.org/draft-07/schema#",
        ...schema,
        $defs: defs,
      },
      null,
      2,
    ) + "\n",
  );
import { Ajv } from "ajv";
import standalone from "ajv/dist/standalone/index.js";
const ajv = new Ajv({ allErrors: true, strict: true, code: { source: true } });
for (const [name, schema] of Object.entries({ design, view, proposal }))
  ajv.addSchema({ ...schema, $defs: defs }, name);
writeFileSync(
  "src/validators.cjs",
  standalone(ajv, { design: "design", view: "view", proposal: "proposal" }),
);
