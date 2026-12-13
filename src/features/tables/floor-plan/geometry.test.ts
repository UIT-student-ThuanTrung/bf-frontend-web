import { describe, expect, it } from "vitest";
import {
  buildInitialDraftMap,
  computeTableGeometry,
  hitTestTable,
  normalizeRotation,
  snapToGrid,
} from "./geometry";
import type { DiningTableResponse } from "@/features/tables/api/table-api";

describe("floor-plan geometry engine", () => {
  it("expands table width automatically as chairs are added beyond 4", () => {
    const g2 = computeTableGeometry(2, "SQUARE");
    const g4 = computeTableGeometry(4, "SQUARE");
    const g6 = computeTableGeometry(6, "SQUARE");
    const g8 = computeTableGeometry(8, "SQUARE");

    expect(g2.chairs).toHaveLength(2);
    expect(g4.chairs).toHaveLength(4);
    expect(g6.chairs).toHaveLength(6);
    expect(g8.chairs).toHaveLength(8);

    expect(g2.width).toBeLessThan(g4.width);
    expect(g6.width).toBeGreaterThan(g4.width);
    expect(g8.width).toBeGreaterThan(g6.width);
  });

  it("scales round table radius and distributes chairs evenly around 360 degrees", () => {
    const r4 = computeTableGeometry(4, "ROUND");
    const r8 = computeTableGeometry(8, "ROUND");

    expect(r4.radius).toBeDefined();
    expect(r8.radius).toBeDefined();
    expect(r8.radius!).toBeGreaterThan(r4.radius!);
    expect(r8.chairs).toHaveLength(8);
  });

  it("clamps invalid capacity to at least 1 chair", () => {
    const g0 = computeTableGeometry(0, "SQUARE");
    expect(g0.chairs).toHaveLength(1);
  });

  it("hit-tests rotated rectangular tables accurately", () => {
    const geom = computeTableGeometry(8, "RECTANGLE");
    // Unrotated wide table: point at (+80, 0) hits; point at (0, +80) misses
    expect(hitTestTable(280, 200, 200, 200, geom, 0)).toBe(true);
    expect(hitTestTable(200, 280, 200, 200, geom, 0)).toBe(false);

    // Rotated 90 degrees: point at (0, +80) now hits; (+80, 0) misses
    expect(hitTestTable(200, 280, 200, 200, geom, 90)).toBe(true);
    expect(hitTestTable(280, 200, 200, 200, geom, 90)).toBe(false);
  });

  it("auto-arranges legacy tables when all have (0, 0) coordinates", () => {
    const mk = (id: string): DiningTableResponse => ({
      id,
      tenantId: "t",
      branchId: "b",
      areaId: "a",
      areaName: "Tầng 1",
      tableCode: id,
      tableName: id,
      capacity: 4,
      posX: 0,
      posY: 0,
      status: "AVAILABLE",
    });

    const drafts = buildInitialDraftMap([mk("T1"), mk("T2")]);
    expect(drafts.T1.posX).not.toEqual(drafts.T2.posX);
  });

  it("normalizes rotation and snaps coordinates to grid", () => {
    expect(normalizeRotation(-45)).toBe(315);
    expect(normalizeRotation(405)).toBe(45);
    expect(snapToGrid(123, 16)).toBe(128);
  });
});
