import type { StructureFamily, TentConfiguration } from "./schema";

/** Venue ground types (venues.ground_type) as they read after "sobre …"; "otro" is left out. */
const GROUND_LABELS: Record<string, string> = {
  cesped: "césped",
  tierra: "tierra",
  asfalto: "asfalto",
  hormigon: "hormigón",
  adoquin: "adoquines",
  arena: "arena",
  grava: "grava",
};

const fmt = (n: number) => String(Math.round(n * 100) / 100).replace(".", ",");

const joinEs = (parts: string[]) => (parts.length <= 1 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} y ${parts.at(-1)}`);

function roofText(config: TentConfiguration): string {
  const roofs = new Set(config.bays.map((b) => b.roof));
  if (roofs.size === 1 && roofs.has("ninguno")) return "sin techo";
  if (roofs.size === 1 && roofs.has("transparente")) return "techo transparente";
  if (roofs.has("transparente")) return "techo blanco y transparente";
  return "techo";
}

/** How the tent is closed: "solo techo", "con lonas laterales y frontales", "con lonas laterales de ventana inglesa"… */
function enclosureText(config: TentConfiguration, jaima: boolean): string {
  const sides = config.bays.flatMap((b) => [b.left, b.right]);
  const fronts = [config.fronts.start, config.fronts.end];
  // a jaima is square: its two "fronts" are walls just like the sides
  const walls = jaima ? [...sides, ...fronts.map((f) => (f.type === "completo" ? f.material : "abierto"))] : sides;
  const closedFronts = jaima ? [] : fronts.filter((f) => f.type === "completo");
  const closedWalls = walls.filter((w) => w !== "abierto");
  const roof = roofText(config);

  if (closedWalls.length === 0 && closedFronts.length === 0) return roof === "sin techo" ? "sin techo ni lonas" : `solo ${roof}`;

  const where: string[] = [];
  if (closedWalls.length) where.push(closedWalls.length < walls.length ? "laterales parciales" : "laterales");
  if (closedFronts.length) where.push(closedFronts.length === 1 ? "frontal" : "frontales");

  const used = new Set<string>([...closedWalls.filter((w) => w !== "puerta"), ...closedFronts.map((f) => f.material)]);
  const kinds = (
    [
      ["blanco", "blancas"],
      ["transparente", "transparentes"],
      ["ventana", "de ventana inglesa"],
    ] as const
  )
    .filter(([k]) => used.has(k))
    .map(([, label]) => label);
  // plain white canvas is the default and goes unsaid
  const material = kinds.length === 0 || (kinds.length === 1 && kinds[0] === "blancas") ? "" : kinds.length === 1 ? ` ${kinds[0]}` : ` (${joinEs(kinds)})`;

  const doors = walls.filter((w) => w === "puerta").length;
  const doorText = doors === 1 ? ", con puerta" : doors > 1 ? `, con ${doors} puertas` : "";
  const roofPrefix = roof === "techo" ? "" : `${roof}, `;
  return `${roofPrefix}con lonas ${joinEs(where)}${material}${doorText}`;
}

/**
 * Client-facing one-line description of a configured tent, for quotes:
 * "CARPA 15 × 20 M ANCLADA SOBRE CÉSPED, CON LONAS LATERALES Y FRONTALES".
 * Type, size, anchoring or ballast, ground and canvas; no parts list.
 */
export function tentDescription(input: {
  family: Pick<StructureFamily, "roofShape" | "width" | "moduleLength">;
  config: Pick<TentConfiguration, "modules" | "anchoring" | "bays" | "fronts">;
  groundType?: string | null;
}): string {
  const { family, config } = input;
  const jaima = family.roofShape === "jaima";
  const length = jaima ? family.moduleLength : config.modules * family.moduleLength;
  const anchoring = config.anchoring === "pesos" ? "contrapesada" : "anclada";
  const ground = input.groundType ? GROUND_LABELS[input.groundType] : undefined;
  const head = `${jaima ? "Jaima" : "Carpa"} ${fmt(family.width)} × ${fmt(length)} m ${anchoring}${ground ? ` sobre ${ground}` : ""}`;
  return `${head}, ${enclosureText(config as TentConfiguration, jaima)}`.toLocaleUpperCase("es-ES");
}
