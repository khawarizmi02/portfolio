#!/usr/bin/env python3
"""Generate the curved parts of KLIA's main terminal and contact pier, for klia_terminal.sculta.

    python3 models/src/klia_terminal_facets.py

The origin is the middle of the pier; +y runs away from the apron, toward the terminal hall. The hall's roof is a grid
of square shells on the real 38.4 m column grid (6 x 4 of them here, fewer than in reality). Each shell's four edges
are arches springing from the columns, and a band of skylights follows every arch. The pier has two wings under a
curved roof that swings forward and up where they meet. Proportions are read off aerial photographs.
"""
from facets import save, sheet, stack

MODULE = 38.4
NX, NY = 6, 4
Y0 = 46.0  # front edge of the hall's roof
SPRING, ARCH, DIP = 23.0, 13.0, 6.0  # height of the columns, rise of the arches, rise of a shell's middle
SEGS = 4  # straight pieces per arch
THICK = 1.4


def shell_point(i, j, side, s, t):
    """On shell (i, j): `side` picks one of its four triangles, s runs from the middle to the edge, t along the edge."""
    x, y = [(t, -1), (1, t), (-t, 1), (-1, -t)][side]
    z = SPRING + (1 - s) * DIP + s * ARCH * (1 - t * t)
    h = MODULE / 2
    return ((i + 0.5 - NX / 2) * MODULE + x * s * h, Y0 + (j + 0.5) * MODULE + y * s * h, z)


def hall():
    roof, sky, steps = [], [], [-1 + 2 * k / SEGS for k in range(SEGS + 1)]
    for i in range(NX):
        for j in range(NY):
            for side in range(4):
                mid = shell_point(i, j, side, 0, 0)
                for a, b in zip(steps, steps[1:]):
                    p, q = shell_point(i, j, side, 1, a), shell_point(i, j, side, 1, b)
                    top = (mid, p, q)
                    roof += [top, tuple((x, y, z - THICK) for x, y, z in top[::-1])]
                    edge = [(0, j), (NX - 1, i), (NY - 1, j), (0, i)][side]
                    if edge[0] == edge[1]:  # close the slab along the outside
                        lp, lq = ((x, y, z - THICK) for x, y, z in (p, q))
                        roof += [(lp, lq, q), (lp, q, p)]
                for a, b in zip(steps, steps[1:]):
                    lift = [shell_point(i, j, side, s, t * 0.86) for s, t in ((0.77, a), (0.93, a), (0.93, b), (0.77, b))]
                    lift = [(x, y, z + 0.7) for x, y, z in lift]
                    sky += [(lift[0], lift[1], lift[2]), (lift[0], lift[2], lift[3])]
    return roof, sky


# (x, front y, back y, front height, back height) along the right-hand wing, from the middle outward
WING = [(12, -34, 6, 27, 13), (30, -25, 13, 23, 13), (52, -16, 17, 20, 13), (110, -15, 17, 19, 12.5), (168, -15, 17, 18.5, 12)]
ACROSS = [0, 0.3, 0.65, 1]


def pier():
    roof, body = [], []
    for sign in (1, -1):
        stations = WING if sign > 0 else WING[::-1]
        grid = []
        for x, yf, yb, zf, zb in stations:
            grid.append([(sign * x, yf + (yb - yf) * u, zf + (zb - zf) * u + 9.0 * u * (1 - u)) for u in ACROSS])
        roof += sheet(grid, 1.3)
        inset = []
        for x, yf, yb, zf, zb in stations:
            x = min(max(x, 15), 164)
            yf, yb = yf + 6, yb - 4
            zf, zb = zf - 1.5, zb - 0.6
            inset.append([(sign * x, yf, 0.0), (sign * x, yb, 0.0), (sign * x, yb, zb), (sign * x, yf, zf)])
        body += stack(inset)
    return roof, body


if __name__ == "__main__":
    hall_roof, sky = hall()
    pier_roof, pier_glass = pier()
    save("klia_hall_roof", hall_roof)
    save("klia_skylights", sky)
    save("klia_pier_roof", pier_roof)
    save("klia_pier_glass", pier_glass)
