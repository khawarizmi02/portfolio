#!/usr/bin/env python3
"""Shrink a Sculta .glb for the web, in place:  python3 models/slim-glb.py public/models/petronas.glb

Every Landmark material on the page is flat-shaded, so three.js works out face normals itself. This drops the
NORMAL attribute, welds the vertices that only existed to carry different normals, and stores indices as
uint16 where they fit. It also removes the mesh statistics Sculta writes into every node. Vercel doesn't gzip .glb, so this is the size that actually ships.
--front also drops the triangles that point straight back (away from +Z). Use it only for a Landmark the camera
always sees from the front, such as the Sultan Abdul Samad Building.
Needs nothing beyond the Python standard library.
"""
import json
import struct
import sys

COMPONENT = {5121: ("B", 1), 5123: ("H", 2), 5125: ("I", 4), 5126: ("f", 4)}
WIDTH = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


def read(path):
    data = open(path, "rb").read()
    magic, _version, _length = struct.unpack_from("<III", data, 0)
    assert magic == 0x46546C67, "not a glb"
    jlen, _ = struct.unpack_from("<II", data, 12)
    gltf = json.loads(data[20 : 20 + jlen])
    blen, _ = struct.unpack_from("<II", data, 20 + jlen)
    binary = data[28 + jlen : 28 + jlen + blen]
    return gltf, binary


def accessor(gltf, binary, i):
    a = gltf["accessors"][i]
    view = gltf["bufferViews"][a["bufferView"]]
    fmt, size = COMPONENT[a["componentType"]]
    n = WIDTH[a["type"]]
    start = view.get("byteOffset", 0) + a.get("byteOffset", 0)
    stride = view.get("byteStride", size * n)
    return [struct.unpack_from("<" + fmt * n, binary, start + k * stride) for k in range(a["count"])]


def points_back(a, b, c):
    """True when the triangle's normal is within about 25 degrees of -Z."""
    u = [b[k] - a[k] for k in range(3)]
    v = [c[k] - a[k] for k in range(3)]
    n = (u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])
    return n[2] < -0.9 * sum(k * k for k in n) ** 0.5


def main(path, front=False):
    gltf, binary = read(path)
    out = bytearray()
    views, accessors = [], []

    def push(raw, target, **acc):
        while len(out) % 4:
            out.append(0)
        views.append({"buffer": 0, "byteOffset": len(out), "byteLength": len(raw), "target": target})
        out.extend(raw)
        accessors.append({"bufferView": len(views) - 1, **acc})
        return len(accessors) - 1

    for mesh in gltf["meshes"]:
        for prim in mesh["primitives"]:
            pos = accessor(gltf, binary, prim["attributes"]["POSITION"])
            idx = [v[0] for v in accessor(gltf, binary, prim["indices"])] if "indices" in prim else list(range(len(pos)))
            if front:
                tris = [idx[i : i + 3] for i in range(0, len(idx), 3)]
                idx = [i for t in tris if not points_back(*(pos[i] for i in t)) for i in t]
                pos, idx = [pos[i] for i in idx], list(range(len(idx)))
            weld, remap, uniq = {}, [], []
            for p in pos:
                key = tuple(round(c, 5) for c in p)
                if key not in weld:
                    weld[key] = len(uniq)
                    uniq.append(p)
                remap.append(weld[key])
            idx = [remap[i] for i in idx]
            lo = [min(p[k] for p in uniq) for k in range(3)]
            hi = [max(p[k] for p in uniq) for k in range(3)]
            p_acc = push(b"".join(struct.pack("<3f", *p) for p in uniq), 34962,
                         componentType=5126, count=len(uniq), type="VEC3", min=lo, max=hi)
            small = len(uniq) < 65536
            i_acc = push(struct.pack("<%d%s" % (len(idx), "H" if small else "I"), *idx), 34963,
                         componentType=5123 if small else 5125, count=len(idx), type="SCALAR")
            prim["attributes"] = {"POSITION": p_acc}
            prim["indices"] = i_acc

    # Sculta's own mesh statistics; nothing on the page reads them
    for node in gltf["nodes"]:
        node.pop("extras", None)

    while len(out) % 4:
        out.append(0)
    gltf["bufferViews"], gltf["accessors"] = views, accessors
    gltf["buffers"] = [{"byteLength": len(out)}]
    js = json.dumps(gltf, separators=(",", ":")).encode()
    js += b" " * (-len(js) % 4)
    glb = struct.pack("<III", 0x46546C67, 2, 28 + len(js) + len(out))
    glb += struct.pack("<II", len(js), 0x4E4F534A) + js + struct.pack("<II", len(out), 0x004E4942) + bytes(out)
    before = len(open(path, "rb").read())
    open(path, "wb").write(glb)
    print(f"{path}: {before} → {len(glb)} bytes")


if __name__ == "__main__":
    paths = [a for a in sys.argv[1:] if a != "--front"]
    for p in paths:
        main(p, front="--front" in sys.argv)
