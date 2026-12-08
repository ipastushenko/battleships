import { useEffect, useMemo, useState } from 'react';

import {
  canPlace,
  isFleetComplete,
  poseCells,
  remainingBySize,
  shapeSize,
  type DraftShip,
  type ShipPose,
} from '@/game/placement';
import { randomFleet } from '@/game/random-fleet';
import type { Coord } from '@/models/coord.model';
import type { Rules, ShapeId } from '@/models/rules.model';
import { loadDraft, saveDraft } from '@/services/draft-fleet.storage';

function newShipId(): string {
  return crypto.randomUUID();
}

/** First size (largest first, as listed in the rules) that still has ships to place. */
function nextSize(rules: Rules, ships: readonly DraftShip[]): number | null {
  const remaining = remainingBySize(rules, ships);
  return rules.fleet.find((entry) => (remaining.get(entry.size) ?? 0) > 0)?.size ?? null;
}

/** A size with a single form needs no form step. */
function defaultShape(rules: Rules, size: number | null): ShapeId | null {
  const shapes = rules.fleet.find((entry) => entry.size === size)?.shapes ?? [];
  return shapes.length === 1 ? (shapes[0] ?? null) : null;
}

/**
 * Placement flow: select size → select form → place (preview follows the pointer) → rotate/flip.
 * Clicking a placed ship selects it; rotate/flip then turn it in place and remove takes it back.
 */
export function usePlacement(rules: Rules, gameUid: string) {
  const [ships, setShips] = useState<DraftShip[]>(() => loadDraft(gameUid));
  const [size, setSize] = useState<number | null>(() => nextSize(rules, ships));
  const [shape, setShape] = useState<ShapeId | null>(() => defaultShape(rules, size));
  const [rotation, setRotation] = useState(0);
  const [mirrored, setMirrored] = useState(false);
  const [hover, setHover] = useState<Coord | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    saveDraft(gameUid, ships);
  }, [gameUid, ships]);

  const remaining = useMemo(() => remainingBySize(rules, ships), [rules, ships]);
  const selected = ships.find((ship) => ship.id === selectedId) ?? null;
  const shapes = rules.fleet.find((entry) => entry.size === size)?.shapes ?? [];
  const placingPose: ShipPose | null =
    !selected && shape && hover ? { shape, rotation, mirrored, anchor: hover } : null;
  const preview = placingPose
    ? { cells: poseCells(rules, placingPose), valid: canPlace(rules, ships, placingPose) }
    : null;
  const activeShape = selected?.shape ?? shape;
  const canFlip = activeShape !== null && (rules.shapes[activeShape]?.allowMirror ?? false);

  function chooseSize(next: number | null): void {
    setSize(next);
    setShape(defaultShape(rules, next));
    setSelectedId(null);
  }

  function shipAt(cell: Coord): DraftShip | undefined {
    return ships.find((ship) =>
      poseCells(rules, ship).some((c) => c.x === cell.x && c.y === cell.y),
    );
  }

  function clickCell(cell: Coord): void {
    const hit = shipAt(cell);
    if (hit) {
      setSelectedId((current) => (current === hit.id ? null : hit.id));
      return;
    }
    if (selected) {
      setSelectedId(null);
      return;
    }
    setHover(cell);
    if (!shape) return;
    const pose = { shape, rotation, mirrored, anchor: cell };
    if (!canPlace(rules, ships, pose)) return;
    const placed = [...ships, { id: newShipId(), ...pose }];
    setShips(placed);
    // stay on this size while ships of it are left, otherwise move on
    if ((remainingBySize(rules, placed).get(shapeSize(rules, shape)) ?? 0) <= 0) {
      chooseSize(nextSize(rules, placed));
    }
  }

  /** Changes the selected ship in place, if the result still fits. */
  function transformSelected(change: (ship: DraftShip) => DraftShip): void {
    if (!selected) return;
    const changed = change(selected);
    if (canPlace(rules, ships, changed, selected.id)) {
      setShips(ships.map((ship) => (ship.id === selected.id ? changed : ship)));
    }
  }

  function rotate(): void {
    if (selected) transformSelected((ship) => ({ ...ship, rotation: (ship.rotation + 1) % 4 }));
    else setRotation((r) => (r + 1) % 4);
  }

  function flip(): void {
    if (!canFlip) return;
    if (selected) transformSelected((ship) => ({ ...ship, mirrored: !ship.mirrored }));
    else setMirrored((m) => !m);
  }

  function remove(): void {
    if (!selected) return;
    const left = ships.filter((ship) => ship.id !== selected.id);
    setShips(left);
    chooseSize(shapeSize(rules, selected.shape));
    setShape(selected.shape);
  }

  function random(): void {
    const fleet = randomFleet(rules, newShipId);
    setShips(fleet);
    chooseSize(null);
  }

  function clear(): void {
    setShips([]);
    chooseSize(nextSize(rules, []));
  }

  return {
    ships,
    remaining,
    size,
    shapes,
    shape,
    selected,
    preview,
    canFlip,
    complete: isFleetComplete(rules, ships),
    selectedCells: selected ? poseCells(rules, selected) : [],
    selectSize: chooseSize,
    selectShape: setShape,
    hoverCell: setHover,
    clickCell,
    rotate,
    flip,
    remove,
    random,
    clear,
  };
}
