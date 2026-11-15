export type Parameter = number | null;
export interface Protocol {
  id: string;
  parameters: Record<string, { type: "positive_integer" }>;
  signals: {
    id: string;
    width: number | string;
    channel?: string;
    producer_direction: "in" | "out";
    consumer_direction: "in" | "out";
  }[];
  role_labels?: { producer: string; consumer: string };
  behavior?: string;
  behavioral_checks: string[];
}
export interface Domain {
  id: string;
  clock: string;
  edge: "rising" | "falling";
  reset: {
    signal: string;
    polarity: "active_low" | "active_high";
    assertion: "synchronous" | "asynchronous";
    deassertion: "synchronous" | "asynchronous";
  };
}
export interface Component {
  id: string;
  label: string;
  intent?: string;
  open_questions?: string[];
  implementation:
    | { status: "unimplemented" }
    | {
        status: "rtl";
        module: string;
        files: string[];
        parameters: Record<string, number>;
        port_map: Record<string, string>;
      };
  clock_crossings?: {
    from: string;
    to: string;
    mechanism: "async_fifo";
    reset_policy: "coordinated";
  }[];
  interfaces: { id: string; protocol: string; role: "producer" | "consumer" }[];
}
export interface Instance {
  id: string;
  label?: string;
  component: string;
  clock_domain: string | null;
  interface_domains?: Record<string, string>;
  parent?: string;
  interface_parameters: Record<string, Record<string, Parameter>>;
}
export interface Endpoint {
  instance: string;
  interface: string;
}
export interface Connection {
  id: string;
  from: Endpoint;
  to: Endpoint;
}
export interface Boundary {
  id: string;
  label: string;
  members: string[];
  include_descendants: boolean;
}
export interface Spec {
  id: string;
  boundary: string;
  kind: "simulation" | "formal";
  status: "planned" | "bound";
  harness: string | null;
  intent: string;
  assumptions?: string[];
}
export interface Design {
  format: "rtl-canvas-design";
  version: 0 | 1 | 2;
  id: string;
  label?: string;
  protocols: Protocol[];
  clock_domains: Domain[];
  components: Component[];
  instances: Instance[];
  connections: Connection[];
  verification_boundaries: Boundary[];
  verification_specs: Spec[];
}
export interface View {
  format: "rtl-canvas-view";
  version: 0;
  design: string;
  id: string;
  nodes: { instance: string; x: number; y: number }[];
  visible_boundaries: string[];
}
export interface Project {
  design: Design;
  view: View;
}
export interface Revision {
  design: string;
  view: string;
}
export type Collection =
  | "protocols"
  | "clock_domains"
  | "components"
  | "instances"
  | "connections"
  | "verification_boundaries"
  | "verification_specs";
export type Entity =
  | Protocol
  | Domain
  | Component
  | Instance
  | Connection
  | Boundary
  | Spec;
export type Operation =
  | { op: "upgrade"; version: 1 | 2 }
  | { op: "put"; collection: Collection; value: Entity }
  | { op: "remove"; collection: Collection; id: string }
  | { op: "move"; instance: string; x: number; y: number }
  | { op: "show-boundaries"; ids: string[] };
export interface Proposal {
  format: "rtl-canvas-proposal";
  version: 0;
  id: string;
  author: string;
  title: string;
  rationale: string;
  base: Revision;
  operations: Operation[];
}
export interface Diagnostic {
  severity: "error" | "warning";
  code: string;
  path: string;
  message: string;
}
