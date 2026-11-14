export type Parameter = number | null;
export interface Protocol {
  id: string;
  parameters: Record<string, { type: "positive_integer" }>;
  signals: {
    id: string;
    width: number | string;
    producer_direction: "in" | "out";
    consumer_direction: "in" | "out";
  }[];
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
  implementation: { status: "unimplemented" };
  interfaces: { id: string; protocol: string; role: "producer" | "consumer" }[];
}
export interface Instance {
  id: string;
  label?: string;
  component: string;
  clock_domain: string;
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
  status: "planned";
  harness: null;
  intent: string;
  assumptions?: string[];
}
export interface Design {
  format: "rtl-canvas-design";
  version: 0;
  id: string;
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
