varying vec3 viewPosition;
varying vec3 viewNormal;
varying vec3 modelPoint;
void main(){
  modelPoint = position;
  vec4 p = modelViewMatrix * vec4(position,1.);
  viewPosition = p.xyz;
  viewNormal = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix*p;
}
