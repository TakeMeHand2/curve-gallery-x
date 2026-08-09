// 曲线构建与路径帧计算
import * as THREE from 'three'
import { GALLERY } from '../config.js'

export function toScaledVector3([x, y, z], scale) {
  return new THREE.Vector3(x * scale, y * scale, z * scale)
}

export function buildCurve(raw, scale = GALLERY.SCALE) {
  const points = raw.map((p) => toScaledVector3(p, scale))
  return new THREE.CatmullRomCurve3(points, true, 'catmullrom', 0.5)
}

// 曲线上 t 处的点位 + 切线法向（用于平面横向偏移）
export function getCurveFrame(curve, t) {
  const pos = curve.getPoint(t)
  const tangent = curve.getTangent(t)
  return { pos, nx: -tangent.y, ny: tangent.x }
}
