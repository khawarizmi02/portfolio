"""Small mesh helpers shared by the *_facets.py generators. Triangles are lists of (x, y, z) points, Z up, in metres."""
import math
import os

OUT = os.path.dirname(os.path.abspath(__file__))


def unit(a, length=1.0):
    n = math.sqrt(sum(x * x for x in a)) or 1.0
    return tuple(x / n * length for x in a)


def cross(a, b):
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def stack(rings):
    """Closed solid through a list of equal-length rings, counter-clockwise seen from the last ring's side."""
    t, n = [], len(rings[0])
    for lo, hi in zip(rings, rings[1:]):
        for k in range(n):
            m = (k + 1) % n
            t += [(lo[k], lo[m], hi[k]), (lo[m], hi[m], hi[k])]
    for k in range(1, n - 1):
        t += [(rings[0][0], rings[0][k + 1], rings[0][k]), (rings[-1][0], rings[-1][k], rings[-1][k + 1])]
    return t


def bar(p, q, r):
    """Thin triangular bar from p to q."""
    d = unit(tuple(b - a for a, b in zip(p, q)))
    s1 = unit(cross(d, (0, 0, 1)) if abs(d[2]) < 0.99 else (1.0, 0.0, 0.0), r)
    s2 = unit(cross(d, s1), r)
    return stack([[tuple(e[n] + math.cos(k * 2 * math.pi / 3) * s1[n] + math.sin(k * 2 * math.pi / 3) * s2[n]
                         for n in range(3)) for k in range(3)] for e in (p, q)])


def sheet(grid, thick=0.0):
    """Surface through a grid of points (rows run along +x, columns along +y, or any right-handed pair). With a
    thickness it becomes a closed slab, its underside that much lower."""
    t = []
    rows, cols = len(grid), len(grid[0])

    def faces(g, flip):
        for i in range(rows - 1):
            for j in range(cols - 1):
                a, b, c, d = g[i][j], g[i + 1][j], g[i + 1][j + 1], g[i][j + 1]
                for f in ((a, b, c), (a, c, d)):
                    t.append(f[::-1] if flip else f)

    faces(grid, False)
    if thick:
        low = [[(x, y, z - thick) for x, y, z in row] for row in grid]
        faces(low, True)
        rim = [(i, 0) for i in range(rows)] + [(rows - 1, j) for j in range(1, cols)]
        rim += [(i, cols - 1) for i in range(rows - 2, -1, -1)] + [(0, j) for j in range(cols - 2, 0, -1)]
        for (i, j), (k, m) in zip(rim, rim[1:] + rim[:1]):
            a, b, c, d = low[i][j], low[k][m], grid[k][m], grid[i][j]
            t += [(a, b, c), (a, c, d)]
    return t


def save(name, tris):
    """Write triangles as an OBJ next to this file, sharing equal points and dropping triangles that collapse."""
    index, faces = {}, []
    for t in tris:
        f = [index.setdefault(tuple(round(c, 3) + 0.0 for c in p), len(index) + 1) for p in t]
        if len(set(f)) == 3:
            faces.append(f)
    with open(os.path.join(OUT, name + ".obj"), "w") as fh:
        fh.write("# generated, do not edit\n")
        fh.writelines("v %g %g %g\n" % p for p in index)
        fh.writelines("f %d %d %d\n" % tuple(f) for f in faces)
    print(f"{name}: {len(faces)} triangles")
