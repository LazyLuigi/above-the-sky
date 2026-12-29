// The survey and the summit are two grids with different densities and UVs.
// Row 1246 ends between the two boot prints at -12.263 and -12.841 m.
// Its vertices are ordered along X and all stop short of summit row 88.
// Indices refer to the full-resolution source maps. Both strides divide them.
export const RIDGE_END = 1104,
  SUMMIT_START = 88;
const SEAM_ROW = 1246;

export function joinHeight(x, z, y, summitHeight) {
  if (z >= -10.97) return y;
  const target = summitHeight(x, z);
  if (z <= -12.46) return target;
  const t = (-z - 10.97) / 1.49;
  return y + t * t * (3 - 2 * t) * (target - y);
}

export function stitchRidge(O, R, summit, summitMaterial) {
  const { THREE, mat, addMesh, ridge } = O;
  const { pos, uvs, nv, step, textures, shader } = ridge;
  const { xyz, uv, stride, count } = summit;
  const first = RIDGE_END / step,
    last = SEAM_ROW / step;
  const left = (last - first) * nv,
    right = left + nv - 1;
  const start = (SUMMIT_START / stride) * count;
  const column = (x) => Math.round((R.summitUVAt(x, xyz[3 * start + 2])[0] * (summit.size - 1)) / stride);
  const a = start + column(pos[3 * last * nv]);
  const b = start + column(pos[3 * (last * nv + nv - 1)]);
  if (a < start || b >= start + count || b <= a) throw new RangeError('Summit does not cover the ridge');
  const size = right + 1 + (b - a + 1);
  const vertices = new Float32Array(3 * size),
    summitUV = new Float32Array(2 * size);
  const ridgeUV = new Float32Array(2 * size),
    indices = [];

  // Fit the slopes in metres. Only the sides diverge appreciably in this band.
  // An exact copy of the two boundary rows also keeps the fisheye projection
  // watertight on mobile, where every second source sample is skipped.
  for (let k = 0; k <= right; k++) {
    const src = 3 * (first * nv + k);
    const x = pos[src],
      y = pos[src + 1],
      z = pos[src + 2];
    vertices[3 * k] = x;
    vertices[3 * k + 1] = joinHeight(x, z, y, R.heightAt);
    vertices[3 * k + 2] = z;
    summitUV.set(R.summitUVAt(x, z), 2 * k);
    ridgeUV[2 * k] = uvs[src];
    ridgeUV[2 * k + 1] = uvs[src + 1];
    if (k < left && k % nv < nv - 1) indices.push(k, k + 1, k + nv, k + 1, k + nv + 1, k + nv);
  }
  vertices.set(xyz.subarray(3 * a, 3 * (b + 1)), 3 * (right + 1));
  summitUV.set(uv.subarray(2 * a, 2 * (b + 1)), 2 * (right + 1));

  // Walk the two borders in X order. Each edge belongs to one bridge triangle.
  let i = left,
    j = right + 1;
  while (i < right || j < size - 1) {
    if (j === size - 1 || (i < right && vertices[3 * (i + 1)] < vertices[3 * (j + 1)])) {
      indices.push(i, i + 1, j);
      i++;
    } else {
      indices.push(i, j + 1, j);
      j++;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(summitUV, 2));
  geo.setAttribute('ridgeUV', new THREE.BufferAttribute(ridgeUV, 2));
  geo.setIndex(indices);
  geo.computeBoundingSphere();

  // One opaque surface. Both materials are evaluated only on this short strip,
  // with a fixed, slightly irregular boundary in world space, independent of time.
  const material = mat({
    side: THREE.DoubleSide,
    uniforms: { ...R.summitUniforms, ...textures },
    vertexShader: `in vec3 position;in vec2 uv,ridgeUV;out vec2 vUv,vRidge;out vec3 vP;
      void main(){vP=position;vRidge=ridgeUV;vUv=uv;gl_Position=projectVertex(position);}`,
    fragmentShader: summitMaterial.replace('/*RIDGE*/', 'in vec2 vRidge;' + shader).replace(
      '/*SEAM*/',
      `
        // Keep the detailed, blue ice in the track through the next two steps.
        float track=1.-smoothstep(.42,1.52,abs(vP.x-1.28));
        float w=smoothstep(11.04+.76*track,12.37,-vP.z+.16*(valueNoise(vP*3.)-.5));
        c=mix(ridgeSnow(vRidge,vP),c,w);`
    ),
  });
  const band = addMesh(geo, material, 0);
  band.name = 'Ridge / summit seam';
  band.userData.s = geo.boundingSphere;
  return band;
}
