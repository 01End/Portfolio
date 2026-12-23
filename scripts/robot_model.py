"""Turns the open model of a real humanoid, the Unitree G1, into what the page needs.

  python scripts/robot_model.py <mujoco_menagerie>/unitree_g1/g1.xml

public/model/robot.dat   the parts you see: hidden faces removed, simplified, with baked contact shading
src/data/robot.json      the body the physics uses: masses, centres of mass, inertias and motor limits, seen from the side

Needs mujoco, trimesh, embreex, fast-simplification. The model is (c) Unitree Robotics, BSD-3-Clause,
from google-deepmind/mujoco_menagerie; the licence is in public/model/robot-license.txt. The logo is left out.
"""
import json, os, shutil, struct, sys
import numpy as np, mujoco, trimesh, fast_simplification

xml = sys.argv[1]
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
m = mujoco.MjModel.from_xml_path(xml); d = mujoco.MjData(m)
name = lambda t, i: mujoco.mj_id2name(m, t, i)
BODY, JOINT, MESH, ACT = mujoco.mjtObj.mjOBJ_BODY, mujoco.mjtObj.mjOBJ_JOINT, mujoco.mjtObj.mjOBJ_MESH, mujoco.mjtObj.mjOBJ_ACTUATOR
body = {name(BODY, b): b for b in range(m.nbody)}
qadr = lambda j: m.jnt_qposadr[mujoco.mj_name2id(m, JOINT, j)]
# arms a little away from the body, wrists turned in, so nothing touches when they swing
d.qpos[qadr('left_shoulder_roll_joint')] = 0.16; d.qpos[qadr('right_shoulder_roll_joint')] = -0.16
mujoco.mj_kinematics(m, d); mujoco.mj_comPos(m, d)

# rigid groups; the right side mirrors the left. Joints are where each group turns
arm_u = ['left_shoulder_pitch_link', 'left_shoulder_roll_link', 'left_shoulder_yaw_link']
arm_l = ['left_elbow_link', 'left_wrist_roll_link', 'left_wrist_pitch_link', 'left_wrist_yaw_link']
GROUPS = [  # name, bodies, pivot body, triangles
    ('pelvis', ['pelvis', 'waist_yaw_link'], 'pelvis', 2400),
    ('torso', ['waist_roll_link', 'torso_link'], 'torso_link', 4600),
    ('head', ['head'], 'torso_link', 3000),
    ('thigh', ['left_hip_pitch_link', 'left_hip_roll_link', 'left_hip_yaw_link'], 'left_hip_pitch_link', 4200),
    ('shin', ['left_knee_link'], 'left_knee_link', 2600),
    ('foot', ['left_ankle_pitch_link', 'left_ankle_roll_link'], 'left_ankle_pitch_link', 1600),
    ('upper', arm_u, 'left_shoulder_pitch_link', 3000),
    ('fore', arm_l, 'left_elbow_link', 4600),
]

# ---- the physics body, from the side: x forward, z up ----
def lump(names, pivot):
    ids = [body[n] for n in names]; mass = m.body_mass[ids].sum()
    com = (m.body_mass[ids][:, None] * d.xipos[ids]).sum(0) / mass; I = 0.0
    for b in ids:
        R = d.ximat[b].reshape(3, 3); Iw = R @ np.diag(m.body_inertia[b]) @ R.T; r = d.xipos[b] - com
        I += Iw[1, 1] + m.body_mass[b] * (r[0] ** 2 + r[2] ** 2)
    c = com - d.xpos[body[pivot]]
    return {'m': round(float(mass), 4), 'c': [round(float(c[0]), 4), round(float(c[2]), 4)], 'I': round(float(I), 5)}
hip = d.xpos[body['left_hip_pitch_link']]
at = lambda b, p: [round(float(v), 4) for v in (d.xpos[body[b]] - d.xpos[body[p]])[[0, 2]]]
trunk = lump(['pelvis', 'waist_yaw_link', 'waist_roll_link', 'torso_link'], 'pelvis')
sim = {'trunk': trunk, 'hip': at('left_hip_pitch_link', 'pelvis'), 'shoulder': at('left_shoulder_pitch_link', 'pelvis'),
       'thigh': lump(GROUPS[3][1], GROUPS[3][2]), 'knee': at('left_knee_link', 'left_hip_pitch_link'),
       'shin': lump(GROUPS[4][1], GROUPS[4][2]), 'ankle': at('left_ankle_pitch_link', 'left_knee_link'),
       'foot': lump(GROUPS[5][1], GROUPS[5][2]), 'upper': lump(arm_u, arm_u[0]), 'elbow': at('left_elbow_link', arm_u[0]), 'fore': lump(arm_l, arm_l[0]),
       'motor': {}, 'range': {}}
for a in range(m.nu):
    n = name(ACT, a)
    for k in ('hip_pitch', 'knee', 'ankle_pitch', 'shoulder_pitch', 'elbow'):
        if n.startswith('left_' + k): sim['motor'][k] = float(max(abs(m.actuator_forcerange[a]).max(), abs(m.jnt_actfrcrange[m.actuator_trnid[a, 0]]).max()))
for k in ('hip_pitch', 'knee', 'ankle_pitch', 'shoulder_pitch', 'elbow'): sim['range'][k] = [round(float(v), 3) for v in m.jnt_range[mujoco.mj_name2id(m, JOINT, f'left_{k}_joint')]]

# ---- the parts you see ----
def meshes(names):
    out = []
    for g in range(m.ngeom):
        b = name(BODY, m.geom_bodyid[g])
        if m.geom_type[g] != mujoco.mjtGeom.mjGEOM_MESH or m.geom_group[g] != 2: continue
        k = m.geom_dataid[g]; mn = name(MESH, k)
        if mn == 'logo_link': continue
        if (mn == 'head_link') != ('head' in names) or (mn != 'head_link' and b not in names): continue
        v = m.mesh_vert[m.mesh_vertadr[k]:m.mesh_vertadr[k] + m.mesh_vertnum[k]]; f = m.mesh_face[m.mesh_faceadr[k]:m.mesh_faceadr[k] + m.mesh_facenum[k]]
        v = v @ d.geom_xmat[g].reshape(3, 3).T + d.geom_xpos[g]
        rgba = m.geom_rgba[g] if m.geom_matid[g] < 0 else m.mat_rgba[m.geom_matid[g]]
        t = trimesh.Trimesh(v, f, process=False); t.merge_vertices(digits_vertex=5); t.update_faces(t.nondegenerate_faces()); out.append((t, 0 if rgba[0] > 0.45 else 1))
    return out
def visor():  # the glass over the face, which the model leaves open: a curved pane that follows the edge of the opening
    zs, ws, xs = [.346, .36, .38, .40, .42, .448], [.030, .042, .048, .0525, .0545, .055], [.047, .0515, .0535, .0545, .057, .062]; nu, nv = 25, 15; P, Q = [], []
    for j in range(nv):
        z = zs[0] + (zs[-1] - zs[0]) * j / (nv - 1)
        for i in range(nu): u = i / (nu - 1) * 2 - 1; P.append([np.interp(z, zs, xs) * (1 - .62 * abs(u) ** 2.4), u * np.interp(z, zs, ws), z])
    for j in range(nv - 1):
        for i in range(nu - 1): a = j * nu + i; Q += [[a, a + 1, a + nu + 1], [a, a + nu + 1, a + nu]]
    return trimesh.Trimesh(np.array(P) + d.xpos[body['torso_link']], np.array(Q), process=False)
def sphere(n):
    i = np.arange(n) + 0.5; ph = np.arccos(1 - 2 * i / n); th = np.pi * (1 + 5 ** 0.5) * i
    return np.stack([np.cos(th) * np.sin(ph), np.sin(th) * np.sin(ph), np.cos(ph)], 1)
parts = [(n, meshes(b) + ([(visor(), 2)] if n == 'head' else []), p, t) for n, b, p, t in GROUPS]
flip = lambda t: trimesh.Trimesh(t.vertices * [1, -1, 1], t.faces[:, ::-1], process=False)
everything = trimesh.util.concatenate([t for _, ms, _, _ in parts for t, _ in ms] + [flip(t) for n, ms, _, _ in parts if n in ('thigh', 'shin', 'foot', 'upper', 'fore') for t, _ in ms])
def open_sky(scene, P, N, n, reach):  # the share of directions above each point that are free
    D = sphere(n); o = np.zeros(len(P))
    for q in D:
        s = np.sign(N @ q); dirs = q * np.where(s == 0, 1, s)[:, None]
        hit = np.zeros(len(P), bool); loc, idx, _ = scene.ray.intersects_location(P + N * 8e-4 + dirs * 4e-4, dirs, multiple_hits=False)
        far = np.linalg.norm(loc - P[idx], axis=1); hit[idx[far < reach]] = True
        o += np.where(hit, 0, np.abs(N @ q))
    return o / np.abs(N @ D.T).sum(1)

V, F, tot, table = [], [], 0, []
for n, ms, pivot, target in parts:
    alone = trimesh.util.concatenate([t for t, _ in ms])
    kept = []
    for t, mat in ms:  # drop what can never be seen: rays from each face, against its own group only, so joints can open
        c, N = t.triangles_center, t.face_normals; free = open_sky(alone, c, N, 48, 9)
        if mat != 2: t.update_faces(free > 0.012)
        t.remove_unreferenced_vertices(); kept.append((t, mat))
    faces = sum(len(t.faces) for t, _ in kept); piv = d.xpos[body[pivot]]; first = tot; count = 0
    for t, mat in kept:
        want = 10 ** 6 if mat == 2 else max(60, int(target * len(t.faces) ** 0.75 / sum(len(x.faces) ** 0.75 for x, _ in kept)))
        if len(t.faces) > want:
            v, f = fast_simplification.simplify(np.asarray(t.vertices, np.float32), np.asarray(t.faces, np.int32), target_count=want, agg=3)
            t = trimesh.Trimesh(v, f, process=False); t.update_faces(t.nondegenerate_faces())
        # corners share a normal unless the surface folds
        fn, area = t.face_normals, t.area_faces; vf = [[] for _ in t.vertices]
        for i, tri in enumerate(t.faces):
            for v in tri: vf[v].append(i)
        key = {}
        P, NN, idx = [], [], []
        for i, tri in enumerate(t.faces):
            for v in tri:
                near = [j for j in vf[v] if fn[j] @ fn[i] > np.cos(np.radians(38))]; nrm = (fn[near] * area[near][:, None]).sum(0); nrm /= np.linalg.norm(nrm) + 1e-12
                k = (v, *np.round(nrm, 1)); 
                if k not in key: key[k] = len(P); P.append(t.vertices[v]); NN.append(nrm)
                idx.append(key[k])
        P, NN = np.array(P), np.array(NN); ao = 0.55 * open_sky(alone, P, NN, 96, 0.16) + 0.45 * open_sky(everything, P, NN, 96, 0.30)
        V.append(np.column_stack([P - piv, NN, ao, np.full(len(P), mat), np.full(len(P), len(table))])); F.append(np.array(idx) + tot + 0); tot += len(P); count += len(idx)
    table.append({'part': n, 'first': sum(len(f) for f in F) - count, 'count': count, 'pivot': [round(float(x), 4) for x in piv]})
    print(n, 'faces', faces, '->', count // 3, 'vertices', tot - first)
V = np.vstack(V); F = np.concatenate(F); assert tot < 65536
scale = float(np.abs(V[:, :3]).max())
def octa(n):
    n = n / np.abs(n).sum(1, keepdims=True); p = n[:, :2].copy(); neg = n[:, 2] < 0
    p[neg] = (1 - np.abs(n[neg][:, [1, 0]])) * np.where(n[neg][:, :2] >= 0, 1, -1); return np.round(p * 127).astype(np.int8)
rec = np.zeros(tot, dtype=[('p', '<i2', 3), ('m', '<i2'), ('n', 'i1', 2), ('ao', 'u1'), ('part', 'u1')])  # 12 bytes
rec['p'] = np.round(V[:, :3] / scale * 32767); rec['m'] = V[:, 7]; rec['part'] = V[:, 8]; rec['n'] = octa(V[:, 3:6]); rec['ao'] = np.clip(np.round(V[:, 6] * 255), 0, 255)
open(os.path.join(root, 'public/model/robot.dat'), 'wb').write(rec.tobytes() + F.astype('<u2').tobytes())
sim['mesh'] = {'vertices': tot, 'indices': len(F), 'scale': round(scale, 6), 'parts': table}
json.dump(sim, open(os.path.join(root, 'src/data/robot.json'), 'w'), separators=(',', ':'))
shutil.copy(os.path.join(os.path.dirname(xml), 'LICENSE'), os.path.join(root, 'public/model/robot-license.txt'))
print('triangles', len(F) // 3, 'bytes', tot * 12 + len(F) * 2); print(json.dumps({k: v for k, v in sim.items() if k != 'mesh'}))
