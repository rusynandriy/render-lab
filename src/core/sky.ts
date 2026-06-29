import * as THREE from 'three'

// Simple vertical-gradient sky dome (cheap, no assets). Good for stylized styles.
export function gradientSky(top: THREE.ColorRepresentation, bottom: THREE.ColorRepresentation): THREE.Mesh {
  const geo = new THREE.SphereGeometry(400, 32, 16)
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      top: { value: new THREE.Color(top) },
      bottom: { value: new THREE.Color(bottom) },
    },
    vertexShader: `
      varying vec3 vPos;
      void main(){ vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }
    `,
    fragmentShader: `
      varying vec3 vPos;
      uniform vec3 top; uniform vec3 bottom;
      void main(){
        float h = normalize(vPos).y * 0.5 + 0.5;
        h = pow(clamp(h,0.0,1.0), 0.7);
        gl_FragColor = vec4(mix(bottom, top, h), 1.0);
      }
    `,
  })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.renderOrder = -1
  return mesh
}
