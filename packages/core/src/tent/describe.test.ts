import { describe, expect, it } from "vitest";
import { tentDescription } from "./describe";
import type { TentConfiguration } from "./schema";

const carpa = { roofShape: "dos_aguas" as const, width: 15, moduleLength: 5 };
const jaima = { roofShape: "jaima" as const, width: 5, moduleLength: 5 };
const bays = (n: number, left: string, right = left, roof = "blanco") => Array.from({ length: n }, () => ({ roof, left, right })) as TentConfiguration["bays"];
const fronts = (type: string, material = "blanco") => ({ start: { type, material }, end: { type, material } }) as TentConfiguration["fronts"];

describe("tentDescription", () => {
  it("roof only", () => {
    expect(tentDescription({ family: carpa, config: { modules: 10, anchoring: "anclaje", bays: bays(10, "abierto"), fronts: fronts("sin_pico") }, groundType: "cesped" })).toBe("CARPA 15 × 50 M ANCLADA SOBRE CÉSPED, SOLO TECHO");
  });
  it("side walls only", () => {
    expect(tentDescription({ family: carpa, config: { modules: 10, anchoring: "anclaje", bays: bays(10, "blanco"), fronts: fronts("abierto") }, groundType: "cesped" })).toBe("CARPA 15 × 50 M ANCLADA SOBRE CÉSPED, CON LONAS LATERALES");
  });
  it("fully closed tent", () => {
    expect(tentDescription({ family: carpa, config: { modules: 4, anchoring: "anclaje", bays: bays(4, "blanco"), fronts: fronts("completo") }, groundType: "cesped" })).toBe("CARPA 15 × 20 M ANCLADA SOBRE CÉSPED, CON LONAS LATERALES Y FRONTALES");
  });
  it("ballasted jaima with English-window walls", () => {
    expect(tentDescription({ family: jaima, config: { modules: 1, anchoring: "pesos", bays: bays(1, "ventana"), fronts: fronts("completo", "transparente") }, groundType: "adoquin" })).toBe(
      "JAIMA 5 × 5 M CONTRAPESADA SOBRE ADOQUINES, CON LONAS LATERALES (TRANSPARENTES Y DE VENTANA INGLESA)",
    );
    expect(tentDescription({ family: jaima, config: { modules: 1, anchoring: "pesos", bays: bays(1, "ventana"), fronts: { start: { type: "completo", material: "blanco" }, end: { type: "abierto", material: "blanco" } } as TentConfiguration["fronts"] }, groundType: null })).toBe(
      "JAIMA 5 × 5 M CONTRAPESADA, CON LONAS LATERALES PARCIALES (BLANCAS Y DE VENTANA INGLESA)",
    );
  });
  it("partial walls, door, transparent roof, unknown ground", () => {
    expect(tentDescription({ family: { ...carpa, width: 10 }, config: { modules: 3, anchoring: "anclaje", bays: [{ roof: "transparente", left: "puerta", right: "abierto" }, ...bays(2, "transparente", "abierto", "transparente")], fronts: fronts("abierto") }, groundType: "otro" })).toBe(
      "CARPA 10 × 15 M ANCLADA, TECHO TRANSPARENTE, CON LONAS LATERALES PARCIALES TRANSPARENTES, CON PUERTA",
    );
  });
});
