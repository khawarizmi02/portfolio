#!/usr/bin/env python3
"""Generate the canopies, seating and steelwork of Sepang's main grandstand, for sepang_grandstand.sculta.

    python3 models/src/sepang_facets.py

It uses the circuit's own coordinates (metres, the same origin as SEPANG in southScene.ts, with +y = north), so it
drops straight into the gap between the twin straights. Two long stands follow the straights, back to back, and close
in on each other toward the hairpin, where a round tower carries a scalloped umbrella. Shapes are read off photographs.
"""
import math

from facets import bar, save, sheet, stack

# the two straights' centrelines, as (x, y) at each end, and the side of each that the stand is on
NORTH = ((-447, -49), (469, 23))
SOUTH = ((-345, -197), (493, -44))
FROM, TO = -225.0, 285.0  # x range of the long stands
BAYS = 14
CLEAR = 21.0  # from a straight's centreline to the front row (the scene draws the track wider than life)
TOWER = (335.0, -31.0)


def frame(line, side):
    """Maps (u = 0..1 along the stand, d = metres back from the front row, z) to a point."""
    (x0, y0), (x1, y1) = line
    k = (y1 - y0) / (x1 - x0)
    n = math.hypot(1, k)

    def at(u, d, z):
        x = FROM + (TO - FROM) * u
        off = (CLEAR + d) * side
        return (x - k / n * off, y0 + k * (x - x0) + off / n, z)

    return at


def oriented(grid, side):
    """sheet() wants a right-handed grid; the north stand's runs the other way."""
    return grid if side > 0 else [row[::-1] for row in grid]


def stand(line, side):
    at = frame(line, side)
    canopy, seats, steel = [], [], []
    # seating: a raked lower tier, and an upper one set back above it
    for prof in ([(0, 0), (0, 2), (11, 9), (11, 0)], [(8, 11.5), (8, 13), (19, 20), (19, 11.5)]):
        rings = [[at(u, d, z) for d, z in prof] for u in (0, 1)]
        seats += stack(rings if side < 0 else [r[::-1] for r in rings])
    # canopy: low along the column line, sweeping up and out over the seats to a scalloped edge
    grid = []
    for k in range(2 * BAYS + 1):
        u, rib = k / (2 * BAYS), k % 2 == 0
        grid.append([
            at(u, -7.0 if rib else -3.0, 32.0 if rib else 34.0),
            at(u, 4.0, 28.5 if rib else 31.5),
            at(u, 14.0, 25.0 if rib else 26.5),
            at(u, 22.0, 30.0 if rib else 31.0),
        ])
    canopy += sheet(oriented(grid, side), 0.9)
    # columns, and the white zigzag truss that runs along the back of the canopy
    for k in range(BAYS + 1):
        steel += bar(at(k / BAYS, 14, 9), at(k / BAYS, 14, 25), 1.0)
    for k in range(BAYS):
        a, m, b = k / BAYS, (k + 0.5) / BAYS, (k + 1) / BAYS
        steel += bar(at(a, 20, 30), at(m, 17, 38), 0.8) + bar(at(m, 17, 38), at(b, 20, 30), 0.8)
        steel += bar(at(m, 17, 38), at(m, 5, 31.5), 0.6)
    return canopy, seats, steel


def umbrella():
    ribs = 16
    cx, cy = TOWER

    def ring(r_rib, z_rib, r_mid, z_mid, low=0.0):
        out = []
        for k in range(2 * ribs):
            r, z = (r_rib, z_rib) if k % 2 == 0 else (r_mid, z_mid)
            a = k * math.pi / ribs
            out.append((cx + r * math.cos(a), cy + r * math.sin(a), z - low))
        return out

    # drawn about a third wider than life, so it still reads as the landmark from the footer's distance
    # a dish: the underside runs out to the scalloped rim, the top comes back in to the tent over the tower
    under = [ring(6, 33, 6, 33), ring(29, 38.5, 29, 40.5), ring(54, 43, 47, 46)]
    over = [ring(54, 43.8, 47, 46.8), ring(29, 41.5, 29, 43), ring(12, 43, 12, 43)]
    dish = stack(under + over)
    truss = []
    for k in range(ribs):
        a = 2 * math.pi * k / ribs
        c, s = math.cos(a), math.sin(a)
        truss += bar((cx + 4 * c, cy + 4 * s, 50), (cx + 32 * c, cy + 32 * s, 44), 0.6)
    return dish, truss


if __name__ == "__main__":
    n, s, (dish, truss) = stand(NORTH, -1), stand(SOUTH, 1), umbrella()
    save("sepang_canopy_n", n[0])
    save("sepang_canopy_s", s[0])
    save("sepang_umbrella", dish)
    save("sepang_seats_n", n[1])
    save("sepang_seats_s", s[1])
    save("sepang_steel", n[2] + s[2] + truss)
