// web/math3d.js — Lightweight column-major 3D matrix/vector math for WebGL2

export function mat4Create() {
  const m = new Float32Array(16);
  m[0] = 1;
  m[5] = 1;
  m[10] = 1;
  m[15] = 1;
  return m;
}

export function mat4Identity(out) {
  out[0] = 1; out[1] = 0; out[2] = 0; out[3] = 0;
  out[4] = 0; out[5] = 1; out[6] = 0; out[7] = 0;
  out[8] = 0; out[9] = 0; out[10] = 1; out[11] = 0;
  out[12] = 0; out[13] = 0; out[14] = 0; out[15] = 1;
  return out;
}

export function mat4Copy(out, a) {
  out.set(a);
  return out;
}

export function mat4Multiply(out, a, b) {
  const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
  const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
  const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
  const a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];

  let b0 = b[0], b1 = b[1], b2 = b[2], b3 = b[3];
  out[0] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
  out[1] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
  out[2] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
  out[3] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;

  b0 = b[4]; b1 = b[5]; b2 = b[6]; b3 = b[7];
  out[4] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
  out[5] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
  out[6] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
  out[7] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;

  b0 = b[8]; b1 = b[9]; b2 = b[10]; b3 = b[11];
  out[8] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
  out[9] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
  out[10] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
  out[11] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;

  b0 = b[12]; b1 = b[13]; b2 = b[14]; b3 = b[15];
  out[12] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
  out[13] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
  out[14] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
  out[15] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;
  return out;
}

export function mat4Perspective(out, fovyRad, aspect, near, far) {
  const f = 1.0 / Math.tan(fovyRad * 0.5);
  const nf = 1.0 / (near - far);
  out[0] = f / Math.max(aspect, 0.001);
  out[1] = 0; out[2] = 0; out[3] = 0;
  out[4] = 0;
  out[5] = f;
  out[6] = 0; out[7] = 0;
  out[8] = 0; out[9] = 0;
  out[10] = (far + near) * nf;
  out[11] = -1;
  out[12] = 0; out[13] = 0;
  out[14] = 2 * far * near * nf;
  out[15] = 0;
  return out;
}

export function mat4LookAt(out, eye, center, up) {
  const eyex = eye[0], eyey = eye[1], eyez = eye[2];
  const upx = up[0], upy = up[1], upz = up[2];
  const centerx = center[0], centery = center[1], centerz = center[2];

  let z0 = eyex - centerx;
  let z1 = eyey - centery;
  let z2 = eyez - centerz;
  let len = Math.hypot(z0, z1, z2);
  if (len === 0) {
    z2 = 1;
  } else {
    len = 1 / len;
    z0 *= len; z1 *= len; z2 *= len;
  }

  let x0 = upy * z2 - upz * z1;
  let x1 = upz * z0 - upx * z2;
  let x2 = upx * z1 - upy * z0;
  len = Math.hypot(x0, x1, x2);
  if (len === 0) {
    x0 = 0; x1 = 0; x2 = 0;
  } else {
    len = 1 / len;
    x0 *= len; x1 *= len; x2 *= len;
  }

  let y0 = z1 * x2 - z2 * x1;
  let y1 = z2 * x0 - z0 * x2;
  let y2 = z0 * x1 - z1 * x0;
  len = Math.hypot(y0, y1, y2);
  if (len !== 0) {
    len = 1 / len;
    y0 *= len; y1 *= len; y2 *= len;
  }

  out[0] = x0; out[1] = y0; out[2] = z0; out[3] = 0;
  out[4] = x1; out[5] = y1; out[6] = z1; out[7] = 0;
  out[8] = x2; out[9] = y2; out[10] = z2; out[11] = 0;
  out[12] = -(x0 * eyex + x1 * eyey + x2 * eyez);
  out[13] = -(y0 * eyex + y1 * eyey + y2 * eyez);
  out[14] = -(z0 * eyex + z1 * eyey + z2 * eyez);
  out[15] = 1;
  return out;
}

export function mat4Translate(out, a, x, y, z) {
  if (out !== a) {
    out.set(a);
  }
  out[12] = a[0] * x + a[4] * y + a[8] * z + a[12];
  out[13] = a[1] * x + a[5] * y + a[9] * z + a[13];
  out[14] = a[2] * x + a[6] * y + a[10] * z + a[14];
  out[15] = a[3] * x + a[7] * y + a[11] * z + a[15];
  return out;
}

export function mat4Scale(out, a, x, y, z) {
  out[0] = a[0] * x; out[1] = a[1] * x; out[2] = a[2] * x; out[3] = a[3] * x;
  out[4] = a[4] * y; out[5] = a[5] * y; out[6] = a[6] * y; out[7] = a[7] * y;
  out[8] = a[8] * z; out[9] = a[9] * z; out[10] = a[10] * z; out[11] = a[11] * z;
  if (out !== a) {
    out[12] = a[12]; out[13] = a[13]; out[14] = a[14]; out[15] = a[15];
  }
  return out;
}

export function mat4RotateY(out, a, rad) {
  const s = Math.sin(rad);
  const c = Math.cos(rad);
  const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
  const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];

  if (out !== a) {
    out[4] = a[4]; out[5] = a[5]; out[6] = a[6]; out[7] = a[7];
    out[12] = a[12]; out[13] = a[13]; out[14] = a[14]; out[15] = a[15];
  }

  out[0] = a00 * c - a20 * s;
  out[1] = a01 * c - a21 * s;
  out[2] = a02 * c - a22 * s;
  out[3] = a03 * c - a23 * s;
  out[8] = a00 * s + a20 * c;
  out[9] = a01 * s + a21 * c;
  out[10] = a02 * s + a22 * c;
  out[11] = a03 * s + a23 * c;
  return out;
}

export function mat4RotateX(out, a, rad) {
  const s = Math.sin(rad);
  const c = Math.cos(rad);
  const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
  const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];

  if (out !== a) {
    out[0] = a[0]; out[1] = a[1]; out[2] = a[2]; out[3] = a[3];
    out[12] = a[12]; out[13] = a[13]; out[14] = a[14]; out[15] = a[15];
  }

  out[4] = a10 * c + a20 * s;
  out[5] = a11 * c + a21 * s;
  out[6] = a12 * c + a22 * s;
  out[7] = a13 * c + a23 * s;
  out[8] = a20 * c - a10 * s;
  out[9] = a21 * c - a11 * s;
  out[10] = a22 * c - a12 * s;
  out[11] = a23 * c - a13 * s;
  return out;
}

export function mat4RotateZ(out, a, rad) {
  const s = Math.sin(rad);
  const c = Math.cos(rad);
  const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
  const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];

  if (out !== a) {
    out[8] = a[8]; out[9] = a[9]; out[10] = a[10]; out[11] = a[11];
    out[12] = a[12]; out[13] = a[13]; out[14] = a[14]; out[15] = a[15];
  }

  out[0] = a00 * c + a10 * s;
  out[1] = a01 * c + a11 * s;
  out[2] = a02 * c + a12 * s;
  out[3] = a03 * c + a13 * s;
  out[4] = a10 * c - a00 * s;
  out[5] = a11 * c - a01 * s;
  out[6] = a12 * c - a02 * s;
  out[7] = a13 * c - a03 * s;
  return out;
}

/**
 * Fast allocation-free TRS matrix: T(tx,ty,tz) * Ry(ry) * Rx(rx) * Rz(rz) * S(sx,sy,sz)
 */
export function mat4FromTRS(out, tx, ty, tz, rx, ry, rz, sx, sy, sz) {
  const cy = Math.cos(ry), syR = Math.sin(ry);
  const cx = Math.cos(rx), sxR = Math.sin(rx);
  const cz = Math.cos(rz), szR = Math.sin(rz);

  // R = Ry * Rx * Rz
  const r00 = cy * cz + syR * sxR * szR;
  const r01 = -cy * szR + syR * sxR * cz;
  const r02 = syR * cx;

  const r10 = cx * szR;
  const r11 = cx * cz;
  const r12 = -sxR;

  const r20 = -syR * cz + cy * sxR * szR;
  const r21 = syR * szR + cy * sxR * cz;
  const r22 = cy * cx;

  out[0] = r00 * sx; out[1] = r10 * sx; out[2] = r20 * sx; out[3] = 0;
  out[4] = r01 * sy; out[5] = r11 * sy; out[6] = r21 * sy; out[7] = 0;
  out[8] = r02 * sz; out[9] = r12 * sz; out[10] = r22 * sz; out[11] = 0;
  out[12] = tx;      out[13] = ty;      out[14] = tz;      out[15] = 1;
  return out;
}

/**
 * Fast yaw-only TRS: T(tx,ty,tz) * Ry(ry) * S(sx,sy,sz)
 */
export function mat4FromTYScale(out, tx, ty, tz, ry, sx, sy, sz) {
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  out[0] = c * sx;  out[1] = 0;  out[2] = -s * sx; out[3] = 0;
  out[4] = 0;       out[5] = sy; out[6] = 0;       out[7] = 0;
  out[8] = s * sz;  out[9] = 0;  out[10] = c * sz; out[11] = 0;
  out[12] = tx;     out[13] = ty; out[14] = tz;    out[15] = 1;
  return out;
}

/**
 * Aviation Euler TRS for +X-forward aircraft:
 * T(tx,ty,tz) * Ry(yaw) * Rz(pitch) * Rx(roll) * S(scale, scale, scale)
 */
export function mat4FromAircraftPose(out, tx, ty, tz, yaw, pitch, roll, scale = 1.0) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const cr = Math.cos(roll), sr = Math.sin(roll);

  // R = Ry(yaw) * Rz(pitch) * Rx(roll)
  // First A = Rz(pitch) * Rx(roll):
  //   a00 = cp,  a01 = -sp*cr, a02 =  sp*sr
  //   a10 = sp,  a11 =  cp*cr, a12 = -cp*sr
  //   a20 = 0,   a21 =  sr,    a22 =  cr
  // Then R = Ry(yaw) * A:
  const r00 = cy * cp;
  const r10 = sp;
  const r20 = -sy * cp;

  const r01 = -cy * sp * cr + sy * sr;
  const r11 = cp * cr;
  const r21 = sy * sp * cr + cy * sr;

  const r02 = cy * sp * sr + sy * cr;
  const r12 = -cp * sr;
  const r22 = -sy * sp * sr + cy * cr;

  out[0] = r00 * scale; out[1] = r10 * scale; out[2] = r20 * scale; out[3] = 0;
  out[4] = r01 * scale; out[5] = r11 * scale; out[6] = r21 * scale; out[7] = 0;
  out[8] = r02 * scale; out[9] = r12 * scale; out[10] = r22 * scale; out[11] = 0;
  out[12] = tx;         out[13] = ty;         out[14] = tz;          out[15] = 1;
  return out;
}

/**
 * Builds a transform aligning a unit Y-axis cylinder/beam (y in [-0.5, 0.5], radius 1)
 * between two arbitrary 3D world points (x1,y1,z1) and (x2,y2,z2) with given thickness.
 */
export function mat4FromSegment(out, x1, y1, z1, x2, y2, z2, thickness = 0.08) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dy, dz);
  if (len < 0.0001) {
    out.fill(0);
    out[15] = 1;
    return out;
  }

  const ux = dx / len;
  const uy = dy / len;
  const uz = dz / len;

  // Pick a non-collinear reference vector
  let refX = 0, refY = 1, refZ = 0;
  if (Math.abs(uy) > 0.92) {
    refX = 0; refY = 0; refZ = 1;
  }

  // right = normalize(cross(ref, u))
  let rx = refY * uz - refZ * uy;
  let ry = refZ * ux - refX * uz;
  let rz = refX * uy - refY * ux;
  const rLen = Math.hypot(rx, ry, rz) || 1;
  rx /= rLen; ry /= rLen; rz /= rLen;

  // fwd = cross(u, right)
  const fx = uy * rz - uz * ry;
  const fy = uz * rx - ux * rz;
  const fz = ux * ry - uy * rx;

  out[0] = rx * thickness; out[1] = ry * thickness; out[2] = rz * thickness; out[3] = 0;
  out[4] = ux * len;       out[5] = uy * len;       out[6] = uz * len;       out[7] = 0;
  out[8] = fx * thickness; out[9] = fy * thickness; out[10] = fz * thickness; out[11] = 0;
  out[12] = (x1 + x2) * 0.5;
  out[13] = (y1 + y2) * 0.5;
  out[14] = (z1 + z2) * 0.5;
  out[15] = 1;
  return out;
}

/**
 * Projects a WebGL2 3D world point (worldX, worldY, worldZ) to 2D CSS canvas pixels.
 * Returns { x, y, visible }.
 */
export function projectToScreen(worldX, worldY, worldZ, viewProj, width, height) {
  const cx = viewProj[0] * worldX + viewProj[4] * worldY + viewProj[8] * worldZ + viewProj[12];
  const cy = viewProj[1] * worldX + viewProj[5] * worldY + viewProj[9] * worldZ + viewProj[13];
  const cz = viewProj[2] * worldX + viewProj[6] * worldY + viewProj[10] * worldZ + viewProj[14];
  const cw = viewProj[3] * worldX + viewProj[7] * worldY + viewProj[11] * worldZ + viewProj[15];

  if (cw <= 0.0001) {
    return { x: -9999, y: -9999, visible: false };
  }

  const invW = 1.0 / cw;
  const ndcX = cx * invW;
  const ndcY = cy * invW;
  const ndcZ = cz * invW;

  const x = (ndcX * 0.5 + 0.5) * width;
  const y = (0.5 - ndcY * 0.5) * height;
  const visible = ndcZ >= -1.0 && ndcZ <= 1.0 && ndcX >= -1.25 && ndcX <= 1.25 && ndcY >= -1.25 && ndcY <= 1.25;
  return { x, y, visible };
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}
