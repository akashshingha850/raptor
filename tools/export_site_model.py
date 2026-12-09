#!/usr/bin/env python3
"""Export the Raptor CAD from bisg_isaac to site/model/raptor.glb, one glTF node per part.

    python3 -m venv .venv && .venv/bin/pip install usd-core trimesh numpy
    .venv/bin/python tools/export_site_model.py --bisg ~/path/to/bisg_isaac

Reads docker/sim/assets/vehicles/raptor/raptor_visual.usd (the raw CAD as USD, assembly "Setup") and skips the parts
hidden in Onshape (cad/onshape_hidden.json), except those in SHOW, which are drawn one node per mesh so each piece keeps
its colour. Rotates it into the body frame (rotate_z_deg 90 in raptor.yaml) and then
into glTF axes (x right, y up, z back, so the front, with the ZED Mini, is -z). The model is centred on its bounding box.
The part groups and explode offsets live in site/viewer.js and match parts by node name, so check them after a re-export.
"""
import argparse
import json
import os

import numpy as np
import trimesh
from pxr import Usd, UsdGeom, UsdShade

ap = argparse.ArgumentParser()
ap.add_argument("--bisg", required=True, help="path to a bisg_isaac checkout")
ap.add_argument("--out", default=os.path.join(os.path.dirname(__file__), "..", "site", "model", "raptor.glb"))
args = ap.parse_args()
asset = os.path.join(args.bisg, "docker/sim/assets/vehicles/raptor")
hidden = json.load(open(os.path.join(asset, "cad/onshape_hidden.json")))["exclude"]
SHOW = ["CameraMainMountv3"]  # hidden in Onshape, drawn anyway: the SIYI A8 Mini gimbal camera on its mount
stage = Usd.Stage.Open(os.path.join(asset, "raptor_visual.usd"))
xc = UsdGeom.XformCache()

M = np.array([[0, -1, 0], [0, 0, 1], [-1, 0, 0]], float) @ np.array([[0, -1, 0], [1, 0, 0], [0, 0, 1]], float)

parts = []
with np.errstate(all="ignore"):  # numpy 2 on Apple Accelerate prints spurious matmul warnings
    for ch in stage.GetPrimAtPath("/raptor/Setup").GetChildren():
        name = ch.GetName()
        show = any(s in name for s in SHOW)
        if ch.GetTypeName() != "Xform" or (any(h in name for h in hidden) and not show):
            continue
        V, T, off, col = [], [], 0, (0.75, 0.75, 0.75)
        for q in Usd.PrimRange(ch):
            if q.GetTypeName() != "Mesh":
                continue
            m = UsdGeom.Mesh(q)
            w = np.array(xc.GetLocalToWorldTransform(q)).T
            pts = (w[:3, :3] @ np.array(m.GetPointsAttr().Get(), float).T).T + w[:3, 3]
            idx, i, tris = np.array(m.GetFaceVertexIndicesAttr().Get()), 0, []
            for c in m.GetFaceVertexCountsAttr().Get():
                tris += [(idx[i], idx[i + k], idx[i + k + 1]) for k in range(1, c - 1)]
                i += c
            mat = UsdShade.MaterialBindingAPI(q).ComputeBoundMaterial()[0]
            if mat:
                sh = UsdShade.Shader(mat.GetPrim().GetChild("PreviewSurface"))
                if sh and sh.GetInput("diffuseColor"):
                    col = tuple(sh.GetInput("diffuseColor").Get())
            if show:
                parts.append((f"{name}_{len([p for p in parts if p[0].startswith(name)])}",
                              (M @ pts.T).T, np.array(tris), col))
                continue
            V.append(pts)
            T.append(np.array(tris) + off)
            off += len(pts)
        if V:
            parts.append((name, (M @ np.vstack(V).T).T, np.vstack(T), col))
    allp = np.vstack([p[1] for p in parts])
    centre = (allp.min(0) + allp.max(0)) / 2
    scene = trimesh.Scene()
    for name, v, t, col in parts:
        mesh = trimesh.Trimesh(v - centre, t, process=False)
        mesh.visual = trimesh.visual.TextureVisuals(material=trimesh.visual.material.PBRMaterial(
            name="m_%02x%02x%02x" % tuple(int(c * 255) for c in col), baseColorFactor=[*col, 1],
            metallicFactor=0.1, roughnessFactor=0.55, doubleSided=True))
        scene.add_geometry(mesh, node_name=name, geom_name=name)
os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
scene.export(args.out)
print(f"{len(parts)} parts -> {args.out} ({os.path.getsize(args.out) / 1e6:.1f} MB)")
